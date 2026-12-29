# Contributing to Moodlight

Thank you for helping. Reports from real hardware are especially welcome: most
testing so far runs against OpenRazer's simulated devices.

## Reporting

- **A bug or a device that misbehaves**: open an issue with the bug template.
  It asks for your distribution, desktop, OpenRazer version and device model,
  which is usually what decides the answer.
- **An idea**: open an issue with the feature template.
- **A vulnerability**: never in a public issue. See [`SECURITY.md`](SECURITY.md).

## Changing the code

[`AGENTS.md`](AGENTS.md) is the manual, for people and coding agents alike:
the architecture, the conventions and the commands. The rules that matter
most:

- **Pull requests only.** `main` is protected; every change arrives through a
  pull request and is squash-merged.
- **Conventional titles**: `feat(moodlight): …`, `fix(openrazer): …`,
  `docs: …`. The title becomes the commit on `main`.
- **Mock first.** The interface must keep working in a plain browser on the
  mock backend (`pnpm exec nx serve moodlight`); extending the mock is part of
  a feature, not a follow-up.
- **Validate what crosses the boundary.** Anything from the Rust backend, a
  file or the network is parsed with valibot before use.
- **The register moves with the code.** A change a user can see updates
  [`docs/requirements.md`](docs/requirements.md) in the same pull request.
- **Run the checks** before asking for review: `pnpm format`,
  `pnpm exec nx affected -t lint test build`, and
  `cargo test --workspace --locked` when Rust changed. The `validate` skill in
  `.claude/skills/` lists what to run for what you touched. The `lefthook`
  hooks run most of it for you.

## Licence

By contributing you agree that your work is released under the
[MIT licence](LICENSE).
