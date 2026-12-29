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
| Tauri window                                                                       | —    | close the window, or stop the `nx run moodlight:tauri` task                                         |
| Fake OpenRazer daemon                                                              | —    | `apps/moodlight/src-tauri/scripts/openrazer-fake.sh stop` — it outlives the app, stop it explicitly |

- Started by you in a terminal: `Ctrl+C` there.
- Started by an agent: the agent stops it by its task id (`TaskStop`).
- A port still taken after that is a server left over from an earlier session
  or a closed terminal. Find it with `ss -ltnp | grep :<port>`, and **ask the
  user before killing a process you did not start** — it may be theirs.
