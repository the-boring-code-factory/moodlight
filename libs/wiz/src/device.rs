use std::net::Ipv4Addr;
use std::sync::Arc;
use std::time::Duration;

use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::net::UdpSocket;
use tokio::sync::OnceCell;

use crate::error::{Error, Result};

/// The port every bulb listens on, and answers from.
pub(crate) const PORT: u16 = 38899;

/// How many times a request is sent before the bulb is declared silent.
///
/// ⚠️ Not caution for its own sake. Measured on the bench: the very first
/// `setPilot` of a session was **applied but its answer never arrived** — a
/// datagram lost on Wi-Fi, in one direction only. One attempt reads that as a
/// failure the bulb did not have.
const ATTEMPTS: u32 = 3;

/// How long one attempt waits. A bulb on the local network answers in a few
/// milliseconds or the datagram is gone; waiting longer only delays the retry.
const ATTEMPT_TIMEOUT: Duration = Duration::from_millis(500);

/// The most a reply may weigh. The largest real one, `getModelConfig`, is
/// under 400 bytes; anything on the LAN can answer from a bulb's address, and
/// a datagram larger than this is not a bulb talking.
pub(crate) const MAX_REPLY: usize = 4096;

/// The lowest `dimming` a bulb takes. Below it, community clients report the
/// value is refused or snapped — and the bench bulb accepted `r: 999` with
/// `success: true`, so a bulb's silence is no proof a value was in range. The
/// bounds are kept here rather than trusted to the firmware.
const DIMMING_MIN: u8 = 10;
const DIMMING_MAX: u8 = 100;

/// A scene's speed, as pywizlight bounds it.
const SPEED_MIN: u8 = 10;
const SPEED_MAX: u8 = 200;

/// The white temperatures the bench bulb reports in `getModelConfig`'s
/// `cctRange`: 2200 K to 6500 K. Other models read wider (pywizlight takes
/// `extRange` or `cctRange` per bulb); the narrow range is the safe one until a
/// bulb's own is read.
const TEMP_MIN: u16 = 2200;
const TEMP_MAX: u16 = 6500;

/// What a bulb says about itself — `getSystemConfig`.
///
/// Only what something here needs. The reply also carries the bulb's home and
/// room in the WiZ app; nothing reads them, and they are the user's business.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemConfig {
    /// `a8bb50a763a7`, no separators — the one identifier that survives a new
    /// lease.
    pub mac: String,
    /// `ESP01_SHRGB1C_31`. `RGB` in it means colour; a white-only bulb says
    /// `TW` or `DW` instead.
    pub module_name: String,
    #[serde(default)]
    pub fw_version: String,
}

/// What a bulb is showing — `getPilot`.
///
/// Exactly one of colour, white or scene is present when it is lit, which is
/// why each is optional rather than defaulted: a zero would read as black.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pilot {
    pub state: bool,
    pub dimming: Option<u8>,
    pub r: Option<u8>,
    pub g: Option<u8>,
    pub b: Option<u8>,
    /// Kelvin, when showing white.
    pub temp: Option<u16>,
    /// `0` means none — the bulb reports it alongside a plain colour.
    pub scene_id: Option<u16>,
    pub speed: Option<u8>,
}

impl Pilot {
    /// The colour shown, with its dimming folded back in — the inverse of
    /// [`Setting::params`]' split. `255, 127, 0` at 25 % reads as `64, 32, 0`.
    pub fn dimmed_colour(&self) -> Option<(u8, u8, u8)> {
        let (r, g, b) = self.colour()?;
        let level = u16::from(self.dimming.unwrap_or(100).min(100));
        let scale = |channel: u8| ((u16::from(channel) * level + 50) / 100) as u8;
        Some((scale(r), scale(g), scale(b)))
    }

    /// The colour shown, when it is a plain RGB colour.
    pub fn colour(&self) -> Option<(u8, u8, u8)> {
        Some((self.r?, self.g?, self.b?))
    }

    /// The scene playing, if any — `0` is not one.
    pub fn scene(&self) -> Option<u16> {
        self.scene_id.filter(|id| *id != 0)
    }
}

