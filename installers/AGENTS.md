# installers/

One Nx project per Linux installer. Each owns what makes its format
different; what every format shares stays in
`apps/moodlight/src-tauri/tauri.conf.json` (name, binary, description, icons).

| Project              | Produces                         | Owns                                                  |
| -------------------- | -------------------------------- | ----------------------------------------------------- |
| `installer-deb`      | `moodlight_<v>_amd64.deb`        | `tauri.deb.json` — section, `Recommends`              |
| `installer-rpm`      | `moodlight-<v>-1.x86_64.rpm`     | `tauri.rpm.json` — `Recommends`                       |
| `installer-appimage` | `moodlight_<v>_amd64.AppImage`   | `tauri.appimage.json`                                 |
| `installer-aur`      | `dist/installers/aur/…/PKGBUILD` | the `-bin` template, the `-git` PKGBUILD, `render.sh` |
| `linux/`             | —                                | the `.desktop` template shared by deb, rpm and `-git` |

```sh
pnpm exec nx run installer-deb:package        # → dist/apps/.target/release/bundle/deb/
pnpm exec nx run installer-rpm:package        # → …/bundle/rpm/
pnpm exec nx run installer-appimage:package   # → …/bundle/appimage/
pnpm exec nx run installer-aur:package        # → dist/installers/aur/ (builds the deb first)
pnpm exec nx run installer-aur:verify         # makepkg the -bin package against the local deb
```

Each format target is `tauri build --bundles <format> --config <overlay>`:
Tauri merges the overlay over `tauri.conf.json`. The Rust build is shared
through `dist/apps/.target`, so the second format costs a bundling, not a
compilation. None of them is cached by Nx — it cannot see the Rust inputs.

## Traps

- **The binary is named by `mainBinaryName`.** Without it the bundler installs
  the Cargo crate's name, `/usr/bin/app`, which collides with anything.
- **AppImage needs `NO_STRIP=true` on Arch.** linuxdeploy ships an old `strip`
  that cannot read current libraries (`.relr.dyn`) and fails with nothing but
  "failed to run linuxdeploy". The target sets it.
- **An AppImage runs only where glibc is at least as new as where it was
  built.** One built on Arch does not start on Ubuntu 22.04 — release
  AppImages come from the workflow, which builds on `ubuntu-22.04`.
- **The AppImage does not get the distribution's security updates.** It
  carries its own WebKitGTK, its TLS stack and their libraries, frozen at the
  build. A WebKitGTK or OpenSSL fix reaches deb, rpm and AUR users with their
  next system update, and AppImage users only with our next release — so
  release regularly, even without a feature, and point users who can to the
  deb, rpm or AUR package.
- **The AppImage takes its menu entry from the `deb` settings.** The bundler
  builds it from the deb's tree, so `tauri.appimage.json` sets
  `bundle.linux.deb.desktopTemplate` too; without it the entry is generated
  from `productName` and reads `moodlight`, lowercase.
- **A `@2x` PNG is a high-density icon.** `128x128@2x.png` is filed under
  `hicolor/256x256@2/`, which no icon theme reads. `bundle.icon` lists
  `256x256.png` instead.
- **Paths in an overlay are relative to `src-tauri/`**, not to the overlay —
  hence `../../../installers/linux/…`.
- **The Alienware udev rule ships with deb, rpm and both AUR packages, not
  the AppImage.** `libs/alienware/udev/70-moodlight-alienware.rules` goes to
  `/usr/lib/udev/rules.d/` through `bundle.linux.<format>.files` (and an
  `install` line in `-git`; `-bin` unpacks the deb). An AppImage cannot write
  outside itself: its users install the rule by hand. Either way it applies to
  a controller from the next boot, or after
  `udevadm trigger --action=change --subsystem-match=hidraw`.
- **The `-bin` checksum is the release's `.deb`**, not your local one: the
  builds are not reproducible. `aur.yml` downloads it from the release;
  by hand, render with `render.sh --deb <the release's .deb>`.

## Releasing

The whole sequence, from the milestone to the bookkeeping after, and the
traps met on the way: the `release` skill (`.claude/skills/release/`).

1. `pnpm release:version <x.y.z>` on a branch from `main`
   (`tools/release-version.mjs`). It rejects anything but semver (`1.2` and
   `v0.1.2` fail), writes the version into `tauri.conf.json`, `Cargo.toml`,
   the root `Cargo.lock` (through `cargo update --workspace --offline`) and
   `apps/moodlight/src-tauri/Cargo.lock` if that file still exists, then proves
   they agree with `cargo metadata --locked`. Any failure puts all four files
   back. Commit them as `chore(release): <x.y.z>`, label the PR `release` (it
   keeps the PR out of the notes) and squash-merge it.
