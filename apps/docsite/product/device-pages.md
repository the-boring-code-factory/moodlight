# Razer device pages: inventory

What every control of the Razer device pages shows, where its value lives,
what could back it, and what to do with it. The input of the other v0.2.0
issues (#18 to #21) and of the wiring milestones v0.2.1 to v0.2.4. Issue #17.

**Decided (2026-12-30): every function of every Razer device is kept.** None
is deleted because a group owns the colour; what changes is when each one
applies — in a group, the ambience drives the colour; outside one, the device
is driven from its page (a mouse kept out of every group still wants its
effects). How each function is used is settled per kind, in its own issue:
mice #173, keyboards #174, mouse mats #175, headsets #176, accessories #177,
other devices #178, the camera #169. The verdicts below are the input of
those issues, not their outcome.

## How this was established (2026-12-30)

- **The frontend** — each page descriptor (`domains/devices/*-page`), each
  section and each panel in `core/components/`, read for where its value
  lives: a component `model()`, the store, or the device.
- **The backend** — `CATALOGUE` in `libs/openrazer/src/request.rs`, the
  requests the Rust side can send today.
- **The devices** — D-Bus **introspection** of three real devices on the
  maintainer's desk: a Basilisk Ultimate (mouse, wired), a Huntsman Elite
  (keyboard) and a Goliathus Extended (mouse mat). Introspection only lists
  methods; nothing was called on the devices.

- **The kinds the desk does not have** — the fake daemon's headset (Kraken
  Ultimate), accessory (Base Station Chroma) and `unknown` (Tartarus V2),
  introspected the same way. The fake set has no mouse with DPI stages, so
  #21 still needs one added.

**What every row has in common: no Razer page sends anything to a device.**
The frontend calls no Razer capability at all; every value below ends in a
component or in the store.

## The classes

| Class                  | Meaning                                                                  |
| ---------------------- | ------------------------------------------------------------------------ |
| **wired**              | the control reaches the device and reads back from it                    |
| **backable**           | not wired, but the device publishes the method that would back it        |
| **backable (no Rust)** | the same, and `CATALOGUE` has no request for it yet: Rust work first     |
| **leftover**           | from the initial mock-up; no method on any of the three devices backs it |

`§1` is the verdict already written in
[the execution plan, §1](./plan-execution.md). ⚑ marks
a proposal that differs from it.

## Mouse — `mouse-page` (Basilisk Ultimate)

