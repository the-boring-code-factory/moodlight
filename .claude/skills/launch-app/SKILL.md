---
name: launch-app
description: Launch the Moodlight desktop application to look at a change — in the browser on the mock backend, as the real Tauri binary against OpenRazer's fake devices, or against real hardware. Use when asked to run, start, open, try or screenshot the app, or to see a fix in the real binary rather than in tests.
---

# Launch the application

Three modes (root `AGENTS.md` §1). Pick the one that shows what changed.

| I want to see…                                | Mode                | Command                                              | Where                 |
| --------------------------------------------- | ------------------- | ---------------------------------------------------- | --------------------- |
| the interface, any machine, no device         | browser + mock      | `pnpm exec nx serve moodlight`                       | http://localhost:4200 |
| the real Rust backend, without a Razer device | Tauri + fake daemon | start the fake daemon, then `nx run moodlight:tauri` | a desktop window      |
| the real devices                              | Tauri + hardware    | `pnpm exec nx run moodlight:tauri`                   | a desktop window      |

## Browser + mock

```sh
pnpm exec nx serve moodlight
```

Every backend answer comes from the mock in `apps/moodlight/src/app/app.config.ts`
— invented devices, `app_version` = `0.0.0-browser`. Nothing it shows proves the
Rust side.

## Tauri (the real binary)

```sh
# optional: OpenRazer against fake devices — no hardware, no root
apps/moodlight/src-tauri/scripts/openrazer-fake.sh start

pnpm exec nx run moodlight:tauri        # tauri dev: Angular dev server + debug binary

apps/moodlight/src-tauri/scripts/openrazer-fake.sh stop   # afterwards
```

- ⚠️ **On a machine whose own OpenRazer daemon is running** (it holds
  `org.razer` on the session bus), the fake one gets a private bus instead —
  `start` says so — and the app only sees it when started on that bus:
  `eval "$(apps/moodlight/src-tauri/scripts/openrazer-fake.sh env)"` first, in
  the same shell. The tray icon does not show in that mode. Without the
  `eval`, the app drives the **real** devices.
- The first Rust build takes several minutes; later ones are incremental. The
  target dir is `dist/apps/.target` (set in `project.json`), not `src-tauri/target`.
- It is a **dev** build: hot-reloaded frontend, debug binary. For what a user
  installs, use the `package-desktop` skill instead.
- A fake device says yes to everything: it proves the calls, never latency,
  firmware or what a frame looks like.

## Running it as an agent

- Start long-running servers with `run_in_background`, wait for the ready line
  (`Local:` for Angular; for Tauri, cargo's `Running` line for the `moodlight` binary), and stop them by
  their task id when done — never kill processes you did not start.
- The Tauri window opens on the user's desktop. To look at it yourself, prefer
  the browser mode and a screenshot; ask the user to look at the window.

## Stop

| What                                                                               | Port | How                                                                                                 |
| ---------------------------------------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------- |
| Angular dev server (browser + mock, also the frontend of `nx run moodlight:tauri`) | 4200 | `Ctrl+C` / task id                                                                                  |
| Tauri window                                                                       | —    | `Ctrl+C` in its terminal, the tray's Quit, or stop the task — closing the window only hides it      |
| Fake OpenRazer daemon                                                              | —    | `apps/moodlight/src-tauri/scripts/openrazer-fake.sh stop` — it outlives the app, stop it explicitly |

- Started by you in a terminal: `Ctrl+C` there.
- Started by an agent: the agent stops it by its task id (`TaskStop`).
- A port still taken after that is a server left over from an earlier session
  or a closed terminal. Find it with `ss -ltnp | grep :<port>`, and **ask the
  user before killing a process you did not start** — it may be theirs.

⚠️ **`Ctrl+C` works only because `beforeDevCommand` (`tauri.conf.json`) runs
the dev server with `NX_NATIVE_COMMAND_RUNNER=false NX_TUI=false`.** Without
them, the `nx run moodlight:serve` that `tauri dev` starts runs Angular in
Nx's native pseudo-terminal, which opens `/dev/tty` itself and puts the
terminal in raw mode to forward keystrokes. `Ctrl+C` then stops being a
signal: it reaches nobody, and the dev server, `tauri dev` and the app all
have to be killed by hand. Measured in a pseudo-terminal on 2026-12-29 (Nx
24.2): raw mode for the whole run, seven processes surviving `Ctrl+C`; with
the two variables, the terminal stays cooked and everything stops. `tauri dev`
alone, and the dev server alone, were never affected.
