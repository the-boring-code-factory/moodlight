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
Composition            named, saved in the library, followed by the groups turned on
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

**As built, then taken out** (2027-01-01): the tempo was the composition's,
and "in beats" per effect — one cycle every N beats, for everything running
in it — the studio writing the speeds, the engine never hearing of beats. A
switch, first "Keep time" and then **Tempo**, put every moving effect in
time at once. It was still not clear how to use it: a number of beats per
effect, with no view of time, does not show what moves with what. So the
interface lost the tempo and the beats, and the question goes to an
**animation editor** (#183) — time visible as a timeline, keys on an
effect's settings, a tempo as a grid to snap them to rather than a number
that rewrites speeds. The format keeps the optional `tempo` and `beats`, so
saved and exported effects stay readable.

## The page

Laid out as an image editor since 2026-12-30 (STU-16), at the maintainer's
request — the layout people already know from Photoshop or Krita, turned to
lighting:

```
┌──────────────────────────────────────────────┬──────────────────────────┐
│  THE DESK      ( GROUPS [Desk] [Lights] )    │ DEVICES | LAYERS         │
│  ┌────────────────────────────────────────┐  │ ⠿ 👁 WASD glow           │
│  │✋  the groups' devices, where they      │  │ ⠿ 👁 Base breathing      │
│  │⊕  stand, lit; hidden ones as ghosts    │  │ [ + Layer ]              │
│  │✥ ↺ · ⬚ ◯ ➰ · ↶ ↷  devices, zones, undo │  │                          │
│  └────────────────────────────────────────┘  │                          │
│                                              ├──────────────────────────┤
│                                              │ EFFECT of WASD glow      │
├──────────────────────────────────────────────┴──────────────────────────┤
│ [+ New] [Duplicate] [Rename] [Delete]                      [ Find… ]    │
│ ▐▌Night desk▐▌  ▐▌Dawn▐▌  ▐▌Forest▐▌  …  the library, scrolled sideways  │
│                    ╭─ ◇ EFFECTS  Night desk ▴ ─╮   Desk follows Night …  │
└─────────────────────────────────────────────────────────────────────────┘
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

- **The panels** — layers, effects, their properties, where a layer lands —
  were taken out on 2026-12-31, to come back one at a time around the desk
  rather than as the forms they were. The layers come first: a layer is a
  named selection of lit items (the numpad, every other LED of a Twinkly),
  and the desk selects for the layer chosen in its panel (STU-19).
- **The layers panel** (built 2026-12-31): the layers top first, each line
  saying how many elements it covers; added, removed, reordered by drag or
  from the grip with ↑ ↓, hidden, and renamed where it is listed (a double
  click or F2, Enter to keep, Escape to drop). A click on a layer unfolds,
  under its name, how it lands on the layers beneath — its blend and its
  opacity, one compact line — and a click on the chosen one folds it again:
  the setting sits on the layer it belongs to, as in an image editor, not
  in the effects panel where it read as the effects' own. Choosing a layer
  shows its
  selection on the desk, outlined — dashed while moving devices, firm with a
  selection tool in hand — and every pick lands on it: with a tool on the
  desk, or from a device's menu, by one of its groups. A new layer covers
  nothing until something is picked.
- **A menu on each layer** — a right click, or the Menu key or Shift+F10
  on its line: rename (F2), duplicate (Ctrl+J), hide or show, move up or
  down, clear its selection, remove. Its line says what it covers and what
  its effect does: "17 elements · #ff0000 · pulse".
- **The effects panel** (built 2026-12-31), under the layers: the chosen
  layer's **one** effect — the ambience panel a group card uses (colour, motion, brightness,
  reaction). A layer used to stack effects, each with its own blend; that
  made two ways of mixing, one per layer and one per effect, under the same
  word, and the first effect's blend did nothing. Two effects on the same
  elements are now two layers: Duplicate copies the selection, and each
  copy has its own blend and opacity. An effect over part of a layer
  (STU-22) is the same: a copy with a smaller selection. The model keeps a
  list of effects, so a composition saved with several still draws them,
  and the panel says it edits the first. A Paint colour source (STU-21) is
  to come.
- **The workspace** takes the
  window's height (2026-12-31): no heading shown, no paragraph of
  explanations under it — they are read out with the desk, and the
  interface presents itself through a walkthrough (STU-18, #182): seven
  steps on a first visit — the desk, its tools, the groups, the Devices and
  Layers tabs, the layer's effect, the library (its drawer opened for it) —
  replayed from the help button in the bar.
- **A narrow window** (2027-01-02): under 64rem there is no room for the
  panels beside the desk, and stacked under it they slid behind the
  workspace, which stays in sight. They are a drawer at the right edge
  instead, over the workspace — a handle always there, Escape closes it,
  inert while closed — as the library is one at the foot. Not a bar hidden
  until hovered: that works neither with a keyboard nor a finger, and it
  would fold away under a pointer that slips while a setting is changed.
  The floating bar wraps into a second column when the window is short.
- **The library is a drawer at the foot of the screen** (2026-12-31), as
  the background manager lists its show. Its handle is always there, fixed
  at the bottom: it names the composition open, and beside it is said what
  last happened. Pressed (or Enter), the drawer rises with a row of
  compositions scrolled sideways, each a snapshot of the desk lit by it
  (STU-34), the open one marked — from the first start, the four effects the website shows, which ship
  with the application (STU-33);
  ← → Home End move along it, Escape puts it down. Its toolbar is a row
  of icons (`syn-toolbar`), each named by its tooltip, centred with the
  filter beside it — on a wide screen, a bar on the left and a field on
  the right left the screen's width between them. The cards are all as
  tall as the tallest, and the row's scrollbar is the show's playlist's
  (`core/styles/_scrollbar.scss`), under the cards rather than over them. **Choosing one opens it,
  and the groups turned on follow it at once.** Its toolbar: New,
  Duplicate, Rename (or a double click or F2 on a card), Delete — in two
  presses, saying what becomes of its groups: deleting the one open moves
  the groups on to the next in the row, which opens (the one before when it
  was the last, a new one when none is left) — Import, Export (the
  one open), Export all, and a filter by name. **A right click on a card**
  (or the Menu key, Shift+F10) offers the same on that effect, open or
  not: Open, Duplicate, Rename, Delete, Export this effect (2027-01-01).
- **Each card is the desk in miniature** (STU-34, 2027-01-01): every
  device on the desk, the hidden ones left out, where it stands, lit by the
  composition as the desk would light it — a snapshot at one and a half
  seconds, so a wave has moved and a star has lit. The card pointed at or
  focused runs; the others hold still, so a long row does not flicker and
  costs nothing. It replaced a strip of sixteen coloured boxes, which said
  what the colours were but not where they would go. With no device to
  draw, the card falls back to that strip.
- **Effects travel as files** (STU-31): a `.json` stamped
  `"format": "moodlight-effects"` and a version, holding a list of
  compositions. Written and read by the Rust backend behind the native file
  dialog; a file of anything else, or from a newer version, is refused
  whole. Each composition read is validated again in the store, and one
  whose id the library already holds comes in beside it, with an id of its
  own — an import never overwrites.
- **No bar over the page any more**: with nothing to save, the name, Open,
  New and the status went to the library.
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
5. **Rhythm** (STU-8): exact figures; the tempo, built and taken out, goes
   to an animation editor (#183).

## The desk

Asked 2026-12-30, from the maintainer's answers. Until now the preview drew
**one shape** at a time, picked from a list. The studio must show **the real
desk instead**: every device Moodlight can light, side by side, each drawn as
close to the hardware as possible — a keyboard and a mouse on a mat, the
Twinkly lights above, a WiZ bulb on each side when they are on, the
Alienware when it is lit. Razer's Chroma Studio does the same with its
devices; requirements STU-10 to STU-15.

### Shown by group

Asked 2026-12-31 (STU-26). A composition is given to a **group**, so the
desk shows groups rather than every device found. A bar of the groups sits
centred over the desk, one button each (`syn-toggle-group`, any number on);
turning one off hides its devices, turning it on shows them again.

- The bar is labelled **Groups**, inside its own capsule: as clear as a
  label above it, and no taller.
- **A device in no group is not shown**: nothing could take what is
  composed on it. With no group at all, the desk says to make one on the
  dashboard.
- **Kept as the groups turned off**, in `DeskStore`, so a group made later
  shows at once. A way of looking, like the zoom: not saved, not undone.
- **Everything follows what is shown**: the picks and the layers panel's
  counts. A pick in "replace" clears only the
  devices shown; a selection on a hidden device is kept, and applies again
  when it is shown — or when the composition reaches a group that has it.
- **Give to** is gone from the bar over the page: the groups turned on are
  the ones the composition is for, and they **follow** it (STU-29), as a
  group can follow the desktop's picture.

### Following a composition

Asked 2026-12-31 (STU-29), replacing the copy given to a group; saved as
it is edited, with no save button, the same day.

- **Saved as it is edited.** There is no save button: every edit is saved
  after a 500 ms pause (a slider dragged is saved once), and the last one
  on leaving. A new composition is named "Effect N" and renamed where it is
  shown. Undo is how an edit is taken back.
- **Kept by id.** A composition has an id that survives a rename —
  renaming by name would fork it at every letter typed. One saved before
  there were ids is given one when the library is read.
- **The groups on are its followers**, by id (`follows`, in
  `groups.json`). The bar over the desk is not a way of looking but what
  the groups do: a group is on when it follows the composition open. Turning
  one on makes it follow — the composition is saved first if it was not —
  and turning it off ends that, leaving it lit as it was. A group the show
  feeds, or following another composition, is off, and its tooltip says
  what it follows. Choosing a composition in the library, or making a new
  one, takes the groups on along to it. Opening the studio changes nothing
  on the hardware. Each save reaches every follower; removing it leaves its
  followers the last version, following nothing. The draft's separate,
  unsaved preview is gone: the saved composition is the draft.
  _Until 2026-12-31 the bar was a local way of looking, and a group the
  show took over still showed on, as if it followed the studio._
- **Resumed where it was left** (STU-32): the composition last edited or
  chosen is the one open when the studio is entered again, and the one the
  library shows chosen. Kept by the window, as the hidden devices are.
- **Ended like the show's.** Colours chosen on a card, a copy, or the show
  end the following — joining the show ends it even before the show has a
  picture to give; following a composition ends the show's. A group follows
  one thing. The card says
  "Follows «Night desk» from the studio" — the name looked up by id in
  the library — and opening the studio from it opens that composition.

### Hidden devices, and the menu on a device

Asked 2026-12-31 (STU-27, STU-28). Which groups are turned on is which
groups are composed for; **hiding** is something else, a way of looking at
the workspace — even inside one group.

- **A ghost, not a gap.** A hidden device stays drawn, faint and with a
  dashed body, still lit by the composition: it is still lit on the desk
  too. It cannot be picked or moved, and **Whole desk** frames only what is
  not hidden.
- **The Devices tab**, beside Layers at the top of the column
  (`syn-tab-bar`): the groups turned on, their devices, an eye on each line
  and on each group.
- **The menu on a device**, as a CAD program offers on an object: a right
  click, or the Menu key or Shift+F10 on the device that has focus (the
  CDK's context menu). Hide or show, show only this one, show all,
  turn 15°, restore its initial position — and **Select** and **Remove
  from selection**, each opening the device's own groups. Select always
  adds: a layer is built device by device, and a pick that replaced the
  rest would undo the last one (Select all and Select none start again).
  The groups: every element, then rows and the numpad on a keyboard, even and
  odd LEDs on a string, the sides on a mouse. What a device does not have is
  not offered.
- **The menu on the empty desk**: select all and select none — on the
  devices shown, as everything the desk does (Ctrl+A, Ctrl+Shift+A, as an
  image editor) — show all, the whole desk.
- **Kept by the window**, in `localStorage` (`desk-hidden.ts`), not in
  `desk.json`: the backend never reads it. Not an edit, so never undone.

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
- **Kept per device, the shape as a fallback** (STU-3, changed on
  2026-12-31): two Twinklys on the left and on the right of the room, or
  two WiZ bulbs, take different effects, so a pick on the desk is kept
  under the device it touched (`selection.devices`, by participant id). The
  engine looks a device up first, then its shape (`6x22`), then the
  layer's switch. Per shape was the rule until then (chosen on 2026-12-30)
  and stays what carries a selection to another device of that shape;
  compositions saved that way read unchanged.
- Without a pointer: a cursor moves over the LEDs with the arrow keys, Space
  toggles — to come. The cell grid of _Where it lands_ went with the panels
  on 2026-12-31.
- **Built on 2026-12-31**: Select (S) takes the LED under the pointer, or the
  whole device when it lands on the body, or clears on the empty desk;
  Rectangle (M), Ellipse (E) and Lasso (L) take the LEDs whose centre they
  cover — a mat's ring by its edges. A pick on the desk changes several
  devices at once and is one step to undo. What the layer covers is outlined,
  the rest dimmed, while a selection tool is in hand.
- **What a selection is, saved**: each device (by participant id), and each
  shape as the fallback, keeps a cover — all, none, or a mask of its cells,
  row by row — in the layer (`compositions.json`). That is all the engine
  needs, and it keeps the Rust side free of any catalogue.

### Elements: an id for everything that lights

Asked on 2026-12-31, to pick "LEDs 1 and 3 of the Twinkly, the keyboard's
numpad, the right side of the mouse and the Alienware's numpad" in one
layer, and to give each key a colour of its own.

- **An element** is anything that takes a colour of its own: a key, a LED of
  a string, a zone of a mouse or of an Alienware, a bulb. Its id is
  `<device>/<element>` — `<serial>/Numpad7`, `twinkly-…/led-3`,
  `<serial>/right-side-2`, `wiz-…/bulb`.
- **Named for what it is, not where it sits.** Each drawing in
  `desk-drawing.ts` names its LEDs: a keyboard's keys by their
  `KeyboardEvent.code`, a string's LEDs counted from one, a mouse's wheel,
  logo and sides, an Alienware's zones by their own names. The same name on
  another model is the same key, which is what an import will match on
  (STU-24).
- **Groups** pick by name, from each device's menu: `numpad` (on the keyboard and on the
  Alienware), `row-1`…`row-6`, `letters`, `digits`, `arrows`,
  `function-keys`, `wasd`; `even` and `odd` on a string; `left-side` and
  `right-side` on a mouse; `thumb` on a keypad.
- `desk-elements.ts` builds the catalogue from the desk: every element once
  (a headset's two cups light one cell), none for a zone the engine only
  averages. An element stands for one cell of its device, so the selection
  keeps cells and the names are worked out from the drawing.
- **What builds on it**, in an order to choose: picking by group from the
  interface, the layers panel (STU-19), a Paint colour source — a colour
  per element (STU-21), copying a style onto another selection (STU-23), export and import
  (STU-24), named selections (STU-25).
- **A layer, seen from inside**: a selection of elements, then its effect
  over it — a colour (plain, palette, rainbow, or painted element by
  element), a motion over the whole selection or part of it, an optional
  reaction. A palette is spread along the selection, so the same palette
  shades two LEDs of a Twinkly and a row of keys alike.

### Carrying an effect to other devices

Asked on 2027-01-01 (STU-35 to STU-38, #185): an effect made on one
keyboard should land on another — a compact one, a friend's — and two
effects made apart, one for the keyboard and one for the mouse, should
make one. Importing a file and merging two effects of the library are the
same step: the effects come from elsewhere, and each device they name is
given one of the user's own.

**A selection keeps how it was made, not only what it took** (STU-35).
Cells say "row 3, columns 1 to 14" of _this_ keyboard; on a compact one
they mean nothing. So each layer keeps, device by device, the **gestures**
that built its selection, in order, each with its mode — as an image
editor's history does:

```json
"selection": {
  "devices": { "<keyboard>": { "kind": "cells", "cells": [[3, 1], …] } },
  "gestures": {
    "<keyboard>": [
      { "mode": "replace", "group": "row-3" },
      { "mode": "add", "group": "wasd" },
      { "mode": "subtract", "elements": ["KeyT"] }
    ],
    "<string>": [{ "mode": "replace", "group": "even" }]
  }
}
```

- **A group** (`row-3`, `wasd`, `numpad`, `even`) is resolved on the device
  it lands on: `even` on a string of 100 is its 50 even LEDs, `row-3` on a
  compact keyboard is that keyboard's own row, shorter.
- **A click, a rectangle, an ellipse or a lasso** is kept as the elements it
  caught, by name (`KeyW`, `Numpad7`, `led-3`): the shape drawn means
  nothing elsewhere, the name of a key does.
- **A whole device** — a click on its body, "Every element" in its menu,
  Select all — is the group `all`. A replacing pick starts a device's list
  again, and leaves an empty one on each device it cleared.
- **What does not carry is said, not dropped**: a `numpad` gesture on a
  compact keyboard reads "numpad: not on this keyboard" in the dialog.
- **The engine does not change.** The gestures are the truth; the cells the
  engine reads are worked out from them, for the devices at hand, whenever
  that changes (opening, importing, merging, a device found). The catalogue
  stays in the studio. The cells stay in `devices` beside the gestures, so
  the engine reads what it always read; the Rust side keeps `gestures`
  only to give it back when the library is saved.
- A named selection (STU-25) is then a list of gestures with a name.

**The file says what it names**: beside the effects, the devices their
selections cite — kind, name, matrix size — so another machine knows that
`<serial>` was "a Razer Huntsman Elite, a keyboard". This is the first
format with a schema, so it is **version 1**; the files exported before it
are not read any more — nobody else used them — and, lacking the devices,
they fail validation: no migration, only a refusal saying so. The effects
already in the library, which have cells and no gestures, have their cells
turned into element names from the catalogue — when a device of theirs is
next picked, or when they are exported: they carry to another device,
without the groups.

**A JSON Schema describes the file** (STU-38), for anyone who reads or
writes one outside the application, and for an editor to complete it:

- **Generated, not written**: the valibot schemas in `libs/backend-api`
  (`effects-file.ts`) stay the one description of the format;
  `@valibot/to-json-schema` turns them into
  `libs/backend-api/src/lib/effects/moodlight-effects.v1.schema.json`
  (draft-07, one definition per part: `Composition`, `Layer`, `Selection`,
  `Gesture`…). `effects-file.spec.ts` generates it again and fails when the
  two differ; `WRITE_SCHEMA=1 pnpm exec nx test backend-api` rewrites it.
  The converter is a development dependency: it stays out of the
  application.
- **Both sides agree on one example**: `example.v1.json`, beside the
  schema, is read with the valibot schemas in TypeScript and by the Rust
  tests, which check that the library keeps its selections whole, gestures
  included — no JSON Schema validator in the crate. The built-in effects
  (`built-in.json`) are a file of the same format, with no devices.
- **The studio builds the file, Rust only writes it.** The devices are
  described from the desk, which only the interface draws; Rust checks the
  stamp (`format`, a version it reads) on the way out and on the way in,
  and the studio validates the whole of an imported file with valibot.
- **Files point to it**: an export starts with a `$schema` address on the
  website. Serving it there waits for a deployment, which is the
  maintainer's; until then the address does not answer, and nothing needs
  it to.
- The converter cannot express a check written in code; it says so, and the
  published schema is then a little looser than the import, which validates
  everything again with valibot.

**The dialog** (STU-36), opened by Import and by Merge:

```
Import "Evening.json"                                    3 effects
──────────────────────────────────────────────────────────────────
[x] Night desk
      Keyboard  Razer Huntsman Elite   →  [ BlackWidow V4      ▾]
      Mouse     Razer Basilisk         →  [ DeathAdder         ▾]
      String    Twinkly 250            →  [ Not applied        ▾]  ⚠ no string here
[ ] Dawn                                          (left out)
[x] Forest
      Keyboard  Razer Huntsman Elite   →  [ BlackWidow V4      ▾]
                                          ⚠ numpad: not on this keyboard
──────────────────────────────────────────────────────────────────
                                   [ Cancel ]  [ Import 2 effects ]
```

- Each effect can be left out.
- Each device it names is given **one or several** of the user's devices of
  the same kind, or none ("Not applied").
- Chosen in advance: the same device when the file comes from this
  machine, else the same model, else the same kind and size, else none.
- Under each device, what will not carry.

As built (2027-01-01), `domains/studio-page/import-dialog`: the devices
are listed once, under the effects, rather than under each effect — a
device named by several effects is given its places once — and each of the
user's devices of its kind is a checkbox, which is what lets one be given
to several. What does not carry is one list at the foot, worked out again
as the choice changes, and said in the status after the import. The logic
is `core/models/effects-import.ts`: `citedIn`, `preselect`, `transpose`.
A device that has cells and no gestures — not on the desk when it was
exported — carries only to a device of the same size.

**Merging** (STU-37) is the same dialog from the library: the effect open
and one or more others, their devices given in advance as they are, so a
mouse's effect can still be moved to another mouse. The layers of the
effects added go **over** those of the one open; where two cover the same
device they mix by their blend, as any two layers do. The result is a
**new** effect ("Keyboard + Mouse"), the originals left as they were.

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