| Section     | Control                                                  | Value lives in            | Rust request                     | The device publishes                                                         | Class              | §1                | Proposal                                                                                                 |
| ----------- | -------------------------------------------------------- | ------------------------- | -------------------------------- | ---------------------------------------------------------------------------- | ------------------ | ----------------- | -------------------------------------------------------------------------------------------------------- |
| header      | battery level and charging                               | hard-coded 62 %, the page | `GetBatteryLevel`, `IsCharging`  | `razer.device.power.getBattery`, `isCharging`                                | backable           | keep and wire     | **Keep and wire first**: a pure read, nothing invented. Hidden on a wired mouse with no battery.         |
| customize   | controls list, Default/Hypershift layer, assignment      | component `model()`       | —                                | nothing (no `razer.device.macro` on the mouse)                               | leftover           | remove, keep code | **Kept.** Nothing backs a remap on this mouse; what the list becomes is decided in #173.                 |
| performance | sensitivity: one DPI value                               | component `model()`       | `GetDpi`, `SetDpi`, `GetMaxDpi`  | `razer.device.dpi.getDPI`, `setDPI`, `maxDPI`                                | backable           | keep and wire     | **Keep and wire**, bounded by `maxDPI`.                                                                  |
| performance | sensitivity: five DPI stages                             | component `model()`       | —                                | nothing (no `getDPIStages` on the Basilisk)                                  | leftover here      | keep and wire     | **Show only where published** (#21). Not on this mouse.                                                  |
| performance | polling rate 125 / 500 / 1000 Hz                         | component `model()`       | —                                | `razer.device.misc.getPollRate`, `setPollRate`                               | backable (no Rust) | keep and wire     | **Keep and wire**; add the two requests. No `getSupportedPollRates` here, so the three fixed rates stay. |
| lighting    | brightness, "apply to all"                               | store (`patchState`)      | `GetBrightness`, `SetBrightness` | ⚠️ no global brightness: four zones, `set{Left,Right,Logo,Scroll}Brightness` | backable (no Rust) | delete (section)  | ⚑ **Keep as the "Trim"** of [§7](./plan-execution.md), set on every zone. Decided in #19.                |
| lighting    | effects: static, spectrum, wave, breathe, "apply to all" | store (`patchState`)      | `SetChroma*`                     | per zone: `setLeftStatic`, `setLogoSpectrum`, …                              | backable           | delete            | **Kept**, for a mouse outside any group; in a group the ambience owns the colour. Decided in #173.       |
| lighting    | "switch off lighting"                                    | nothing: unbound checkbox | —                                | —                                                                            | leftover           | delete            | **Kept**: bind it, or fold it into the effects. Decided in #173.                                         |
| power       | wireless power saving: sleep after N minutes             | component `model()`       | —                                | `razer.device.power.getIdleTime`, `setIdleTime`                              | backable (no Rust) | remove, keep      | ⚑ **Keep and wire** (v0.2.3 Power): the mouse publishes it.                                              |
| power       | low power mode: threshold %                              | component `model()`       | —                                | `razer.device.power.getLowBatteryThreshold`, `setLowBatteryThreshold`        | backable (no Rust) | remove, keep      | ⚑ **Keep and wire** (v0.2.3 Power): the mouse publishes it.                                              |

## Keyboard — `keyboard-page` (Huntsman Elite)

| Section   | Control                                                                   | Value lives in       | Rust request                     | The device publishes                                                | Class              | §1                | Proposal                                                                                                |
| --------- | ------------------------------------------------------------------------- | -------------------- | -------------------------------- | ------------------------------------------------------------------- | ------------------ | ----------------- | ------------------------------------------------------------------------------------------------------- |
| customize | key grid, Default/Hypershift layer, assignment ("A sends B")              | component `model()`  | —                                | `razer.device.macro.addMacro`, `deleteMacro`, `getMacros`           | leftover as built  | remove, keep code | **Kept.** The device stores macro _sequences_, not a remap: what the editor becomes is decided in #174. |
| customize | gaming mode: on/off                                                       | component `model()`  | —                                | `razer.device.led.gamemode.getGameMode`, `setGameMode`              | backable (no Rust) | remove, keep      | ⚑ **Keep the switch alone and wire it** (v0.2.4 Keyboard).                                              |
| customize | gaming mode: disable Windows key, Menu key, Alt+Tab, Alt+F4; in game only | component `model()`  | —                                | nothing                                                             | leftover           | remove, keep      | **Kept as a question**: the daemon has one on/off and nothing per key. Decided in #174.                 |
| customize | snap tap                                                                  | component `model()`  | —                                | nothing                                                             | leftover           | remove            | **Kept as a question**: nothing on the device backs it. Decided in #174.                                |
| lighting  | brightness, "apply to all"                                                | store (`patchState`) | `GetBrightness`, `SetBrightness` | `razer.device.lighting.brightness.getBrightness`, `setBrightness`   | backable           | delete (section)  | ⚑ **Keep as the "Trim"** (§7). The proposed first vertical slice.                                       |
| lighting  | effects                                                                   | store (`patchState`) | `SetChroma*`                     | `razer.device.lighting.chroma.*` (static, wave, starlight, ripple…) | backable           | delete            | **Kept**, for a keyboard outside any group, as for the mouse. Decided in #174.                          |
| lighting  | "switch off lighting"                                                     | nothing              | —                                | —                                                                   | leftover           | delete            | **Kept.** Decided in #174.                                                                              |

## Mouse mat — `mousemat-page` (Goliathus Extended)

| Section  | Control                    | Value lives in       | Rust request                     | The device publishes                 | Class    | §1               | Proposal                                                |
| -------- | -------------------------- | -------------------- | -------------------------------- | ------------------------------------ | -------- | ---------------- | ------------------------------------------------------- |
| lighting | brightness, "apply to all" | store (`patchState`) | `GetBrightness`, `SetBrightness` | `razer.device.lighting.brightness.*` | backable | delete (section) | ⚑ **Keep as the "Trim"** (§7).                          |
| lighting | effects                    | store (`patchState`) | `SetChroma*`                     | `razer.device.lighting.chroma.*`     | backable | delete           | **Kept**, for a mat outside any group. Decided in #175. |
| lighting | "switch off lighting"      | nothing              | —                                | —                                    | leftover | delete           | **Kept.** Decided in #175.                              |

## Camera — `camera-page` (`streaming`)

| Section   | Control                                                         | Value lives in                          | Rust request | The device publishes                           | Class    | §1     | Proposal                                                                                                     |
| --------- | --------------------------------------------------------------- | --------------------------------------- | ------------ | ---------------------------------------------- | -------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| customize | camera: which one, live preview, autofocus                      | the browser (`getUserMedia`), `model()` | —            | no daemon device: OpenRazer has no camera type | leftover | —      | **Keep the page**, backed by V4L2 rather than OpenRazer (#169). Until then only the browser mock reaches it. |
| customize | image: presets, brightness, contrast, saturation, white balance | component `model()`                     | —            | nothing                                        | leftover | delete | **Keep** as the Kiyo's V4L2 controls (#169).                                                                 |

The light string and bulb page (`strip-page`) is wired and out of scope.

## The pages themselves

**Proposal: give up the tabs per kind for the single per-device surface of
[§7](./plan-execution.md).** What the
table shows is that the kind says little: the Basilisk has no global
brightness where the Huntsman has one, and only some mice have DPI stages. A
surface built from `capabilities(participant)` shows exactly what a device
publishes, in §7's order — battery, trim, DPI, polling rate, DPI stages — then
power and game mode.

The kinds with no page today then need nothing of their own; they get what
they publish:

| Kind             | Fake device         | Publishes, beyond identity and colour | Their surface                |
| ---------------- | ------------------- | ------------------------------------- | ---------------------------- |
| headset (#176)   | Kraken Ultimate     | nothing                               | "Nothing to set on this one" |
| accessory (#177) | Base Station Chroma | `getBrightness`, `setBrightness`      | the trim                     |
| unknown (#178)   | Tartarus V2         | brightness, `setGameMode`, macro mode | the trim and the game mode   |

## What this changes in the plan

- **Rust before wiring.** Five rows need requests `CATALOGUE` does not have:
  polling rate, idle time, low-battery threshold, game mode, and the
  per-zone brightness of mice like the Basilisk. `GetBrightness` /
  `SetBrightness` alone would report the Basilisk as having no brightness.
- **Nothing is deleted**, against §1. §1 removed the power panels and gaming
  mode as unconfirmed, and the devices publish all three. It deleted the
  lighting sections whole; they are kept for a device outside any group, and
  their brightness is §7's trim inside one.
- **The camera stays**, against §1. The Kiyo on the desk is a UVC webcam, out of
  OpenRazer's reach, and its controls come through V4L2 (#169). It lights
  nothing, so it cannot join a group: where such devices sit on the dashboard
  is settled there.

## Feeds

- #18 — `capabilities` in `BackendCommands`: the surface needs it first.
- #19 — the lighting sections: kept; how they live beside a group follows from
  the per-kind issues.
- #20 — the single surface, from capabilities.
- #21 — DPI stages, only where published.
- #173 to #178 — one evaluation per kind, starting from these tables.
- v0.2.1 Mouse sensitivity, v0.2.2 Light and effects, v0.2.3 Power, v0.2.4
  Keyboard — the wiring, once each kind is evaluated.
