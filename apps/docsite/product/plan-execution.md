# Execution plan

The outcome of a three-role debate — architecture, UX, devil's advocate — held
read-only on the state of the repository at commit `ccd6430`. Every fact carries
its reference, checked in the code or in the OpenRazer daemon's source, never
in our own documents. Where we do not know, it says so.

The two open questions of the synthesis were settled by the maintainer:

- **Devices available**: Razer mouse, **Razer keyboard**, Razer headset / mat
  / accessory, **Twinkly light string**. All four.
- **The four Razer lighting sections**: **deleted**. The light string is
  excluded from this decision — it is the only per-device control in the
  product that actually reaches hardware.

So the demolition goes **first**.

---

## Step 0 — one hour, zero lines of code

Eight actions on the current build. They come before the rest because their
results can reorder what follows, and because they clear half of the
definition of "done" that nothing else can clear.

**Protocol, without which the hour is wasted.** Stop the fake daemon and start
the real one: the backend cannot tell them apart (CLAUDE.md §1), and if they
share the bus the measurement hits whichever answers first. Then list the real
serials before any edit — `frame_budget.rs:23-25` targets serials hard-coded
for the _fake_ daemon, and nothing says the keyboard is a 9×22 Huntsman Elite.

| #   | Action                                                                                                                    | What a failure proves                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 1   | **Frame budget on the real keyboard** — `cargo test --test frame_budget -- --ignored --nocapture`, three serial constants | The most important measurement in the plan (see below)                                                    |
| 2   | **Twinkly + keyboard in the same ambience**                                                                               | The one thing this product does that nobody else does, and that no test can reach                         |
| 3   | **Hot-replug the keyboard** while a group runs a **still** ambience                                                       | Confirms or refutes step 5 before we build it                                                             |
| 4   | **`0014`** — drag the mouse into a **stopped** group                                                                      | The only defect the maintainer reported personally                                                        |
| 5   | **Keyboard + headset**, rainbow + pulse                                                                                   | The only real test of an argument settled in theory                                                       |
| 6   | **Remove a device from the running group** (`Move` button), still ambience                                                | The size of **a single** rebuild — imperceptible: `split_off()` is a nicety; obvious: it is a requirement |
| 7   | **Hardware trim at 50 %** while a group runs at 100 %                                                                     | Does the firmware cap, or ignore the call in custom mode? Cannot be deduced from here                     |
| 8   | **On-screen preview against the real keyboard**, side by side                                                             | Row orientation, column direction, mapping order                                                          |

### Why action 1 outweighs all the others

The header of `frame_budget.rs` says its 700 µs are _"the floor no real device
can go below, never what a device will actually do"_. A fake device writes to a
file; a real one goes on to a USB HID report that the firmware must accept.

The whole engine design follows from it: 9 rows × 700 µs = 6.3 ms in a 33 ms
budget, hence "we can paint every frame". **If a real Huntsman takes 3 ms per
row, that is 27 ms out of 33** — the engine is at its limit with a single
device, and `draw_every`, the cadence, the floor on `every` and the refusal of
hardware effects all get a different answer.

The three constants cover 9×22, 4×6 and 1×14: on real hardware this is
therefore not a point but **the cost/rows curve**, exactly the assumption the
row diff rests on.

### Why action 8 cannot be replaced by a test

`frame.rs:190` encodes a row as `[index, start column, end column, pixels…]`.
**Nothing checks that row 0 is the physical top row, that column 0 is on the
left, or that the driver's row order is the compositor's** — these are firmware
conventions. The golden fixture of step 3 compares Rust and TypeScript, **both
on the same side of the mapping**; neither does a property, since "a wave
travels" is true in both directions. Two implementations can agree perfectly
and paint the keyboard upside down.

⚠️ **Precondition on immediate item no. 3**: moving the preview closer to the
controls increases the trust placed in it. If the preview lies, moving it closer
makes the lie more believable. Preview/keyboard agreement is checked **before or
during** the move, never after.

---

## 1 — The demolition

Decided by the maintainer. It writes nothing, costs no hardware check, and
stops the lie without a single line of new code.

