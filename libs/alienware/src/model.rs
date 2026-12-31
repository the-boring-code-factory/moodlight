//! The models: which product id, which zones. A model is data, not code —
//! the protocol is the same across the generation.

/// Alienware's USB vendor id.
pub const VENDOR_ID: u16 = 0x187c;

/// One lit area of the machine, addressed by a bit in a 32-bit mask.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Zone {
    /// Stable identifier, kebab-case: what the application stores.
    pub id: &'static str,
    /// Shown to the person.
    pub label: &'static str,
    pub mask: u32,
    /// Where the zone sits in the row the application paints across, left to
    /// right. `None` for a zone with no place in that row (the lid, a status
    /// LED): it shows the picture's average.
    pub column: Option<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Model {
    pub name: &'static str,
    pub product_id: u16,
    pub zones: &'static [Zone],
}

impl Model {
    pub fn zone(&self, id: &str) -> Option<&Zone> {
        self.zones.iter().find(|zone| zone.id == id)
    }

    /// How many columns the placed zones span: the width of the row the
    /// application paints. 0 when no zone is placed.
    pub fn columns(&self) -> u8 {
        self.zones
            .iter()
            .filter_map(|zone| zone.column)
            .max()
            .map_or(0, |last| last + 1)
    }

    /// Every zone at once.
    pub fn all_zones(&self) -> u32 {
        self.zones.iter().fold(0, |mask, zone| mask | zone.mask)
    }
}

const fn zone(id: &'static str, label: &'static str, mask: u32) -> Zone {
    Zone {
        id,
        label,
        mask,
        column: None,
    }
}

const fn placed(id: &'static str, label: &'static str, mask: u32, column: u8) -> Zone {
    Zone {
        id,
        label,
        mask,
        column: Some(column),
    }
}

/// Alienware 18 (2013–2014). Zones found by blinking each bit in turn and
/// looking, on 2026-12-30; `0x0010`, `0x0200`, `0x0400`, `0x1000`, `0x4000`
/// and `0x8000` lit nothing. The painted row runs from the left side LED,
/// across the keyboard's three zones and the numpad, to the right side LED.
pub const ALIENWARE_18: Model = Model {
    name: "Alienware 18",
    product_id: 0x0523,
    zones: &[
        placed("keyboard-left", "Keyboard, left", 0x0001, 1),
        placed("keyboard-centre", "Keyboard, centre", 0x0002, 2),
        placed("keyboard-right", "Keyboard, right", 0x0004, 3),
        placed("numpad", "Numpad", 0x0008, 4),
        placed("led-left", "Left LED", 0x0020, 0),
        placed("led-right", "Right LED", 0x0040, 5),
        zone("hood", "Hood", 0x0080),
        zone("alien-logo", "Alien logo", 0x0100),
        zone("wifi-led", "Wi-Fi LED", 0x0800),
        zone("power-button", "Power button", 0x2000),
    ],
};

/// Every model this library knows.
pub const MODELS: &[Model] = &[ALIENWARE_18];

pub fn by_product_id(product_id: u16) -> Option<&'static Model> {
    MODELS.iter().find(|model| model.product_id == product_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zones_are_distinct_single_bits() {
        for model in MODELS {
            let mut seen = 0;
            for zone in model.zones {
                assert_eq!(zone.mask.count_ones(), 1, "{}", zone.id);
                assert_eq!(seen & zone.mask, 0, "{}", zone.id);
                seen |= zone.mask;
            }
        }
    }

    #[test]
    fn the_alienware_18_is_found_by_its_product_id() {
        assert_eq!(by_product_id(0x0523).map(|m| m.name), Some("Alienware 18"));
        assert_eq!(ALIENWARE_18.all_zones(), 0x29ef);
        assert_eq!(ALIENWARE_18.columns(), 6);
    }

    #[test]
    fn placed_zones_fill_their_row_without_gaps_or_overlaps() {
        for model in MODELS {
            let mut columns: Vec<u8> = model.zones.iter().filter_map(|z| z.column).collect();
            columns.sort_unstable();
            let expected: Vec<u8> = (0..model.columns()).collect();
            assert_eq!(columns, expected, "{}", model.name);
        }
    }
}
