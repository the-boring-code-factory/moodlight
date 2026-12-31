//! The packets, as bytes. Nothing here touches a device.
//!
//! Every packet is HID output report 2: the report id, then eight bytes. The
//! controller of the Alienware 18 says so in its report descriptor (output
//! report 2 and input report 1, eight bytes each), which is the 9-byte
//! revision of the protocol, with colours on four bits per channel.

/// Bytes on the wire, report id included.
pub const PACKET_LENGTH: usize = 9;
pub type Packet = [u8; PACKET_LENGTH];

const REPORT_ID: u8 = 0x02;

const CMD_SET_COLOUR: u8 = 0x03;
const CMD_LOOP_BLOCK_END: u8 = 0x04;
const CMD_TRANSMIT_EXECUTE: u8 = 0x05;
const CMD_GET_STATUS: u8 = 0x06;
const CMD_RESET: u8 = 0x07;
const CMD_SET_SPEED: u8 = 0x0e;

/// First byte of the answer to `get_status`.
pub const STATUS_READY: u8 = 0x10;
pub const STATUS_BUSY: u8 = 0x11;

/// What `reset` does to the lights while the controller is reprogrammed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reset {
    AllLightsOff = 3,
    AllLightsOn = 4,
}

/// An 8-bit RGB colour, as the rest of the application speaks it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rgb {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

impl Rgb {
    pub const BLACK: Self = Self { r: 0, g: 0, b: 0 };

    pub const fn new(r: u8, g: u8, b: u8) -> Self {
        Self { r, g, b }
    }

    /// Down to the controller's four bits a channel, rounded to nearest:
    /// sixteen levels, so pale tints lose some precision.
    fn nibbles(self) -> (u8, u8, u8) {
        let four = |c: u8| ((u16::from(c) * 15 + 127) / 255) as u8;
        (four(self.r), four(self.g), four(self.b))
    }
}

fn packet(command: u8) -> Packet {
    let mut packet = [0; PACKET_LENGTH];
    packet[0] = REPORT_ID;
    packet[1] = command;
    packet
}

pub fn get_status() -> Packet {
    packet(CMD_GET_STATUS)
}

pub fn reset(kind: Reset) -> Packet {
    let mut packet = packet(CMD_RESET);
    packet[2] = kind as u8;
    packet
}

/// A fixed colour on every zone in `zones`, as step `block` of the sequence.
pub fn set_colour(block: u8, zones: u32, colour: Rgb) -> Packet {
    let (r, g, b) = colour.nibbles();
    let mut packet = packet(CMD_SET_COLOUR);
    packet[2] = block;
    packet[3] = (zones >> 16) as u8;
    packet[4] = (zones >> 8) as u8;
    packet[5] = zones as u8;
    packet[6] = (r << 4) | g;
    packet[7] = b << 4;
    packet
}

pub fn loop_block_end() -> Packet {
    packet(CMD_LOOP_BLOCK_END)
}

pub fn transmit_execute() -> Packet {
    packet(CMD_TRANSMIT_EXECUTE)
}

/// Transition speed for blinks and morphs; fixed colours ignore it.
pub fn set_speed(speed: u16) -> Packet {
    let mut packet = packet(CMD_SET_SPEED);
    packet[2..4].copy_from_slice(&speed.to_be_bytes());
    packet
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_colour_packet_packs_the_zone_and_four_bit_channels() {
        let packet = set_colour(1, 0x2001, Rgb::new(0xff, 0x00, 0x80));
        assert_eq!(
            packet,
            [0x02, 0x03, 0x01, 0x00, 0x20, 0x01, 0xf0, 0x80, 0x00]
        );
    }

    #[test]
    fn channels_round_to_the_nearest_of_sixteen_levels() {
        assert_eq!(Rgb::new(0, 8, 9).nibbles(), (0, 0, 1));
        assert_eq!(Rgb::new(255, 247, 246).nibbles(), (15, 15, 14));
    }

    #[test]
    fn control_packets_carry_only_their_command() {
        assert_eq!(get_status(), [2, 6, 0, 0, 0, 0, 0, 0, 0]);
        assert_eq!(reset(Reset::AllLightsOn), [2, 7, 4, 0, 0, 0, 0, 0, 0]);
        assert_eq!(loop_block_end(), [2, 4, 0, 0, 0, 0, 0, 0, 0]);
        assert_eq!(transmit_execute(), [2, 5, 0, 0, 0, 0, 0, 0, 0]);
        assert_eq!(set_speed(200), [2, 0x0e, 0, 200, 0, 0, 0, 0, 0]);
    }
}
