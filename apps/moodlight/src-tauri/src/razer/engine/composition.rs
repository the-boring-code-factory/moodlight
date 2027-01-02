//! Compositions: layers of effects, each over the LEDs it was given.
//!
//! An **effect** is an ambience — colour × motion × brightness, plus a
//! reaction — and nothing in `ambience` changes for it. A **layer** stacks
//! effects and says where they land: its `Selection`, kept per device shape,
//! so a layer made on one 6x22 keyboard lands on the same cells of any other.
//! A **composition** stacks layers, bottom to top.
//!
//! A group's plain ambience is a composition of one layer and one effect,
//! covering everything — `Composition::single` — which is how a group saved
//! before there were compositions is drawn, unchanged.
//!
//! ⚠️ **Written twice**, like the ambience: `libs/backend-api`'s
//! `composition.ts` draws the studio's preview with the same rules, and the
//! same cases are tested on both sides.

use std::collections::BTreeMap;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use super::ambience::{Ambience, Tick};
use super::frame::{Frame, Geometry, Rgb};
use super::reaction::Press;

/// How a layer — or an effect inside one — lands on what is beneath it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Blend {
    /// Replaces what is beneath, within the selection — black included.
    #[default]
    Over,
    /// The brighter of the two, channel by channel: light laid over light,
    /// what the reaction already does.
    Lighter,
    /// The sum, clipped. Brightens; two halves make a whole.
    Add,
    /// The product. Darkens: a mask, a vignette.
    Multiply,
}

impl Blend {
    pub fn apply(self, beneath: Rgb, above: Rgb) -> Rgb {
        let each = |f: fn(u8, u8) -> u8| {
            Rgb::new(
                f(beneath.r, above.r),
                f(beneath.g, above.g),
                f(beneath.b, above.b),
            )
        };
        match self {
            Self::Over => above,
            Self::Lighter => beneath.lighter(above),
            Self::Add => each(|a, b| a.saturating_add(b)),
            Self::Multiply => each(|a, b| ((u16::from(a) * u16::from(b) + 127) / 255) as u8),
        }
    }
}

/// What a layer covers on one device, or one shape of device.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Cover {
    All,
    None,
    /// These cells, as `[row, column]` — columns past 255 included: a
    /// Twinkly string has a column per LED. A cell outside the device is
    /// ignored — a selection made on a bigger board loses its edge, it does
    /// not fail.
    Cells {
        cells: Vec<[u16; 2]>,
    },
}

/// How a gesture meets the selection already there.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GestureMode {
    Replace,
    Add,
    Subtract,
}

/// One gesture of the studio's that built a selection on a device: a group
/// (`row-3`, `wasd`, `all`) or the elements it caught, by name (`KeyW`,
/// `led-3`). Kept so a selection can be replayed on another device of the
/// same kind; the engine never reads it — the cells in `devices` are what
/// it paints, and the studio works them out from the gestures.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Gesture {
    pub mode: GestureMode,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub elements: Option<Vec<String>>,
}

/// Which LEDs a layer lands on: the device's own entry, by participant id,
/// so two Twinklys of one size take different effects; then its shape's,
/// which carries a selection to another device of that shape; then
/// `otherwise`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Selection {
    /// Keyed by participant — `twinkly-…`, a Razer serial.
    #[serde(default)]
    pub devices: BTreeMap<String, Cover>,
    /// Keyed by `Selection::shape` — `"6x22"`, `"1x14"`.
    #[serde(default)]
    pub shapes: BTreeMap<String, Cover>,
    /// For a device and a shape not listed: the whole device, or nothing of it.
    pub otherwise: bool,
    /// How each device's entry was made, keyed like `devices`: kept and
    /// given back as it came, so saving the library does not lose it.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub gestures: BTreeMap<String, Vec<Gesture>>,
}

impl Selection {
    /// Every LED of every device.
    pub fn everything() -> Self {
        Self {
            devices: BTreeMap::new(),
            shapes: BTreeMap::new(),
            otherwise: true,
            gestures: BTreeMap::new(),
        }
    }

    /// The key a shape is stored under.
    pub fn shape(geometry: Geometry) -> String {
        format!("{}x{}", geometry.rows, geometry.columns)
    }