/// What to show.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Setting {
    Off,
    /// Lit again, showing whatever it showed before it was switched off — the
    /// bulb remembers.
    On,
    /// An RGB colour. Its lightness becomes the bulb's `dimming` — see
    /// [`Setting::params`].
    Colour {
        r: u8,
        g: u8,
        b: u8,
    },
    /// White at a temperature in kelvin, at a brightness in percent.
    White {
        temp: u16,
        dimming: u8,
    },
    /// One of the bulb's built-in scenes — what the WiZ app plays.
    Scene {
        id: u16,
        speed: u8,
        dimming: u8,
    },
}

impl Setting {
    /// The `setPilot` parameters.
    ///
    /// A colour is split into a **hue at full strength** and a `dimming`:
    /// `(64, 32, 0)` becomes `r: 255, g: 128, b: 0` at 25 %. The bulb takes the
    /// two separately and reports both back, so sending a dark colour at 100 %
    /// would leave it to the firmware to decide what a dark colour means.
    /// Black is `Off`: a bulb cannot show it, and `dimming` stops at 10 %.
    ///
    /// ⚠️ Whether the firmware also scales by the RGB magnitude itself was not
    /// observed — this split gives the same light either way.
    pub fn params(&self) -> Value {
        match *self {
            Self::Off => json!({ "state": false }),
            Self::On => json!({ "state": true }),
            Self::Colour { r, g, b } => {
                let peak = r.max(g).max(b);
                if peak == 0 {
                    return Self::Off.params();
                }
                let full = |channel: u8| (u16::from(channel) * 255 / u16::from(peak)) as u8;
                json!({
                    "state": true,
                    "r": full(r),
                    "g": full(g),
                    "b": full(b),
                    "dimming": dimming((u16::from(peak) * 100 + 127) / 255),
                })
            }
            Self::White {
                temp,
                dimming: level,
            } => json!({
                "state": true,
                "temp": temp.clamp(TEMP_MIN, TEMP_MAX),
                "dimming": dimming(u16::from(level)),
            }),
            Self::Scene {
                id,
                speed,
                dimming: level,
            } => json!({
                "state": true,
                "sceneId": id,
                "speed": speed.clamp(SPEED_MIN, SPEED_MAX),
                "dimming": dimming(u16::from(level)),
            }),
        }
    }
}

fn dimming(percent: u16) -> u8 {
    percent.clamp(u16::from(DIMMING_MIN), u16::from(DIMMING_MAX)) as u8
}

/// One bulb, at an address.
///
/// Cheap to clone; clones share the socket [`Device::push`] sends from.
#[derive(Debug, Clone)]
pub struct Device {
    address: Ipv4Addr,
    /// Bound on first push. Rebinding per frame would be a syscall per tick
    /// for nothing.
    socket: Arc<OnceCell<UdpSocket>>,
}

impl Device {
    pub fn new(address: Ipv4Addr) -> Self {
        Self {
            address,
            socket: Arc::new(OnceCell::new()),
        }
    }

    pub fn address(&self) -> Ipv4Addr {
        self.address
    }

    /// What the bulb is.
    pub async fn system_config(&self) -> Result<SystemConfig> {
        self.request("getSystemConfig", json!({})).await
    }

    /// What the bulb is showing.
    pub async fn pilot(&self) -> Result<Pilot> {
        self.request("getPilot", json!({})).await
    }

    /// Show something, and wait for the bulb to say it did.
    pub async fn set(&self, setting: Setting) -> Result<()> {
        #[derive(Deserialize)]
        struct Success {
            success: bool,
        }
        let reply: Success = self.request("setPilot", setting.params()).await?;
        if reply.success {
            Ok(())
        } else {
            Err(Error::Unexpected {
                address: self.address,
                detail: "setPilot answered success: false".into(),
            })
        }
    }

    /// Show something, without waiting — one datagram, for a caller that will
    /// send again soon anyway.
    ///
    /// The engine's path. The bench bulb acknowledged 93 to 100 % of commands
    /// sent at 10 to 50 per second; waiting on each would stall a tick on the
    /// ones that are lost, and the next tick repairs them. The answers are
    /// never read and fall out of the socket's buffer.
    pub async fn push(&self, setting: Setting) -> Result<()> {
        let socket = self
            .socket
            .get_or_try_init(|| UdpSocket::bind("0.0.0.0:0"))
            .await?;
        socket
            .send_to(
                &datagram("setPilot", setting.params()),
                (self.address, PORT),
            )
            .await?;
        Ok(())
    }

