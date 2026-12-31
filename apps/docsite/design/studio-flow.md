# The effect studio

Rewritten 2026-12-22, from the maintainer's answers. The earlier pass limited
the studio to **colour only** — a library of named palettes — because an
ambience then had three channels and nothing could hold more. Since then an
ambience gained eight-way waves, starlight and a fourth channel, the
**reaction**, and the maintainer asked for the studio to become what the name
says: an editor of **layers**, each over **chosen LEDs**, as in Razer
Synapse's or Polychromatic's editor. Requirements: STU-1 to STU-9.

## The model

```
Composition            named, saved in the library, given to a group as a copy
└─ layers[]            bottom → top
   Layer (calque)      name · visible · blend onto what is beneath · opacity
   ├─ selection        which devices and which LEDs — per device shape
   └─ effects[]        stacked inside the layer, bottom → top
      Effect           today's Ambience: colour × motion × brightness + reaction
```

- **An effect is the ambience that already exists.** Nothing is thrown away:
  every colour source, motion, brightness and reaction — and the panel that
  edits them — is an effect, unchanged.
- **A layer is where the selection lives.** Its effects light only the LEDs
  the layer covers; outside them, the layer is transparent.
- **A group's ambience is a composition of one layer, one effect, covering
  everything.** That keeps the dashboard as it is: a card still edits its
  ambience in place. A group given a richer composition says so on its card
  ("Effect «Night desk», 3 layers") and opens it in the studio.
- **Given as a copy.** Editing the saved composition later does not change
  the groups that took it — the same rule as choosing "Rainbow" today.

### Selection, per device shape

A group mixes shapes: a 6×22 keyboard, a 1×14 mouse, a 1×1 mat, a Twinkly
strip. A selection is therefore kept **per shape**:

```
selection: {
  "6x22": { cells: [[2,3],[2,4],[3,2],[3,3],[3,4]] },   // Z Q S D on a keyboard
  "1x14": "all",
  otherwise: "none"            // or "all" — per layer
}
```

- Made on the device's own picture in the studio: click a key, drag across
  several, or take a whole row or the whole device.
- Any device of the same shape takes the same selection, so a composition
  made on one Huntsman works on another — and on any 6×22 keyboard, though a
  different board may put a different key in a cell.
- A shape the layer says nothing about is covered entirely or not at all,
  chosen per layer: a "WASD glow" layer covers nothing on the mouse; a
  "breathing base" layer covers everything everywhere.

### Composing

Per LED, layers are composed bottom to top, and inside a layer its effects
bottom to top:

```
pixel = black
for layer in layers (visible, covering this LED):
    colour = black
    for effect in layer.effects:
        colour = blend(colour, effect.at(row, column, tick, presses), effect.blend)
    pixel = mix(pixel, blend(pixel, colour, layer.blend), layer.opacity)
```

Blend modes, to start: **over** (the layer replaces what is beneath, where it
is lit), **lighter** (the brighter of the two per channel — what the reaction
uses today), **add**, **multiply** (darkens: a mask, a vignette). Pure, in
Rust (`razer/engine`) and its TypeScript twin, tested on the same cases — the
rule every channel has followed so far.

### Rhythm

Today's speeds are sliders over a range. Two additions:

- **Exact figures**: each speed shows its value and takes a typed one (a wave
  in seconds per crossing, a pulse in seconds per breath, a twinkle in
  milliseconds), with a finer step than the slider's.
- **A tempo for the composition** (beats per minute): any speed can be set
  in beats instead of seconds — "one crossing every 2 beats" — so layers keep
  time with each other, and changing the tempo moves them all together.

**As built**: the tempo is the composition's, and "in beats" is per effect —
one cycle every N beats, for everything running in it (a drifting palette, a
wave, a pulse, a twinkle). The studio writes the speeds; the engine never
hears of beats. A speed moved by hand afterwards is a choice to leave the
tempo, and the effect lets its beats go.

## The page

Laid out as an image editor since 2026-12-30 (STU-16), at the maintainer's
request — the layout people already know from Photoshop or Krita, turned to
lighting:

