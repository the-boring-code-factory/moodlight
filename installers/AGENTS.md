# installers/

One Nx project per Linux installer. Each owns what makes its format
different; what every format shares stays in
`apps/synapse/src-tauri/tauri.conf.json` (name, binary, description, icons).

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
- **The AppImage takes its menu entry from the `deb` settings.** The bundler
  builds it from the deb's tree, so `tauri.appimage.json` sets
  `bundle.linux.deb.desktopTemplate` too; without it the entry is generated
  from `productName` and reads `moodlight`, lowercase.
- **A `@2x` PNG is a high-density icon.** `128x128@2x.png` is filed under
  `hicolor/256x256@2/`, which no icon theme reads. `bundle.icon` lists
  `256x256.png` instead.
- **Paths in an overlay are relative to `src-tauri/`**, not to the overlay —
  hence `../../../installers/linux/…`.
- **The `-bin` checksum is the release's `.deb`**, not your local one: the
  builds are not reproducible. `aur.yml` downloads it from the release;
  by hand, render with `render.sh --deb <the release's .deb>`.

## Releasing

1. Bump `version` in `tauri.conf.json` (and `Cargo.toml`), commit.
2. Tag `v<version>` and push the tag. `.github/workflows/release.yml` checks
   the tag against `tauri.conf.json`, builds every installer on Ubuntu 22.04,
   and attaches deb, rpm and AppImage to a **draft** release.
3. Read the draft, publish it. Publishing — not the tag — is what reaches
   the AUR: a draft nobody has read never does, nor does a prerelease.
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
   the fallback below.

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
