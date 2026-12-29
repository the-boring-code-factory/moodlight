---
title: Download
---

# Get Moodlight

<div class="note">

**The first release is still being prepared.** There is no package to download yet. Until then, you can [run it from the source](#run-it-from-the-source).

</div>

## Packages

These will be on the [releases page](https://github.com/the-boring-code-factory/moodlight/releases) with the first version. All are for 64-bit Intel and AMD computers.

| Distribution                          | Package                                          |
| ------------------------------------- | ------------------------------------------------ |
| Ubuntu, Debian, Mint, Pop!\_OS, Zorin | `.deb`                                           |
| Fedora, openSUSE, Nobara              | `.rpm`                                           |
| Arch, Manjaro, EndeavourOS            | `moodlight-bin` or `moodlight-git`, from the AUR |
| Anything else                         | AppImage                                         |

## Set up OpenRazer

Razer devices need the OpenRazer daemon. Follow [its instructions for your distribution](https://openrazer.github.io/#download), then add yourself to the `plugdev` group and log back in:

```sh
sudo gpasswd -a $USER plugdev
```

Light strings do not need it.

## Run it from the source

You need Git, Node.js 24.24 or later, pnpm, Rust and the [system libraries Tauri asks for](https://tauri.app/start/prerequisites/#linux).

```sh
git clone https://github.com/the-boring-code-factory/moodlight.git
cd moodlight
pnpm install
pnpm exec nx run moodlight:tauri
```

To look around without any device, run `pnpm exec nx serve moodlight` instead and open `http://localhost:4200`.
