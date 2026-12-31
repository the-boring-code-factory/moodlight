//! Drive the lighting controller of Alienware computers.
//!
//! **A protocol library, and nothing else**, like `wiz` and `twinkly`: it
//! knows about controllers and zones, not about groups or ambiences.
//!
//! ⚠️ **The protocol is not documented by the vendor.** It comes from the
//! community's reverse engineering, the Linux `alienfx` project above all.
//! That project is GPLv3, so it was read as a description and nothing is
//! copied from it. The Alienware 18 (`187c:0523`) is the model checked on
//! real hardware, on 2026-12-30.
//!
//! ```no_run
//! use alienware::{discover, Controller, Rgb};
//!
//! for found in discover() {
//!     let Some(model) = found.model else { continue };
//!     let mut controller = Controller::open(&found.node)?;
//!     controller.show(&[(model.all_zones(), Rgb::new(0x00, 0x80, 0xff))])?;
//! }
//! # Ok::<(), alienware::Error>(())
//! ```

mod device;
mod error;
pub mod model;
pub mod protocol;

pub use device::{discover, Controller, Discovered};
pub use error::{Error, Result};
pub use model::{Model, Zone};
pub use protocol::Rgb;