    /// One exchange, retried: send, wait for the answer to this method, and
    /// decode its `result`.
    async fn request<T: DeserializeOwned>(&self, method: &str, params: Value) -> Result<T> {
        let socket = UdpSocket::bind("0.0.0.0:0").await?;
        // Connected, so the kernel drops datagrams from anyone but the bulb.
        socket.connect((self.address, PORT)).await?;
        let message = datagram(method, params);
        let mut buffer = [0u8; MAX_REPLY];

        for _ in 0..ATTEMPTS {
            socket.send(&message).await?;

            let deadline = tokio::time::Instant::now() + ATTEMPT_TIMEOUT;
            loop {
                let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
                match tokio::time::timeout(remaining, socket.recv(&mut buffer)).await {
                    // This attempt's window closed: send again.
                    Err(_) => break,
                    Ok(Err(error)) => return Err(error.into()),
                    Ok(Ok(read)) => {
                        if let Some(reply) = decode_reply(self.address, method, &buffer[..read])? {
                            return Ok(reply);
                        }
                        // An answer to some other method — a late one from an
                        // earlier exchange. Keep listening.
                    }
                }
            }
        }

        Err(Error::Network(format!(
            "{} did not answer {method} after {ATTEMPTS} attempts",
            self.address
        )))
    }
}

fn datagram(method: &str, params: Value) -> Vec<u8> {
    json!({ "method": method, "params": params })
        .to_string()
        .into_bytes()
}