```
┌ Effect studio ──────────────────────────────────────────────────────────┐
│ [ Night desk ]  [ Save ]  [ Open ▾ ]  [ New ]  Keep time ♩ 96   Give to ▾│
├──────────────────────────────────────────────┬──────────────────────────┤
│  THE DESK                                    │ LAYERS                   │
│  ┌────────────────────────────────────────┐  │ ⠿ 👁 WASD glow           │
│  │✋  every device, where it stands, lit  │  │ ⠿ 👁 Base breathing      │
│  │⊕  by the composition; drag to move    │  │ [ + Layer ]              │
│  │✥ ↺ · ⬚ ◯ ➰ · ↶ ↷  devices, zones, undo │  │ EFFECTS of WASD glow     │
│  └────────────────────────────────────────┘  │ LAYER   blend · opacity  │
│                                              │ EFFECT  the ambience     │
│                                              │ WHERE IT LANDS           │
└──────────────────────────────────────────────┴──────────────────────────┘
```

- **The floating bar** sits over the desk's top-left corner, as an editor
  floats its tools, in sections by what they act on — the way a CAD program
  groups its commands (2026-12-31):
  - **the workspace**: Hand (H), zoom in (+), zoom out (−), the whole desk (0);
  - **the devices**: Move (V), resetting the arrangement;
  - **the lighting zones**: Select (S), Rectangle (M), Ellipse (E), Lasso (L);
  - **the history**: Undo and Redo, named on hover with the step they take.

  One tool at a time across the sections; each section is a group, and a
  tool group within it takes the arrow keys. A letter typed in a field stays
  in the field. The bar belongs to the desk (`desk-view`), so the desk shown
  anywhere else brings it along.

