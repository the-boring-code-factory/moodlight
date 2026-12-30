use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::Duration;

use serde_json::json;
use tokio::net::UdpSocket;

use crate::device::{decode_reply, SystemConfig, MAX_REPLY, PORT};
use crate::error::{Error, Result};

/// A bulb that answered.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Discovered {
    pub address: Ipv4Addr,
    pub config: SystemConfig,
}

/// The question discovery asks. `getSystemConfig` rather than the
/// `registration` pywizlight broadcasts: one round trip answers both "who is
/// there" and "what is it" — the MAC and the module — and it needs no fake
/// phone address in the payload.
fn probe_message() -> Vec<u8> {
    json!({ "method": "getSystemConfig", "params": {} })
        .to_string()
        .into_bytes()
}

/// Find the WiZ bulbs on the local network.
///
/// A broadcast **and** a unicast sweep, for the reason `twinkly::discover`
/// gives: an interface that drops broadcast reports an empty network
/// otherwise. On the bench (native Linux, Wi-Fi) the broadcast alone was
/// answered by both bulbs; the sweep costs 254 datagrams of 50 bytes.
pub async fn discover(timeout: Duration) -> Result<Vec<Discovered>> {
    let socket = UdpSocket::bind(("0.0.0.0", 0)).await?;
    socket.set_broadcast(true)?;

    let local = local_address()?;
    let [a, b, c, _] = local.octets();
    let probe = probe_message();

    let _ = socket
        .send_to(
            &probe,
            SocketAddr::from((Ipv4Addr::new(a, b, c, 255), PORT)),
        )
        .await;
    for host in 1..=254u8 {
        // A refusal on one address says nothing about the rest.
        let _ = socket
            .send_to(
                &probe,
                SocketAddr::from((Ipv4Addr::new(a, b, c, host), PORT)),
            )
            .await;
    }

    Ok(collect(&socket, timeout).await)
}

/// Ask one address directly — a bulb remembered from a previous run does not
/// need the subnet swept for it.
pub async fn probe(address: Ipv4Addr, timeout: Duration) -> Result<Option<Discovered>> {
    let socket = UdpSocket::bind(("0.0.0.0", 0)).await?;
    socket
        .send_to(&probe_message(), SocketAddr::from((address, PORT)))
        .await?;

    Ok(collect(&socket, timeout).await.into_iter().next())
}

/// Gather replies until the window closes, one per address.
///
/// Anything that does not decode as a bulb's `getSystemConfig` is dropped
/// silently: a sweep hears from whatever else listens on that port, and that
/// is ordinary.
async fn collect(socket: &UdpSocket, timeout: Duration) -> Vec<Discovered> {
    let mut found: HashMap<Ipv4Addr, Discovered> = HashMap::new();
    let deadline = tokio::time::Instant::now() + timeout;
    let mut buffer = [0u8; MAX_REPLY];

    loop {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            break;
        }

        match tokio::time::timeout(remaining, socket.recv_from(&mut buffer)).await {
            Err(_) => break,
            Ok(Err(_)) => continue,
            Ok(Ok((read, from))) => {
                // Keyed by where the datagram came from: the payload carries
                // no address of its own to trust or distrust.
                let IpAddr::V4(address) = from.ip() else {
                    continue;
                };
                if let Ok(Some(config)) =
                    decode_reply::<SystemConfig>(address, "getSystemConfig", &buffer[..read])
                {
                    found.insert(address, Discovered { address, config });
                }
            }
        }
    }

    let mut bulbs: Vec<Discovered> = found.into_values().collect();
    bulbs.sort_by_key(|bulb| bulb.address);
    bulbs
}

/// The address this host uses to reach the LAN — the same trick as in
/// `twinkly`: a connected datagram socket sends nothing, it only makes the
/// kernel pick a source address.
///
/// ⚠️ Assumes a /24, as `twinkly` does.
fn local_address() -> Result<Ipv4Addr> {
    let probe = std::net::UdpSocket::bind(("0.0.0.0", 0))?;
    probe.connect(("192.0.2.1", 9))?;

    match probe.local_addr()?.ip() {
        IpAddr::V4(address) => Ok(address),
        IpAddr::V6(_) => Err(Error::Network("no IPv4 route to the local network".into())),
    }
}
