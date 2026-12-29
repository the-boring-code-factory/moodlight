# Moodlight

Light up your Linux: RGB lighting for Razer peripherals and light strings.
Not affiliated with or endorsed by Razer Inc.

Moodlight gives your keyboard, mouse, mat and Twinkly light strings one
ambience, and keeps them all in step. Put devices in a group, choose a colour,
a motion and a brightness once, and each device shows as much of the picture as
its lights allow. Colours can follow your wallpaper slideshow, and an ambience
can react to your typing.

![The Moodlight dashboard: one group with its live preview and six devices](apps/website/public/screenshots/dashboard.jpg)

**Website:** <https://moodlight-enb.pages.dev>

## Install

Packages for 64-bit Intel and AMD computers are on the
[releases page](https://github.com/the-boring-code-factory/moodlight/releases):

| Distribution                          | Package                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------- |
| Ubuntu, Debian, Mint, Pop!\_OS, Zorin | `.deb`                                                                     |
| Fedora, openSUSE, Nobara              | `.rpm`                                                                     |
| Arch, Manjaro, EndeavourOS            | `paru -S moodlight-bin` (the release) or `moodlight-git` (the latest main) |
| Anything else                         | AppImage                                                                   |

Each release carries a `SHA256SUMS` file to check the download against.

**Razer devices need the [OpenRazer](https://openrazer.github.io/#download)
daemon.** Install it for your distribution, then add yourself to the `plugdev`
group and log back in:

```sh
sudo gpasswd -a $USER plugdev
```

Light strings do not need it. Ambiences that react to key presses read your
Razer keyboard's input events: the settings page gives the udev rule that
allows it, limited to Razer's devices.

## What works today

- **Ambiences across groups** of Razer devices and Twinkly strings: colour,
  motion, brightness, a reaction to presses, and palettes taken from your
  wallpapers.
- **The wallpaper slideshow**, and the tray that keeps the lights running
  when the window is closed.
- **Not yet**: the per-device Razer pages (DPI, polling rate, battery, key
  bindings…) are interface only and do not reach the hardware.

Most testing so far uses OpenRazer's simulated devices. Check
[which devices it can drive](https://moodlight-enb.pages.dev/devices), and
[the requirements register](docs/requirements.md) for the state of each
feature. Reports from real hardware are very welcome in the
[issues](https://github.com/the-boring-code-factory/moodlight/issues).

## Build from source

You need Git, Node.js 24.24 or later, pnpm 10, Rust and the
[system libraries Tauri asks for](https://tauri.app/start/prerequisites/#linux).

```sh
git clone https://github.com/the-boring-code-factory/moodlight.git
cd moodlight
pnpm install

pnpm exec nx serve moodlight       # the interface in a browser, on a mock backend
pnpm exec nx run moodlight:tauri   # the desktop application

# OpenRazer's daemon against simulated devices: no hardware, no root
apps/moodlight/src-tauri/scripts/openrazer-fake.sh start
```

Angular 22 and Tauri 2 on the front, Rust behind, in an Nx monorepo.
[`AGENTS.md`](AGENTS.md) is the manual for contributors, human or not:
conventions, commands and what to run before a pull request. See
[`CONTRIBUTING.md`](CONTRIBUTING.md) for how changes are proposed.

## Licence

[MIT](LICENSE).
