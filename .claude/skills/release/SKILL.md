---
name: release
description: Release a new version of Moodlight end to end — from a finished milestone to the version bump, the tag, the draft release and its notes, the gated website and AUR deployments, and the bookkeeping after (requirements, issues, milestone). Use when asked to release, publish a version, tag, ship a milestone, or "pass to v<x.y.z>".
---

# Release a version

The mechanics — what `release:version` writes, what `release.yml` and
`aur.yml` do — are in `installers/AGENTS.md`, "Releasing". This is the order
of the whole thing, and the traps met doing it for real.

🛑 Every step that commits, merges, tags, publishes or approves waits for
the maintainer's go — each one asked for separately (`AGENTS.md` §12).
Publishing and the two approvals are theirs alone.

## 1. Before

- The milestone has no open issue — what is left moves to the next one, or
  is closed with a comment (decisions and direction, nothing more).
- `main` is green, and the website shows what the release will point to.
- The version is the milestone's: v0.1.3 is "v0.1.3 — Public face".

## 2. The version

On a branch `release-<x.y.z>` from an up-to-date `main`:

```sh
cargo fetch --locked                 # first: release:version works offline
pnpm release:version <x.y.z>         # tauri.conf.json, Cargo.toml, Cargo.lock
git commit -am "chore(release): <x.y.z>"
```

⚠️ Without the `cargo fetch`, `cargo metadata --offline` fails on a crate
missing from the local cache, and the script puts every file back.

Open the PR, label it `release` (keeps it out of the notes), put it on the
milestone, squash-merge it once approved.

## 3. The tag

```sh
git tag -a v<x.y.z> -m "v<x.y.z> — <milestone name>" <the merge commit>
git push <https remote> v<x.y.z>
```

`release.yml` builds deb, rpm and AppImage on Ubuntu 22.04 (about ten
minutes) and creates a **draft** release with `SHA256SUMS` and an
attestation per installer. The tag must equal `tauri.conf.json`'s version,
or the job stops.

## 4. The notes

The generated notes list the merged PRs, grouped by label
(`.github/release.yml`): unlabelled PRs all land in "Other", Dependabot's
included. Write a **human summary at the top** — three to five lines of what
changes for a user, in English — and have the maintainer read it.

The website's What's new page (`apps/website/releases.data.mts`) shows that
summary and nothing else, so its shape matters:

```md
## Moodlight 0.2.0 — Razer capabilities

Three to five sentences, or a short list: what changes for someone using it.

<!-- Release notes generated using configuration in .github/release.yml at v0.2.0 -->
```

- Everything above GitHub's generated part (the `<!-- Release notes
generated` comment, `## What's Changed` or `**Full Changelog**`) is the
  summary.
- The first `## ` heading is dropped: the page already names the version.
- Write what the reader can now do or use: a new device, a new setting, a
  way to support the project. Leave out what they cannot act on — internal
  names, a hidden feature, the website itself (they are reading it), build
  tooling.
- Plain Markdown: raw HTML is dropped. A release with no summary shows "No
  summary was written for this version".

The page is rebuilt when the release is published, since `website.yml` runs
on `release: published`.

🛑 **Editing a draft through the API publishes it** unless `draft` is sent
again: `gh api -X PATCH repos/<repo>/releases/<id> -F body=@notes.md -F draft=true`.
Without `draft=true`, v0.1.3 went public the moment its notes were saved.
Check `draft` in the answer every time.

## 5. Publishing — the maintainer's

Publishing the draft starts two workflows, each waiting for the maintainer's
approval in its environment (they get an e-mail):

- `aur.yml` (environment `aur`) pushes `moodlight-bin`;
- `website.yml` (environment `website`) rebuilds the site, so the download
  page follows the release.

After each run, read the log: a secret shows as `***`. **An empty value
shows as nothing** — `CLOUDFLARE_API_TOKEN:` followed by blank means the
secret is empty, not missing.

⚠️ `gh secret set NAME` with no terminal (through `!` in Claude Code, or a
pipe from nothing) stores an **empty** secret and says nothing. Set secrets
from the maintainer's own terminal, or in the web UI, or with
`gh secret set NAME < file`.

## 6. Check

- The release page: three installers, `SHA256SUMS`, `draft=false`.
- The AUR: `.SRCINFO` at
  `https://aur.archlinux.org/cgit/aur.git/plain/.SRCINFO?h=moodlight-bin`
  says the new `pkgver`. The RPC (`/rpc/v5/info`) lags behind it for a while.
- The maintainer installs it: `paru -S moodlight-bin`, then launches it.
- The website: the pages answer, the download page links the release.

## 7. After

On a branch, as a `docs(requirements)` PR:

- DIST-4 (AUR) and DIST-5 (release pipeline) record the version, the date
  and what was actually checked — "pushed" is not "installed".

Then close the milestone. The next one is the lowest version: milestones
carry due dates one week apart only so GitHub lists them in version order.

## Traps that have already happened

| Trap                                                 | Rule                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The private e-mail as author: GH007 refuses the push | `git config user.email` is the noreply address, per repository (academy-content included)    |
| `git pull <url>` leaves `origin/main` behind         | fetch into `refs/remotes/origin/main`, or the editor shows commits "not pushed" that are not |
| A draft edited through the API is published          | send `draft=true` with every edit of a draft                                                 |
| An empty secret looks like a missing one             | read the run's log: `***` is set, blank is empty                                             |
| `release:version` fails offline                      | `cargo fetch --locked` first                                                                 |
| The notes put every PR in "Other"                    | label PRs `enhancement` / `bug` / `documentation` when opening them                          |