/// Read a bulb's reply to `method`.
///
/// `Ok(None)` for a well-formed reply to a different method, which a retried
/// exchange can hear; an error for anything that is not a bulb's reply at all,
/// or a refusal.
pub fn decode_reply<T: DeserializeOwned>(
    address: Ipv4Addr,
    method: &str,
    payload: &[u8],
) -> Result<Option<T>> {
    let unexpected = |detail: String| Error::Unexpected { address, detail };

    let reply: Value = serde_json::from_slice(payload)
        .map_err(|error| unexpected(format!("not JSON: {error}")))?;

    match reply.get("method").and_then(Value::as_str) {
        Some(answered) if answered == method => {}
        Some(_) => return Ok(None),
        None => return Err(unexpected("a reply with no method".into())),
    }

    if let Some(error) = reply.get("error") {
        return Err(Error::Refused {
            address,
            method: method.to_string(),
            code: error.get("code").and_then(Value::as_i64).unwrap_or(0),
            message: error
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string(),
        });
    }

    let result = reply
        .get("result")
        .ok_or_else(|| unexpected(format!("{method} answered with no result")))?;

    serde_json::from_value(result.clone())
        .map(Some)
        .map_err(|error| unexpected(format!("{method}: {error}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    const BULB: Ipv4Addr = Ipv4Addr::new(192, 168, 1, 74);

    // The bench bulb's replies, with its MAC and WiZ home anonymised.
    const SYSTEM_CONFIG: &[u8] = br#"{"method":"getSystemConfig","env":"pro","result":{"mac":"a8bb50000001","homeId":1,"roomId":1,"rgn":"eu","moduleName":"ESP01_SHRGB1C_31","fwVersion":"1.35.0","groupId":0,"drvConf":[33,1],"ping":0}}"#;
    const PILOT_SCENE: &[u8] = br#"{"method":"getPilot","env":"pro","result":{"mac":"a8bb50000001","rssi":-67,"src":"","state":true,"sceneId":5,"speed":100,"dimming":100}}"#;
    const PILOT_COLOUR: &[u8] = br#"{"method":"getPilot","env":"pro","result":{"mac":"a8bb50000001","rssi":-68,"src":"","state":true,"sceneId":0,"r":255,"g":0,"b":0,"c":0,"w":0,"dimming":100}}"#;
    const PILOT_WHITE: &[u8] = br#"{"method":"getPilot","env":"pro","result":{"mac":"a8bb50000001","rssi":-69,"src":"","state":true,"sceneId":0,"temp":2700,"dimming":50}}"#;

    fn decode<T: DeserializeOwned>(method: &str, payload: &[u8]) -> Result<Option<T>> {
        decode_reply(BULB, method, payload)
    }

    #[test]
    fn reads_the_system_config() {
        let config: SystemConfig = decode("getSystemConfig", SYSTEM_CONFIG).unwrap().unwrap();
        assert_eq!(config.mac, "a8bb50000001");
        assert_eq!(config.module_name, "ESP01_SHRGB1C_31");
        assert_eq!(config.fw_version, "1.35.0");
    }

    #[test]
    fn reads_a_scene() {
        let pilot: Pilot = decode("getPilot", PILOT_SCENE).unwrap().unwrap();
        assert!(pilot.state);
        assert_eq!(pilot.scene(), Some(5));
        assert_eq!(pilot.colour(), None);
    }

    #[test]
    fn reads_a_colour_and_ignores_scene_zero() {
        let pilot: Pilot = decode("getPilot", PILOT_COLOUR).unwrap().unwrap();
        assert_eq!(pilot.colour(), Some((255, 0, 0)));
        assert_eq!(pilot.scene(), None);
    }

    #[test]
    fn reads_a_white() {
        let pilot: Pilot = decode("getPilot", PILOT_WHITE).unwrap().unwrap();
        assert_eq!(pilot.temp, Some(2700));
        assert_eq!(pilot.dimming, Some(50));
        assert_eq!(pilot.colour(), None);
    }

    #[test]
    fn skips_a_reply_to_another_method() {
        let skipped: Option<Pilot> = decode("getPilot", SYSTEM_CONFIG).unwrap();
        assert!(skipped.is_none());
    }

    #[test]
    fn reports_a_refusal() {
        let refused = decode::<Value>(
            "doesNotExist",
            br#"{"method":"doesNotExist","env":"pro","error":{"code":-32601,"message":"Method not found"}}"#,
        );
        assert!(matches!(refused, Err(Error::Refused { code: -32601, .. })));
    }

    #[test]
    fn rejects_what_is_not_a_bulb() {
        assert!(decode::<Pilot>("getPilot", b"").is_err());
        assert!(decode::<Pilot>("getPilot", b"\x01discover").is_err());
        assert!(decode::<Pilot>("getPilot", br#"{"result":{}}"#).is_err());
        assert!(decode::<Pilot>(
            "getPilot",
            br#"{"method":"getPilot","result":{"state":"yes"}}"#
        )
        .is_err());
    }

    #[test]
    fn splits_a_colour_into_hue_and_dimming() {
        assert_eq!(
            Setting::Colour { r: 64, g: 32, b: 0 }.params(),
            json!({ "state": true, "r": 255, "g": 127, "b": 0, "dimming": 25 })
        );
        assert_eq!(
            Setting::Colour { r: 255, g: 0, b: 0 }.params(),
            json!({ "state": true, "r": 255, "g": 0, "b": 0, "dimming": 100 })
        );
    }

    #[test]
    fn folds_the_dimming_back_into_the_colour() {
        let pilot = Pilot {
            state: true,
            r: Some(255),
            g: Some(127),
            b: Some(0),
            dimming: Some(25),
            ..Pilot::default()
        };
        assert_eq!(pilot.dimmed_colour(), Some((64, 32, 0)));
    }

    #[test]
    fn black_turns_the_bulb_off() {
        assert_eq!(
            Setting::Colour { r: 0, g: 0, b: 0 }.params(),
            json!({ "state": false })
        );
    }

    #[test]
    fn a_dark_colour_stops_at_the_lowest_dimming() {
        let params = Setting::Colour { r: 3, g: 1, b: 0 }.params();
        assert_eq!(params["dimming"], 10);
    }

    #[test]
    fn bounds_what_the_bulb_would_accept_unchecked() {
        // The bench bulb answered success to `r: 999`: nothing on its side
        // stops a wrong value, so nothing wrong may leave this side.
        assert_eq!(
            Setting::White {
                temp: 9000,
                dimming: 150
            }
            .params(),
            json!({ "state": true, "temp": 6500, "dimming": 100 })
        );
        assert_eq!(
            Setting::White {
                temp: 1000,
                dimming: 0
            }
            .params()["temp"],
            2200
        );
    }
}