    /// What it covers on a device of this shape, cell by cell, row by row.
    /// `None` when it covers nothing, so a layer can be skipped whole.
    pub fn mask(&self, geometry: Geometry) -> Option<Vec<bool>> {
        self.mask_for(geometry, None)
    }

    /// The same, for one device: its own entry first, then its shape's.
    pub fn mask_for(&self, geometry: Geometry, device: Option<&str>) -> Option<Vec<bool>> {
        let count = geometry.led_count();
        let cover = device
            .and_then(|device| self.devices.get(device))
            .or_else(|| self.shapes.get(&Self::shape(geometry)));
        let mask = match cover {
            Some(Cover::All) => vec![true; count],
            Some(Cover::None) => return None,
            Some(Cover::Cells { cells }) => {
                let mut mask = vec![false; count];
                for [row, column] in cells {
                    if *row < u16::from(geometry.rows) && *column < geometry.columns {
                        mask[usize::from(*row) * usize::from(geometry.columns)
                            + usize::from(*column)] = true;
                    }
                }
                mask
            }
            None if self.otherwise => vec![true; count],
            None => return None,
        };
        mask.contains(&true).then_some(mask)
    }
}

/// An ambience inside a layer, and how it lands on the effects beneath it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Effect {
    pub ambience: Ambience,
    #[serde(default)]
    pub blend: Blend,
    /// One cycle every this many beats of the composition's tempo. Read by
    /// the studio, which writes the speeds from it; the engine draws the
    /// speeds and never needs it.
    #[serde(default)]
    pub beats: Option<f32>,
}

/// A calque: effects stacked over a selection.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Layer {
    pub name: String,
    pub visible: bool,
    #[serde(default)]
    pub blend: Blend,
    /// 0..1, how much of the layer shows over what is beneath.
    pub opacity: f32,
    pub selection: Selection,
    pub effects: Vec<Effect>,
}

/// Layers, bottom to top, under a name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Composition {
    /// What the library keeps it under and a group follows it by: stable
    /// across renames, which the studio saves as they are typed. Empty in a
    /// composition saved before there were ids, and in a group's own copy;
    /// the library gives the first one on reading it.
    #[serde(default)]
    pub id: String,
    pub name: String,
    pub layers: Vec<Layer>,
    /// Beats per minute, when the effects keep time together.
    #[serde(default)]
    pub tempo: Option<f32>,
}

impl Composition {
    /// A plain ambience as a composition: one layer, one effect, everywhere.
    pub fn single(ambience: Ambience) -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            layers: vec![Layer {
                name: "Ambience".into(),
                visible: true,
                blend: Blend::Over,
                opacity: 1.0,
                selection: Selection::everything(),
                effects: vec![Effect {
                    ambience,
                    blend: Blend::Over,
                    beats: None,
                }],
            }],
            tempo: None,
        }
    }

    /// The ambience that speaks for it where only one can be shown — a card's
    /// summary, the interface's colour: the first effect of the lowest
    /// visible layer, which is usually the base everything else sits on.
    pub fn lead(&self) -> Option<&Ambience> {
        self.layers
            .iter()
            .filter(|layer| layer.visible)
            .flat_map(|layer| layer.effects.iter())
            .map(|effect| &effect.ambience)
            .next()
    }

    /// How long a press matters for, when anything in it reacts.
    pub fn reacts_for(&self) -> Option<Duration> {
        self.effects()
            .filter_map(|effect| effect.ambience.reaction.as_ref())
            .map(|reaction| reaction.lasts())
            .max()
    }

    fn effects(&self) -> impl Iterator<Item = &Effect> {
        self.layers
            .iter()
            .filter(|layer| layer.visible)
            .flat_map(|layer| layer.effects.iter())
    }

    pub fn compose(&self, geometry: Geometry, tick: Tick) -> Frame {
        self.compose_with(geometry, tick, &[])
    }

    /// The frame: layers bottom to top, each blended over what is beneath
    /// within its selection, at its opacity.
    pub fn compose_with(&self, geometry: Geometry, tick: Tick, presses: &[Press]) -> Frame {
        self.compose_on(None, geometry, tick, presses)
    }

    /// The frame for one participant, whose own selections it takes.
    pub fn compose_for(
        &self,
        device: &str,
        geometry: Geometry,
        tick: Tick,
        presses: &[Press],
    ) -> Frame {
        self.compose_on(Some(device), geometry, tick, presses)
    }

    fn compose_on(
        &self,
        device: Option<&str>,
        geometry: Geometry,
        tick: Tick,
        presses: &[Press],
    ) -> Frame {
        let mut frame = Frame::black(geometry);
        for layer in self.layers.iter().filter(|layer| layer.visible) {
            if layer.effects.is_empty() || layer.opacity <= 0.0 {
                continue;
            }
            let Some(mask) = layer.selection.mask_for(geometry, device) else {
                continue;
            };

            // The layer's own picture: its effects stacked onto black.
            let mut drawn = Frame::black(geometry);
            for effect in &layer.effects {
                let above = effect.ambience.compose_with(geometry, tick, presses);
                for_each_cell(geometry, |row, column| {
                    let pixel = effect
                        .blend
                        .apply(drawn.get(row, column), above.get(row, column));
                    drawn.set(row, column, pixel);
                });
            }

            let opacity = layer.opacity.clamp(0.0, 1.0);
            for_each_cell(geometry, |row, column| {
                let index = usize::from(row) * usize::from(geometry.columns) + usize::from(column);
                if !mask[index] {
                    return;
                }
                let beneath = frame.get(row, column);
                let blended = layer.blend.apply(beneath, drawn.get(row, column));
                frame.set(row, column, mix(beneath, blended, opacity));
            });
        }
        frame
    }
}