- **The workspace** stays in sight while the panels scroll, and takes the
  window's height (2026-12-31): no heading shown, no paragraph of
  explanations under it — they are read out with the desk, and the
  interface will present itself through a walkthrough (STU-18, #182).
- **The composition's verbs** (name, save, open, new, keep time, give) are
  in a bar above for now; it is meant to give way to something more
  discreet, leaving the window to the desk.
- **Layers** and **effects** reorder by drag and, without a pointer, by a
  grip that takes ↑ and ↓ — the same pattern as the show's cards.
- **Where it lands** stays the way to pick without a pointer, on a shape,
  cell by cell, until a cursor moves over the desk's LEDs.

### Undo and redo

Asked on 2026-12-31, built with the **command pattern**: every edit is a
command that knows its label, how to undo it and how to redo it, recorded by
`EditHistory` once it is made.

- **One history for the studio and the desk.** Picking keys and then moving
  the keyboard are two steps of one piece of work; Undo takes them back in
  that order, whichever store holds each.
- **The studio's commands are snapshots**: the draft is immutable, so a
  command keeps the draft, layer and effect from before and after. An edit
  that changes nothing records nothing. The desk's keep its placements, and
  undoing writes them back to `desk.json`.
- **Quick edits of one kind are one step** — a held arrow key, a colour
  dragged across the picker, a name typed — when they come within a second.
- **Keys**: Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y, outside a field: a field keeps
  its own undo.
- Opening, saving and giving are not edits of the draft: saving is not
  undone, and nothing is kept between sessions.

## Building it — in steps

Each step is a commit of its own, usable, and working in the browser/mock
path first.

1. **The model and the engine** (STU-1, STU-9): `Composition`, `Layer`,
   `Selection`, blend modes, in Rust and TypeScript; a group holds a
   composition, an old saved group's ambience read as a one-layer one.
   Tested on both sides. No interface change.
2. **The library** (STU-6): `compositions.json`, commands to list, save,
   remove and give to a group; the mock.
3. **The studio, layers and effects** (STU-4, STU-5, STU-7): the page above
   without the selection — every layer covers everything. The group card
   names a richer composition.
4. **The selection** (STU-2, STU-3): the device drawn LED by LED, click and
   drag, keyboard cursor, per-shape storage.
5. **Rhythm** (STU-8): exact figures, then the tempo.

## The desk

Asked 2026-12-30, from the maintainer's answers. Until now the preview drew
**one shape** at a time, picked from a list. The studio must show **the real
desk instead**: every device Moodlight can light, side by side, each drawn as
close to the hardware as possible — a keyboard and a mouse on a mat, the
Twinkly lights above, a WiZ bulb on each side when they are on, the
Alienware when it is lit. Razer's Chroma Studio does the same with its
devices; requirements STU-10 to STU-15.

### The desk model

```
Desk                   saved in desk.json, through the backend (validated)
└─ placements[]        one per device: id · x · y (mm) · rotation
Device drawing         per model, in the device's own millimetres
├─ outline             SVG path: the body, as close to the model as known
└─ leds[]              row · column · x · y · w · h · shape (key, dot, segment)
```

- **Millimetres**, so a keyboard, a mouse and a light string keep their real
  proportions.
- **Placed automatically, then movable.** A device with no saved place gets
  one by kind: keyboard in the middle, mouse on the mat to its right, light
  strings above, bulbs on the sides, a computer behind. It can then be
  dragged, or moved and turned with the keyboard alone, and the arrangement
  is saved — so the desk can be made to match the real one.
- **What is shown**: the devices Moodlight can light right now. A WiZ bulb
  appears when it is on, the Alienware when Moodlight lights it.
- **Drawings**: a keyboard from its key layout (`keyboard-layout.ts`), a
  Twinkly from the layout the Twinkly app mapped (`/xled/v1/led/layout/full`)
  when there is one, else a line; the other kinds from a drawing per model,
  with a fallback per kind.

### Effects across the desk

The effects are drawn **in desk coordinates**, not per device: a wave enters
on the left of the desk and crosses the keyboard, then the mouse, then the
mat, as one picture, and a ripple from a key spreads to the devices around
it. Each LED takes the colour of the point of the desk it stands on — which
is why the arrangement matters, and why it can be made to match reality.

- The engine samples an effect at a **position** (`u, v` in the desk's
  bounds) rather than at a grid cell. Rust and its TypeScript twin change
  together, tested on the same cases (STU-9).
- The desk's LED positions reach the engine with the saved arrangement, so
  the effects run the same with the window closed.
- **The device-by-device mapping stays** for groups and compositions made
  before: a composition says which space it is drawn in, `device` (today) or
  `desk`.

### Selecting on the desk

- **Tools**: a click, a rectangle, an ellipse and a lasso, plus whole device,
  whole row, all and none. Shift adds to the selection, Alt takes away.
- **Kept per device shape** (STU-3, chosen again on 2026-12-30): what is
  selected on one 6×22 keyboard applies to any 6×22 keyboard, so a
  composition carries over to another desk. Two identical devices on the
  same desk therefore share their selection.
- Without a pointer: a cursor moves over the LEDs with the arrow keys, Space
  toggles, as on today's preview — to come; until then the cell grid of
  _Where it lands_ is the way.
- **Built on 2026-12-31**: Select (S) takes the LED under the pointer, or the
  whole device when it lands on the body, or clears on the empty desk;
  Rectangle (M), Ellipse (E) and Lasso (L) take the LEDs whose centre they
  cover — a mat's ring by its edges. A pick on the desk changes several
  shapes at once and is one step to undo. What the layer covers is outlined,
  the rest dimmed, while a selection tool is in hand.
- **What a selection is, saved**: no list of key codes. Each shape of device
  (`6x22`, `1x14`…) keeps a cover — all, none, or a mask of its cells, row
  by row — in the layer (`compositions.json`). An LED is named by its
  position in the shape's grid; a key's name (`keyName`) only labels it.

### One renderer, room for a second

The desk is drawn in **SVG**: every LED is an element, reachable without a
pointer, testable in a story's play, themed by CSS. A desk holds a few
hundred LEDs, a few thousand with a large light string, which SVG handles.

**PixiJS** (WebGL) was considered as a second renderer, switched from the
studio, and kept in reserve (2026-12-30): it comes in only if SVG proves too
slow — a Twinkly of several thousand LEDs animated at full rate. To keep that
door open at no cost, the renderer only **draws a scene** — the placements,
the drawings, each LED's colour for the frame, the selection and the view
(pan and zoom) — and turns a pointer into a desk position. Tools, hit tests
and the view live outside it, in desk coordinates, so a second renderer
would select the same way without anything being written twice.

### Building it — in steps

1. **The desk, shown** (STU-10, STU-11, STU-16) — done 2026-12-30: the drawings, the automatic
   placement, `desk.json` and its commands, the mock; the studio shows the
   desk in SVG, devices dragged and moved with the keys, pan and zoom.
2. **Selecting on the desk** (STU-12, STU-17) — built 2026-12-31: the
   tools, stored per shape, and undo and redo for every edit; the keyboard
   cursor over the desk's LEDs is still to come.
3. **Effects across the desk** (STU-13): the engine samples positions, Rust
   and TypeScript, the composition's space.
4. **PixiJS** (STU-14), only if SVG proves too slow: the second renderer and
   the switch.
5. **Drawings closer to the hardware** (STU-15): per model, the Twinkly
   layout.

## Open, to decide on the way

- Whether a layer's selection could also follow **what was pressed** — a
  layer covering "the keys struck in the last second" — which would make the
  reaction a kind of selection rather than a channel.
- Whether a single device's picture should come from OpenRazer's own layout
  data, when it has one, instead of a layout written here.