> The [inventory of the Razer device pages](./device-pages.md) (#17) checks
> every row below against what real devices publish. Decided there: every
> function is kept, and how each is used is settled per kind (#173 to #178).

Two distinct acts: **remove from the surface** (reversible, changes what we
promise) and **delete the component** (asserts "never").

|                                  | act                         | justification                                                                                                                                                                                          |
| -------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| the four Razer lighting sections | **delete**                  | duplicate of the ambience panel; `check_free` makes it a broken invariant, not a matter of taste                                                                                                       |
| DPI staging                      | **keep and wire**           | `mamba.py` publishes `setDPIStages`/`getDPIStages`/`availableDPI` — 41 mice out of 113, **not the Basilisk**                                                                                           |
| power-off panel                  | **delete**                  | empty class, unbound checkbox, nothing to back it                                                                                                                                                      |
| camera image pipeline            | **delete**                  | zero endpoints for the camera patterns in the whole daemon                                                                                                                                             |
| snap-tap                         | **remove from the surface** | absent from all four fixtures                                                                                                                                                                          |
| key rebinding                    | **remove, keep the code**   | `addMacro(key, sequence_json)` is a table of macro sequences; no "A sends B" primitive. A macro editor can be built, the current panel promises something else. ⚠️ The `0019` spike was **never** done |
| gaming mode, Power settings      | **remove, keep**            | nobody confirmed "never"                                                                                                                                                                               |
| DPI, battery, polling rate       | **keep and wire**           |                                                                                                                                                                                                        |
| **`strip-page` (light string)**  | **excluded, aligned**       | the only real caller of `run_capability`                                                                                                                                                               |

⚠️ **The `strip-page` stays.** Deleting it would bring the callers of
`run_capability` down to zero — recreating the "finished code with no caller"
pattern in the very act that denounces it.

### Three states in the sentence, never in greyed-out controls

| state                                       | sentence                   |
| ------------------------------------------- | -------------------------- |
| the device cannot                           | _Not answered_             |
| the device can, **we** have not implemented | _Not implemented yet_      |
| the device can, we can, the group drives    | the engine line + the link |

Without all three, writing _"Not answered"_ in front of the Basilisk's 38
lighting methods would blame **our** gap on its hardware.

---

## 2 — Fixes that cost nothing to verify

1. **`day_fraction()` in local time** (`runner.rs:397`). Circadian brightness
   is in UTC — evening comes one to two hours too late, every day, in the only
   channel of the product that follows the clock. The only test that touches it
   checks that the value is in `[0,1)`: **it passes on a wrong answer.**
2. **Visible labels on `syn-slider`** + six call sites. Six sliders of the
   ambience panel carry correct names — "Rainbow speed", "Wave width"… — that
   **only a screen reader hears**: `syn-slider` renders `ariaLabel` only as
   `[attr.aria-label]`, where `syn-select` projects `<label>` **and**
   `<ng-content>`. To fix before adding the brightness and DPI sliders.
3. **The preview inside the open `<details>`** of the group card. The right
   layout already exists, on `/studio` — the page that cannot save anything.
   Measured: preview at y=158, wave width slider at y=585, and the gap grows as
   the source gets richer. The `<details>` stays closed by default.
4. **The "Rainbow" ternary** in `group-card.ts`: a wallpaper palette is
   announced as "Rainbow".
5. **`groupsResolver` on `/backgrounds`**: only `/dashboard` has resolvers; a
   refresh finds no group.
6. **The light string — one Rust condition and two labels.** A bug reproducible
   in four clicks.

   The dividing line is neither the panel nor the device: it is **the
   control**, and the criterion is _"does it write to something the engine
   rewrites?"_
   - `set_color` writes to a **persistent register** (`device.rs:163`:
     _"Stored, not necessarily shown"_). No conflict. **Stays active.**
   - The `set_mode(Color)` that follows (`capability.rs:162`) is guarded by
     `is_lit()`, and `is_lit()` counts `Rt` as lit — it **snatches** the light
     string from the engine, which reasserts it within 4 s. **One line: only
     switch if no engine is driving.**
   - `TwinklySetPower`: **disabled** in a group, naming the group.

   Labels: _"Saved on the light string. All devices drives its display for
   now: this colour is the one it will show once turned on outside Synapse."_
   and _"In All devices — the group decides whether it is on."_

7. **Read the trim instead of assuming it.** The engine never reads
   `matrix_brightness`. Trim at 0: the device is black, the engine paints, and
   the header claims `In All devices, showing one averaged colour at 30 Hz`.
   **It lies** — same family as the gauge at 62 %. `GetBrightness` is already
   in the `CATALOGUE`.
8. **Remove the hard-coded `62 %`.**

---

## 3 — `capabilities` on the wire: the condition for everything else

`commands::capabilities` is registered (`lib.rs:63`) and **has no TypeScript
caller** — it is not even declared in `BackendCommands`. `0006` shipped a
backend that nothing can reach: the fourth occurrence of the pattern after
`stop_all`, `preview()` and the power-off panel.

Its signature is `Vec<String>`. **This is the only moment in the project's life
when reshaping it is free.**

Target shape: `Discovered { capabilities, surface, domains }`, computed by
**one** function called both by `commands::capabilities` and by
`Runner::attach` — so the interface cannot diverge from the engine, it is the
same computation.

- **`surface`** = what the engine _will open_: `Painted{rows,cols}` /
  `Approximated` / `Streamed{leds}`. **Not the raw geometry.** A Basilisk is
  1×14; a 14-column preview would show a wave the engine will never render.
  _The preview would look better than reality, on the page whose only job is
  to tell the truth._
- **`domains`, per participant** = the bounds, and the **arity** derived from
  them.

### The domain rule

> A write control is rendered from its **domain**, never from its
> **method**; and no control renders a value it has not read.

Three cases, and they cover everything:

1. **Domain universal by construction** — a proportion, or a bounded, dense
   range where every value is valid. Renderable as soon as the method is
   discovered.
2. **Domain published by the device** — `availableDPI`, `getSupportedPollRates`,
   `getDPIStages`. The control is rendered **from the answer**, and **an empty
   list is the absence of the control, not an empty selector**.
3. **Neither** — no control. That is the case of the gauge at 62 %.

**Why the method is not enough**, and it is what took the longest to see.
`mamba.py:154-171`, in `setDPI` itself:

```python
if 'available_dpi' in self.METHODS:
    if dpi_y > 0:
        raise RuntimeError("Devices with available_dpi are expected to have only one DPI value set…")
    if dpi_x not in self.AVAILABLE_DPI:
        raise RuntimeError("Provided DPI … is not in available_dpi values: …")
```

Our `SetDpi { x, y }` sends both unconditionally. **Discovery by method answers
"supported" and the call fails anyway**, because the shape of the argument
depends on _another_ capability. So the arity is derived, it is not a field:
`availableDPI` non-empty → stepped selector, one axis, no X/Y option; absent →
a `100 … maxDPI` slider plus a "set X and Y separately" checkbox, the default
write being `(v, v)`.

_(Real on the wire, never triggered on known hardware: 2 mouse classes out of
113, none in our fixtures. The rule is justified by correctness and by the fact
that we do not know which mice will be plugged in — not by a defect
reproducible tonight.)_

**One unknown is already resolved**: `chroma_keyboard.py:23-49` bounds
brightness to **0..100** at both ends and converts to 0..255 itself. The value
goes into the `CATALOGUE`, not into a convention.

⚠️ **The mock's capability lists are produced by the Rust test against the
fake daemon**, never written by hand. `app.config.ts:64` documents the failure
mode: _"both halves were invented here and agreed with each other"_. An
invented list does not shift an identifier — it **chooses which controls are
shown**, in the mode where the whole surface will be built.

⚠️ **The only item in the plan whose cost is unknown.** The initial estimate
turned out low three times in a row.

---

## 4 — `0014` through discovery-driven surface selection

`Runner::attach` (`runner.rs:154-163`) chooses between painting and
approximating from `can_hold_a_picture()` — that is, `led_count() > 1` —
without ever checking that the device publishes `setKeyRow`/`setCustom`
(`painter.rs:103`, `:106`) or `setStatic` (`runner.rs:286`, **the hot path,
every frame**).

The engine survives only by luck: the Basilisk has no `setStatic` but happens
to be painted, the Kraken has no `setKeyRow` but happens to be approximated.

**And the luck has already run out on nameable models.**
`RazerDeathAdderChroma` and `RazerCobra` have zones, no matrix, and no global
`setStatic`. `HAS_MATRIX = False` by default (`device_base.py:38`) →
`Approximated` → call to a missing method → `GIVE_UP_AFTER = 30` → **the runner
drops the mouse within one second.** They cannot be lit by **any** path in the
product. _(Two models named; extent not established — the sweep does not
resolve inheritance.)_

`darken()` goes: it is a second, worse implementation of `Runner::rest()`. The
`0014` ticket is framed at the wrong layer — it targets a cold caller of a
broken decision.

⚠️ **Mandatory fallback, written before the code: a discovery that fails falls
back to the current behaviour, it does not reject the participant.** Otherwise
we fix a latent defect by creating an observable one.

**Unestimated item: `Surface::Zoned`** — N discovered zones composed like a
1×N matrix. The only path that lights these mice, and it puts no per-zone
control in the interface.

---

## 5 — `Painter::forget()` when a runner starts

Its comment calls for three cases — _"a hardware effect, another client, or
the daemon restoring its persistence at startup"_ — and **none is wired**:
`forget()` is only called from a frame failure (`runner.rs:239`).

Without it, an outside paint does not produce a flicker but a **frozen
state**: the `Painter` computes the rows that differ from what it believes is
shown, a still ambience yields zero, `dirty.is_empty()` → `Ok(0)`, and **not a
byte goes out**. The device keeps the intruding colour indefinitely while the
engine believes it is painting.

It is the only possible answer to the writers we will never control —
`polychromatic`, `openrazer-cli`, the daemon itself. One line.

---

## 6 — The background manager, within the specified scope

In this order, and the order matters:

**single decode → `spawn_blocking` + parallel → lazy per tile → cache →
several directories.**

`describe()` (`wallpapers.rs:105`) opens each image **twice** —
`palette::thumbnail` then `palette::extract` — while
`palette::extract_from(&DynamicImage, …)` is already public. And
`commands::wallpapers` is an `async fn` that decodes a whole folder
synchronously and sequentially, tying up a tokio worker.

**Measured on 24 JPEGs at 3840×2160, release build:**

|                       | total       | per image  |
| --------------------- | ----------- | ---------- |
| as is (2 decodes)     | 1.796 s     | 74.8 ms    |
| one decode            | 1.210 s     | 50.4 ms    |
| one decode, 8 threads | **0.201 s** | **8.4 ms** |

**8.9× without adding any state.** The first two steps come before the cache
because 74.8 ms versus 8.4 ms per image changes the answer to "from how many
images do we need a cache" by two orders of magnitude.

One figure for the decision: ~36 KB of base64 per thumbnail makes **~7 MB of
JSON in a single response** for 200 backgrounds. A cache makes that fast to
regenerate, not small — lazy per-tile fetching is what solves it, and it makes
the cache _more_ useful: it then serves exactly one call per tile.

**Wallpapers get their own file.** `persistence::load()` rejects the **whole
file** on `TooNew` (`persistence.rs:84`): putting the wallpaper directories in
`groups.json` would mean a future change in the wallpapers' shape loses the
**groups**.

Reminder: `ColourSource::Palette` already exists on the wire, and
`runner::preview(ambience, geometry, elapsed)` exists and is called by nothing.
"Apply a palette to a group" is a `set_group_ambience` — **no new command**.
What is missing is the provenance (`{kind:'wallpaper', path}` on the ambience),
and that is a second reason to keep the two files apart.

---

## 7 — The single per-device surface

A dialog, not tabs. The content comes from `capabilities(participant)`, not
from `device.kind` — which erases the vocabulary divergence along the way
(`DeviceKind` has `headset`, the TypeScript union does not: a Kraken cannot be
represented today). And **`0020` becomes moot** rather than fixed: there are no
more tabs whose state gets lost.

Order **by domain**, not by preference:

**battery** (proportion + boolean, pure read, zero invention) → **brightness**
(proportion, bounded 0..100) → **DPI** (`availableDPI`, bounded-range fallback)
→ **polling rate** (`getSupportedPollRates`) → **DPI staging** (`getDPIStages`
returns the table _and_ the active stage).

**The trim is not a duplicate of the ambience brightness.** `setBrightness`
writes to `matrix_brightness`, a sysfs attribute **separate from the matrix**:
a gain downstream of what the matrix holds. Two stages, like a track fader and
a master fader — and needed here, since a keyboard with 22 LEDs per row is
physically brighter than a mouse with 14 at the same ambience value. The
default is the **name**: the device's one is called **"Trim"**, with the
sentence that says it compounds. Otherwise the 25 % of a 50 % ambience on a
device at 50 % is a surprise instead of an expected result. `set_persistence`
confirms the asymmetry: the trim survives the group stopping, the ambience
brightness does not.

**Then the vertical slice** — two or three controls wired end to end and
checked by the maintainer, whose **goal is to measure what checking a control
really costs**, a figure nobody knows. Proposed choice: brightness on the
keyboard, since step 0 has already settled its bound.

---

## What the architecture becomes

- **Discovery is the single source** — one function, two callers, impossible
  to diverge.
- **`Surface` becomes a trait**, after step 4 and not before: extracting the
  abstraction around a broken decision freezes it. Three independent reads of
  `starts_with("twinkly-")` (`state.rs:255`, `:369`, `runner.rs:121`) shrink
  to one, through a registry of protocol sources.
- **The error vocabulary splits.** `openrazer::BackendError` serves as the
  error for the whole application: a _wallpaper_ failure becomes
  `BackendError::Protocol` (`commands.rs:175`), and `GroupError` — already
  structured — is stringified by `start_group`/`stop_group`/`remove_group`. Two
  error shapes on one command surface mean the frontend cannot write a single
  handler. To do with `0013`.

## What we do not recommend

- **The CLI as a third channel**, before the role of the second (MCP) is
  confirmed. `mcp/mod.rs` does not even expose `run_capability`: the "three
  channels" argument does not hold today for capability writes.
- **Hardware Chroma effects as an approximation strategy.** A firmware effect
  owns colour **and** motion: three-channel composition disappears, and the
  Kraken — which has **no** brightness interface (`dbus_backend.rs:299`) —
  would stay at full intensity all night while the keyboard follows the
  circadian curve. And the decisive argument is logical, not budgetary:
  `runner.rs:280` already guards the write behind
  `if *showing != Some(colour)`, so a still ambience sends nothing after the
  first frame — **the case where the optimisation applies is the case where it
  is wrong.** The real underlying defect is smaller: the cadence is chosen on
  measured cost, never on information, so a one-pixel surface redraws on every
  tick. A floor on `every` derived from the geometry is enough.
- **A refusal of concurrent writes enforced in Rust.** A "single writer"
  invariant cannot be complete, since the daemon has other clients by
  construction. Better to recover (step 5) than to half-forbid at the cost of
  a lock on the hot path. Note: `run_capability` never takes the conductor's
  lock, `start_group` does — so a refusal written as a pre-check would not
  even be atomic.

---

## Three facts in the corpus that are wrong

| The corpus claims             | The truth                                                                                                                                                               |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0023` blocks packaging       | Identifier `dev.ahryman.synapse`, the three bundles exist                                                                                                               |
| No device exposes DPI stages  | `setDPIStages`/`getDPIStages` exist — **41 mice out of 113**, but not the Basilisk                                                                                      |
| Five controls cannot be built | **Two** confirmed absent (snap-tap, camera), one badly specified (remapping does not exist; macro sequences do), **one present** (DPI staging), one out of scope (DPMS) |

The first came from a document written in the commit **after** the one that
fixed the problem (`ccd6430` after `5b7b589`): it did not go stale, **it was
born wrong**. The second from a probe that read **our crate** believing it was
reading the daemon.

`features.md` §5-B is wrong on three lines: `CapabilityRequest` has nineteen
variants and **none** for polling rate, idle time, low battery threshold or
gaming mode. Only four groups of controls are really frontend-only. **Every
sequence is built from `CATALOGUE`, never from that table.**

---

## The honest limit

**Nothing in this plan rests on real hardware.** The fake daemon proves the
shape of a call and the discovery; never the latency, the firmware, the
wireless link, or what a frame looks like. No Twinkly light string has ever
answered this project — and no test ever will, since the fake daemon does not
know its protocol.

This is no longer a limit of the project: **all four device types are on this
desk.** It is a limit of the plan, and step 0 clears it in an hour. Two of its
actions do not validate, they **measure** — the real scale of a frame on a
keyboard, and the size of a rebuild. Putting them at the end would turn them
into quality control; putting them first makes them inputs.

One last figure for scale. The Basilisk publishes **~58 methods, 38 of them
for lighting spread over four zones**. Our `CATALOGUE` has nineteen and covers
**none** of them — and it does not matter at all: the engine already lights
this mouse correctly, as 1×14, without touching a single one. **The gap is in
the per-device surface, not in the ambience.**

---

## The two rules that will outlive the tasks

> **The source of truth is the layer being discussed** — and "it works on the
> wire" is not "it breaks at the user's". For "does OpenRazer expose X", it is
> the daemon: not `libs/openrazer`, not `features.md`.

> **A refutation saves a check when it shows the case is empty, not when it
> shows it is unlikely.** Without that bound, "it is logically settled" becomes
> an excuse for wiring nothing.

Across this whole debate, every claim that turned out wrong was wrong for the
same reason: someone had read one layer in place of another. None came from a
flaw in reasoning.
