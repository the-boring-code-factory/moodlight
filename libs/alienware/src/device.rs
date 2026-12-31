//! Finding a controller and talking to it through `/dev/hidraw*`.
//!
//! hidraw rather than libusb: the kernel's HID driver keeps the device, so
//! nothing is detached, and access is one udev rule
//! (`udev/70-moodlight-alienware.rules`). The kernel turns a write into the
//! same `SET_REPORT` control transfer the controller expects.

use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::thread::sleep;
use std::time::Duration;

use crate::error::{Error, Result};
use crate::model::{self, Model, VENDOR_ID};
use crate::protocol::{self, Packet, Reset, Rgb, STATUS_READY};

/// A controller on this machine, known or not.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Discovered {
    /// `/dev/hidrawN`.
    pub node: PathBuf,
    pub product_id: u16,
    /// `None` for an Alienware controller this library has no zones for.
    pub model: Option<&'static Model>,
}

/// Every Alienware lighting controller the kernel exposes. Reads sysfs only;
/// nothing is opened.
pub fn discover() -> Vec<Discovered> {
    let Ok(entries) = fs::read_dir("/sys/class/hidraw") else {
        return Vec::new();
    };
    let mut found: Vec<Discovered> = entries
        .flatten()
        .filter_map(|entry| {
            let uevent = fs::read_to_string(entry.path().join("device/uevent")).ok()?;
            let product_id = parse_hid_id(&uevent)?;
            Some(Discovered {
                node: Path::new("/dev").join(entry.file_name()),
                product_id,
                model: model::by_product_id(product_id),
            })
        })
        .collect();
    found.sort_by(|a, b| a.node.cmp(&b.node));
    found
}

/// The product id from a uevent's `HID_ID=0003:0000187C:00000523` line, if
/// the vendor is Alienware.
fn parse_hid_id(uevent: &str) -> Option<u16> {
    let id = uevent
        .lines()
        .find_map(|line| line.strip_prefix("HID_ID="))?;
    let mut parts = id.split(':').skip(1);
    let vendor = u32::from_str_radix(parts.next()?, 16).ok()?;
    let product = u32::from_str_radix(parts.next()?, 16).ok()?;
    (vendor == u32::from(VENDOR_ID)).then_some(product as u16)
}

/// An open controller.
pub struct Controller {
    node: String,
    file: File,
}

/// How long `wait_ready` keeps asking. The controller answers within a few
/// milliseconds after a reset; this is a bound, not a delay.
const READY_TRIES: u32 = 50;
const READY_PAUSE: Duration = Duration::from_millis(10);

impl Controller {
    pub fn open(node: impl AsRef<Path>) -> Result<Self> {
        let node = node.as_ref().display().to_string();
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .open(&node)
            .map_err(|source| Error::Io {
                node: node.clone(),
                source,
            })?;
        Ok(Self { node, file })
    }

    fn io(&self, source: std::io::Error) -> Error {
        Error::Io {
            node: self.node.clone(),
            source,
        }
    }

    fn send(&mut self, packet: Packet) -> Result<()> {
        self.file.write_all(&packet).map_err(|e| self.io(e))
    }

    /// Input report 1, fetched with `HIDIOCGINPUT`: the controller's answer
    /// to the last `get_status`.
    #[cfg(target_os = "linux")]
    pub fn read_status(&mut self) -> Result<[u8; protocol::PACKET_LENGTH]> {
        use std::os::fd::AsRawFd;

        let mut buffer = [0u8; protocol::PACKET_LENGTH];
        buffer[0] = 0x01;
        // _IOC(_IOC_READ | _IOC_WRITE, 'H', 0x0A, len)
        let request = (3u64 << 30) | ((buffer.len() as u64) << 16) | (0x48 << 8) | 0x0a;
        // SAFETY: the buffer outlives the call and its length is the one
        // encoded in the request.
        let read = unsafe { libc::ioctl(self.file.as_raw_fd(), request as _, buffer.as_mut_ptr()) };
        if read < 0 {
            return Err(self.io(std::io::Error::last_os_error()));
        }
        Ok(buffer)
    }

    /// No hidraw outside Linux: never reached, since nothing is discovered
    /// and `open` has no node to open.
    #[cfg(not(target_os = "linux"))]
    pub fn read_status(&mut self) -> Result<[u8; protocol::PACKET_LENGTH]> {
        Err(self.io(std::io::Error::from(std::io::ErrorKind::Unsupported)))
    }

    /// Asks until the controller says it is ready. The status byte comes
    /// first; a controller that echoes the report id puts it second.
    pub fn wait_ready(&mut self) -> Result<()> {
        for _ in 0..READY_TRIES {
            self.send(protocol::get_status())?;
            let status = self.read_status()?;
            if status[0] == STATUS_READY || (status[0] == 0x01 && status[1] == STATUS_READY) {
                return Ok(());
            }
            sleep(READY_PAUSE);
        }
        Err(Error::NotReady {
            node: self.node.clone(),
        })
    }

    /// Shows a fixed colour on each group of zones, at once. Zones left out
    /// keep the lights-on default of the reset.
    ///
    /// Nothing is saved: after a reboot, sleep, or a change of power source
    /// the controller goes back to the theme stored in it.
    pub fn show(&mut self, colours: &[(u32, Rgb)]) -> Result<()> {
        self.send(protocol::reset(Reset::AllLightsOn))?;
        self.wait_ready()?;
        for (block, (zones, colour)) in (1u8..).zip(colours) {
            self.send(protocol::set_colour(block, *zones, *colour))?;
            self.send(protocol::loop_block_end())?;
        }
        self.send(protocol::transmit_execute())
    }

    /// Every zone of `model` off.
    pub fn off(&mut self, model: &Model) -> Result<()> {
        self.show(&[(model.all_zones(), Rgb::BLACK)])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_product_id_of_an_alienware_controller() {
        let uevent = "DRIVER=hid-generic\nHID_ID=0003:0000187C:00000523\nHID_NAME=Alienware M18x\n";
        assert_eq!(parse_hid_id(uevent), Some(0x0523));
    }

    #[test]
    fn ignores_other_vendors() {
        let uevent = "HID_ID=0003:00001532:00000226\n";
        assert_eq!(parse_hid_id(uevent), None);
    }
}