2. Tag `v<version>` on `main` and push the tag.
   `.github/workflows/release.yml` then runs two jobs:
   - **`bundles`**, with a read-only token: checks the tag against
     `tauri.conf.json` (and stops if they differ), `cargo fetch --locked`,
     builds every installer offline on Ubuntu 22.04, fails if `Cargo.lock`
     changed, and uploads the `bundles` and `aur` artifacts.
   - **`release`**, the only job allowed to write: downloads the bundles,
     writes `SHA256SUMS`, attests each bundle with
     `actions/attest-build-provenance`, and creates a **draft** release with
     deb, rpm, AppImage and `SHA256SUMS`.
3. Read the draft, publish it. Publishing — not the tag — is what reaches
   the AUR: a draft nobody has read never does, nor does a prerelease. Its notes are generated from the merged PRs,
   grouped by label as `.github/release.yml` says: Features (`enhancement`),
   Fixes (`bug`), Documentation (`documentation`), Other (anything else). A
   PR labelled `release` is left out. A summary at the top is written by hand
   before publishing: it is what the website's What's new page shows (the
   release skill gives its shape).
4. `.github/workflows/aur.yml` starts on `release: published` and pushes
   `moodlight-bin`. In an `archlinux:base-devel` container, it checks the tag
   against `tauri.conf.json`, downloads the release's `.deb` with
   `gh release download`, runs `render.sh --deb <it>` as an unprivileged user
   (makepkg refuses root) so `.SRCINFO` comes from the real makepkg, runs
   `makepkg --verifysource` against the release URL, then commits `v<version>`
   as "Moodlight release bot" and pushes. When the AUR already has the same
   files it pushes nothing and succeeds.

   `-git` is not pushed by the workflow: it follows the default branch by
   itself and needs a push only when its PKGBUILD changes — by hand, as in
   the fallback below. It builds with `cargo fetch --locked` and
   `tauri build -- --locked`, like the release.

### The AUR key

- The job reads the secret `AUR_SSH_PRIVATE_KEY`: a dedicated ed25519 key
  without a passphrase, whose public half is on the maintainer's AUR account
  (_My Account → SSH Public Key_). It is used by the workflow's own script
  only — no third-party action receives it — written to a `0600` file and
  deleted when the step ends.
- The job runs in the GitHub environment `aur`, restricted to `main` and
  release tags. A secret defined in that environment wins over the
  repository's; keep it there only, so no other workflow can read it.
- AUR's host keys are pinned in the workflow, checked against the
  fingerprints published on <https://aur.archlinux.org>. If AUR rotates them,
  the clone fails: compare the new fingerprints on that page with
  `ssh-keyscan aur.archlinux.org | ssh-keygen -lf -` before updating them.
- **Rotating the key:** `ssh-keygen -t ed25519 -N '' -C moodlight-aur -f aur`,
  paste `aur.pub` on the AUR account beside the old one, replace the secret
  with the content of `aur`, run the workflow by hand (below), then remove the
  old public key from the AUR and delete both local files.

### Rerunning, and the manual fallback

- **By hand:** _Actions → AUR → Run workflow_, with the tag (`v0.1.1`).
  Tick _dry run_ to see the diff it would push without pushing.
- **Without the workflow** — what it automates, for each package:
  ```sh
  installers/aur/render.sh --deb moodlight_<version>_amd64.deb  # the release's
  git clone ssh://aur@aur.archlinux.org/moodlight-bin.git
  cp dist/installers/aur/moodlight-bin/{PKGBUILD,.SRCINFO} moodlight-bin/
  cd moodlight-bin && git commit -am "v<version>" && git push
  ```
  `render.sh` writes `.SRCINFO` only where `makepkg` exists, i.e. on Arch.

Every action in `release.yml` is pinned to a commit SHA, with the tag in a
comment. Bump one by resolving the new tag's SHA
(`gh api repos/<owner>/<action>/tags`), never by writing a tag.

### Verifying a download

Anyone can check that a file came from this repository's release workflow,
and that it is the file the release lists:

```sh
gh attestation verify moodlight_<v>_amd64.deb --repo the-boring-code-factory/moodlight
sha256sum -c SHA256SUMS --ignore-missing   # beside the downloaded files
```

## Not here, and why

- **Flatpak / Snap** — the sandbox stands between the application and
  everything it drives: OpenRazer's D-Bus name, the wallpaper commands of the
  host (`gsettings`, `dms`, `swww`…, which would all go through
  `flatpak-spawn --host`), `/proc` for detecting daemons. Doable, a project of
  its own.
- **A Launchpad PPA** — builds from source on Launchpad's machines, without
  network for pnpm or cargo. The release `.deb` covers Ubuntu.
- **Windows / macOS** — the Windows backend is not compiled in CI
  (requirements DEVX-5).