fn for_each_cell(geometry: Geometry, mut each: impl FnMut(u8, u16)) {
    for row in 0..geometry.rows {
        for column in 0..geometry.columns {
            each(row, column);
        }
    }
}

/// `from` towards `to`, by `amount` 0..1.
fn mix(from: Rgb, to: Rgb, amount: f32) -> Rgb {
    let channel = |a: u8, b: u8| {
        (f32::from(a) + (f32::from(b) - f32::from(a)) * amount)
            .round()
            .clamp(0.0, 255.0) as u8
    };
    Rgb::new(
        channel(from.r, to.r),
        channel(from.g, to.g),
        channel(from.b, to.b),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEYBOARD: Geometry = Geometry::new(6, 22);
    const STRIP: Geometry = Geometry::new(1, 14);

    const RED: Rgb = Rgb::new(255, 0, 0);
    const BLUE: Rgb = Rgb::new(0, 0, 255);
    const GREY: Rgb = Rgb::new(128, 128, 128);

    fn layer(colour: Rgb, selection: Selection) -> Layer {
        Layer {
            name: "layer".into(),
            visible: true,
            blend: Blend::Over,
            opacity: 1.0,
            selection,
            effects: vec![Effect {
                ambience: Ambience::still(colour),
                blend: Blend::Over,
                beats: None,
            }],
        }
    }

    fn of(layers: Vec<Layer>) -> Composition {
        Composition {
            id: String::new(),
            name: "test".into(),
            layers,
            tempo: None,
        }
    }

    fn cells(cells: &[[u16; 2]]) -> Selection {
        Selection {
            devices: BTreeMap::new(),
            shapes: BTreeMap::from([(
                "6x22".to_string(),
                Cover::Cells {
                    cells: cells.to_vec(),
                },
            )]),
            otherwise: false,
            gestures: BTreeMap::new(),
        }
    }

    #[test]
    fn a_single_ambience_draws_exactly_as_the_ambience_does() {
        // A group saved before compositions must not change by a pixel.
        let ambience = Ambience::still(Rgb::new(10, 200, 30));
        let tick = Tick::at(1.5);
        assert_eq!(
            Composition::single(ambience.clone()).compose(KEYBOARD, tick),
            ambience.compose(KEYBOARD, tick)
        );
    }

    #[test]
    fn a_layer_lands_on_its_cells_only() {
        let composition = of(vec![
            layer(BLUE, Selection::everything()),
            layer(RED, cells(&[[2, 3], [3, 3]])),
        ]);
        let frame = composition.compose(KEYBOARD, Tick::at(0.0));
        assert_eq!(frame.get(2, 3), RED);
        assert_eq!(frame.get(3, 3), RED);
        assert_eq!(frame.get(2, 4), BLUE);
        assert_eq!(frame.get(0, 0), BLUE);
    }

    #[test]
    fn a_shape_the_selection_does_not_name_follows_otherwise() {
        let mut keys_only = cells(&[[0, 0]]);
        assert_eq!(keys_only.mask(STRIP), None);
        keys_only.otherwise = true;
        assert_eq!(keys_only.mask(STRIP), Some(vec![true; 14]));
    }

    #[test]
    fn a_device_named_takes_its_own_entry_before_its_shape() {
        // Two strips of one size: the left one lit whole, the right one on
        // its first LED only, and any other strip on none of it.
        let mut selection = Selection {
            devices: BTreeMap::from([
                ("twinkly-left".to_string(), Cover::All),
                (
                    "twinkly-right".to_string(),
                    Cover::Cells {
                        cells: vec![[0, 0]],
                    },
                ),
            ]),
            shapes: BTreeMap::from([("1x14".to_string(), Cover::None)]),
            otherwise: true,
            gestures: BTreeMap::new(),
        };
        assert_eq!(
            selection.mask_for(STRIP, Some("twinkly-left")),
            Some(vec![true; 14])
        );
        let right = selection.mask_for(STRIP, Some("twinkly-right")).unwrap();
        assert_eq!(right.iter().filter(|cell| **cell).count(), 1);
        assert!(right[0]);
        assert_eq!(selection.mask_for(STRIP, Some("twinkly-other")), None);
        assert_eq!(selection.mask(STRIP), None);

        // A device given nothing stays dark, whatever its shape would take.
        selection.shapes.clear();
        selection
            .devices
            .insert("twinkly-left".to_string(), Cover::None);
        assert_eq!(selection.mask_for(STRIP, Some("twinkly-left")), None);
        assert_eq!(
            selection.mask_for(STRIP, Some("twinkly-other")),
            Some(vec![true; 14])
        );
    }

    #[test]
    fn a_selection_gives_back_the_gestures_it_was_given() {
        let json = r#"{
            "devices": { "kbd": { "kind": "cells", "cells": [[2, 1]] } },
            "otherwise": false,
            "gestures": { "kbd": [
                { "mode": "replace", "group": "wasd" },
                { "mode": "subtract", "elements": ["KeyA", "KeyS", "KeyD"] }
            ] }
        }"#;
        let selection: Selection = serde_json::from_str(json).unwrap();
        assert_eq!(selection.gestures["kbd"][1].mode, GestureMode::Subtract);
        let again: serde_json::Value = serde_json::to_value(&selection).unwrap();
        let given: serde_json::Value = serde_json::from_str(json).unwrap();
        assert_eq!(again["gestures"], given["gestures"]);
        // None kept, none written: a selection without gestures reads as before.
        let bare = serde_json::to_value(Selection::everything()).unwrap();
        assert!(bare.get("gestures").is_none());
    }

    #[test]
    fn two_devices_of_one_shape_draw_their_own_layers() {
        let only = |device: &str| Selection {
            devices: BTreeMap::from([(device.to_string(), Cover::All)]),
            shapes: BTreeMap::new(),
            otherwise: false,
            gestures: BTreeMap::new(),
        };
        let composition = of(vec![
            layer(RED, only("twinkly-left")),
            layer(BLUE, only("twinkly-right")),
        ]);
        let left = composition.compose_for("twinkly-left", STRIP, Tick::at(0.0), &[]);
        let right = composition.compose_for("twinkly-right", STRIP, Tick::at(0.0), &[]);
        assert_eq!(left.get(0, 5), RED);
        assert_eq!(right.get(0, 5), BLUE);
    }

    #[test]
    fn a_cell_outside_the_device_is_ignored() {
        let selection = cells(&[[0, 0], [9, 40]]);
        let mask = selection.mask(KEYBOARD).unwrap();
        assert_eq!(mask.iter().filter(|cell| **cell).count(), 1);
    }

    #[test]
    fn a_hidden_layer_and_an_empty_selection_draw_nothing() {
        let mut hidden = layer(RED, Selection::everything());
        hidden.visible = false;
        let nowhere = layer(RED, cells(&[]));
        let frame = of(vec![layer(BLUE, Selection::everything()), hidden, nowhere])
            .compose(KEYBOARD, Tick::at(0.0));
        assert_eq!(frame.get(0, 0), BLUE);
    }

    #[test]
    fn opacity_mixes_with_what_is_beneath() {
        let mut half = layer(Rgb::new(255, 255, 255), Selection::everything());
        half.opacity = 0.5;
        let frame = of(vec![layer(Rgb::BLACK, Selection::everything()), half])
            .compose(KEYBOARD, Tick::at(0.0));
        assert_eq!(frame.get(0, 0), GREY);
    }

    #[test]
    fn the_four_blends() {
        let below = Rgb::new(200, 100, 0);
        let above = Rgb::new(100, 200, 255);
        assert_eq!(Blend::Over.apply(below, above), above);
        assert_eq!(Blend::Lighter.apply(below, above), Rgb::new(200, 200, 255));
        assert_eq!(Blend::Add.apply(below, above), Rgb::new(255, 255, 255));
        assert_eq!(Blend::Multiply.apply(below, above), Rgb::new(78, 78, 0));
    }

    #[test]
    fn effects_inside_a_layer_stack_with_their_own_blend() {
        let mut both = layer(RED, Selection::everything());
        both.effects.push(Effect {
            ambience: Ambience::still(BLUE),
            blend: Blend::Add,
            beats: None,
        });
        let frame = of(vec![both]).compose(STRIP, Tick::at(0.0));
        assert_eq!(frame.get(0, 5), Rgb::new(255, 0, 255));
    }

    #[test]
    fn the_lead_is_the_first_visible_effect() {
        let mut hidden = layer(RED, Selection::everything());
        hidden.visible = false;
        let composition = of(vec![hidden, layer(BLUE, Selection::everything())]);
        assert_eq!(composition.lead(), Some(&Ambience::still(BLUE)));
    }

    #[test]
    fn it_reads_and_writes_the_shape_the_interface_sends() {
        let json = r##"{
            "name": "Night desk",
            "tempo": 96,
            "layers": [{
                "name": "WASD",
                "visible": true,
                "blend": "lighter",
                "opacity": 0.8,
                "selection": {
                    "devices": { "twinkly-left": { "kind": "all" } },
                    "shapes": { "6x22": { "kind": "cells", "cells": [[2, 3]] }, "1x14": { "kind": "all" } },
                    "otherwise": false
                },
                "effects": [{
                    "ambience": {
                        "colour": { "type": "palette", "colours": ["#ff0000"], "turnsPerSecond": 0, "repeats": 0 },
                        "motion": { "type": "none" },
                        "brightness": { "type": "fixed", "level": 1 }
                    },
                    "blend": "add",
                    "beats": 2
                }]
            }]
        }"##;
        let composition: Composition = serde_json::from_str(json).unwrap();
        assert_eq!(composition.tempo, Some(96.0));
        assert_eq!(composition.layers[0].blend, Blend::Lighter);
        assert_eq!(composition.layers[0].effects[0].beats, Some(2.0));
        assert_eq!(
            composition.layers[0].selection.devices.get("twinkly-left"),
            Some(&Cover::All)
        );
        let again: Composition =
            serde_json::from_str(&serde_json::to_string(&composition).unwrap()).unwrap();
        assert_eq!(again, composition);
    }

    #[test]
    fn selects_past_the_255th_led_of_a_long_string() {
        // A Twinkly of 400 LEDs is one row of 400 columns: its even LEDs,
        // picked on the desk, reach column 399. They used to be refused whole.
        let selection: Selection = serde_json::from_str(
            r#"{"devices":{"twinkly-a8bb50000001":{"kind":"cells","cells":[[0,1],[0,300],[0,399]]}},"shapes":{},"otherwise":false}"#,
        )
        .unwrap();
        let mask = selection
            .mask_for(Geometry::new(1, 400), Some("twinkly-a8bb50000001"))
            .unwrap();
        let lit: Vec<usize> = (0..400).filter(|&i| mask[i]).collect();
        assert_eq!(lit, [1, 300, 399]);
    }
}
