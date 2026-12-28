---
name: launch-academy
description: Launch the Moodlight Academy course site (apps/academy) locally, on the private course content or on the public demo content, and render a lesson's video clips with the studio. Use when asked to run, preview or check the academy, a lesson, the catalogue, or a lesson's beats/clips.
---

# Launch the academy

```sh
pnpm exec nx serve academy     # http://localhost:4500
```

`serve` depends on the `content` target, which links `apps/academy/.content` to
whichever content it finds (`apps/academy/content.mjs`), and prints which:

| Prints                             | Content used                                                          |
| ---------------------------------- | --------------------------------------------------------------------- |
| `academy content: academy-content` | the private course, cloned at the worktree root as `academy-content/` |
| `academy content: demo`            | `apps/academy/demo-content/` — public, one tiny demo course           |

To force one: `ACADEMY_CONTENT=/path/to/content pnpm exec nx serve academy`.
To get the private content: see `docs/academy/content.md` (private repo
`the-boring-code-factory/academy-content`). **Never copy its lessons into this
repository** — it is public.

## Studio (lesson clips)

```sh
node apps/academy-studio/render.mjs <lesson> <lang>          # e.g. demo en
node apps/academy-studio/render.mjs demo en --hold=2         # shorter holds, for a quick look
```

Beats are read from `<content>/studio/<lesson>/<lang>/beats.html`. A render
overwrites that lesson's clips: do not run a `--hold` check on a real lesson
whose clips are already final.

## Running it as an agent

Start `serve` with `run_in_background`, wait for `Local:`, screenshot with the
browser tooling, and stop it by its task id when done.

## Stop

| What          | Port | How                                                                               |
| ------------- | ---- | --------------------------------------------------------------------------------- |
| Academy (dev) | 4500 | `Ctrl+C` / task id                                                                |
| Studio render | —    | ends by itself; `Ctrl+C` interrupts it, leaving that lesson's clips half-rendered |

- Started by you in a terminal: `Ctrl+C` there.
- Started by an agent: the agent stops it by its task id (`TaskStop`).
- A port still taken after that is a server left over from an earlier session
  or a closed terminal. Find it with `ss -ltnp | grep :<port>`, and **ask the
  user before killing a process you did not start** — it may be theirs.
