//! What is out there, across every protocol the application speaks.
//!
//! One place rather than a branch in each command: a participant is a
//! participant whether it arrived over DBus or over UDP, and the interface
//! must not have to know which. The protocol libraries in `libs/` do the
//! talking; this turns what they find into participants.

use std::net::Ipv4Addr;
use std::time::Duration;

use serde::Serialize;

use crate::capability::{TwinklyPool, WizPool};
use crate::razer::engine::group::ParticipantId;

/// How long a sweep listens. Long enough for a device that is busy drawing,
/// short enough that a first run does not look frozen.
const DISCOVERY_WINDOW: Duration = Duration::from_secs(2);

/// A Twinkly, as the interface needs it.
///
/// `PartialEq` because the watcher diffs sweeps: an event goes out only when
/// the list actually changed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TwinklyDevice {
    /// `twinkly-1c9dc285dd79`.
    pub participant: ParticipantId,
    pub name: String,
    pub address: String,
    /// `TWS050STQ`. Empty when the device answered discovery but not HTTP.
    pub product_code: String,
    pub leds: u16,
    /// `RGB` or `RGBW` — four bytes per LED rather than three.
    pub profile: String,
}

/// A participant identifier that survives a change of address.
///
/// The MAC and not the IP: a device that takes a new lease overnight is the
/// same device, and a group that named it by address would quietly lose it.
/// The prefix is what tells the engine which protocol to reach for later —
/// nothing else may read it, which is the whole point of `ParticipantId` being
/// opaque.
pub fn participant_id(mac: &str) -> ParticipantId {
    format!("twinkly-{}", mac.replace(':', "").to_lowercase())
}

/// Sweep the network and ask whatever answers what it is.
///
/// ⚠️ A device that answers discovery but not HTTP is still reported, with the
/// fields it could not supply left empty. It exists, the user can see it, and
/// saying nothing about it would look like the application had missed it.
///
/// A sweep that could not even run is an `Err`, distinct from an empty
/// network: the watcher must not read a failed socket as "everything left".
pub async fn twinkly_devices(pool: &TwinklyPool) -> Result<Vec<TwinklyDevice>, twinkly::Error> {
    let found = twinkly::discover(DISCOVERY_WINDOW).await?;

    let described = found
        .into_iter()
        .map(|device| async move { describe(pool, device.address, device.name).await });

    Ok(futures::future::join_all(described)
        .await
        .into_iter()
        .flatten()
        .collect())
}

async fn describe(pool: &TwinklyPool, address: Ipv4Addr, name: String) -> Option<TwinklyDevice> {
    let described = match twinkly::Device::new(address).gestalt().await {
        Ok(gestalt) => TwinklyDevice {
            participant: participant_id(&gestalt.mac),
            name: gestalt.device_name,
            address: address.to_string(),
            product_code: gestalt.product_code,
            leds: gestalt.number_of_led,
            profile: gestalt.led_profile,
        },
        Err(error) => {
            eprintln!("warn: {address} answered discovery but not HTTP — {error}");
            // No MAC, so no stable identifier: the address has to stand in, and
            // the participant will change name if the lease does.
            TwinklyDevice {
                participant: format!("twinkly-at-{address}"),
                name,
                address: address.to_string(),
                product_code: String::new(),
                leds: 0,
                profile: String::new(),
            }
        }
    };

    // Both branches, deliberately: even a device that refused HTTP just now
    // gets its address remembered, so a later capability tries the network
    // rather than answering "never seen" about something on the screen.
    pool.remember(described.participant.clone(), address).await;
    Some(described)
}

/// A WiZ bulb, as the interface needs it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WizBulb {
    /// `wiz-a8bb50a763a7` — the MAC, for the same reason as a Twinkly's.
    pub participant: ParticipantId,
    /// `WiZ_A763A7` — the end of the MAC, the way a Twinkly names itself
    /// `Twinkly_85DD79`. A bulb has no name on the wire: the one its owner
    /// gave it lives in the WiZ app's cloud.
    pub name: String,
    pub address: String,
    /// `ESP01_SHRGB1C_31`.
    pub module: String,
    pub firmware: String,
    /// Whether it can show a colour, or only white (`RGB` in the module name).
    pub colour: bool,
}

/// A bulb's participant identifier: its MAC, which `getSystemConfig` already
/// gives without separators.
pub fn wiz_participant_id(mac: &str) -> ParticipantId {
    format!("wiz-{}", mac.replace(':', "").to_lowercase())
}

/// `WiZ_` and the MAC's last six digits, upper case.
pub fn wiz_name(mac: &str) -> String {
    let digits: String = mac.chars().filter(char::is_ascii_hexdigit).collect();
    let tail = &digits[digits.len().saturating_sub(6)..];
    format!("WiZ_{}", tail.to_uppercase())
}

/// Sweep the network for WiZ bulbs.
///
/// Simpler than Twinkly's: the discovery answer is already `getSystemConfig`,
/// so there is no second question to ask and no half-described device.
pub async fn wiz_bulbs(pool: &WizPool) -> Result<Vec<WizBulb>, wiz::Error> {
    let found = wiz::discover(DISCOVERY_WINDOW).await?;
    let mut bulbs = Vec::with_capacity(found.len());

    for bulb in found {
        let participant = wiz_participant_id(&bulb.config.mac);
        pool.remember(participant.clone(), bulb.address).await;
        bulbs.push(WizBulb {
            name: wiz_name(&bulb.config.mac),
            participant,
            address: bulb.address.to_string(),
            colour: bulb.config.module_name.contains("RGB"),
            module: bulb.config.module_name,
            firmware: bulb.config.fw_version,
        });
    }
    Ok(bulbs)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_a_participant_by_its_mac() {
        // Stable across a change of address, which an IP is not.
        assert_eq!(participant_id("1C:9D:C2:85:DD:79"), "twinkly-1c9dc285dd79");
    }

    #[test]
    fn keys_a_bulb_by_its_mac() {
        assert_eq!(wiz_participant_id("A8BB50000001"), "wiz-a8bb50000001");
    }

    #[test]
    fn names_a_bulb_after_the_end_of_its_mac() {
        assert_eq!(wiz_name("a8bb50a763a7"), "WiZ_A763A7");
        assert_eq!(wiz_name("a8:bb:50:a7:63:a7"), "WiZ_A763A7");
        assert_eq!(wiz_name("ab"), "WiZ_AB");
    }
}
