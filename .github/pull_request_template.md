<!-- Title: a conventional commit, e.g. `feat(moodlight): …` — it becomes the commit on main. -->

Closes #

## What changes

## Checks

- [ ] `pnpm format:check`
- [ ] `pnpm exec nx affected -t lint test build`
- [ ] `cargo test --workspace --locked` (if Rust changed)
- [ ] `docs/requirements.md` updated (if a user can see the change)
