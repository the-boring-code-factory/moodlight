//! Discover and drive WiZ bulbs over their local UDP API.
//!
//! WiZ is Signify's Wi-Fi range — the maker of Philips Hue, but a different
//! product: no bridge, no account, no pairing. Each bulb answers JSON-RPC-like
//! datagrams on UDP port 38899 to whoever asks.
//!
//! **A protocol library, and nothing else**, like `twinkly`: it knows about
//! bulbs, not about groups or ambiences. The adapter that makes a bulb a
//! participant lives in the application.
//!
//! ⚠️ **The protocol is not documented by the vendor.** It comes from the
//! community's reverse engineering (pywizlight, openHAB's WiZ binding) and was
//! checked on 2026-12-29 against two Philips WiZ A19 colour bulbs, module
//! `ESP01_SHRGB1C_31`, firmware 1.35.0. What was verified that way says so at
//! the point it matters.
//!
//! ```no_run
//! # async fn example() -> wiz::Result<()> {
//! use std::time::Duration;
//!
//! for found in wiz::discover(Duration::from_secs(2)).await? {
//!     let bulb = wiz::Device::new(found.address);
//!     println!("{} — {:?}", found.config.module_name, bulb.pilot().await?);
//! }
//! # Ok(())
//! # }
//! ```

mod device;
mod discovery;
mod error;

pub use device::{decode_reply, Device, Pilot, Setting, SystemConfig};
pub use discovery::{discover, probe, Discovered};
pub use error::{Error, Result};
