---
title: Download
---

# Get Moodlight

Moodlight is an early preview: group lighting works today, and the [features page](./features#not-there-yet) lists what does not yet.

## Packages

The packages are attached to the [latest release](https://github.com/the-boring-code-factory/moodlight/releases/latest), for 64-bit Intel and AMD computers. [What's new](./whats-new) says what each version changed.

| Distribution                          | Package                                          |
| ------------------------------------- | ------------------------------------------------ |
| Ubuntu, Debian, Mint, Pop!\_OS, Zorin | `.deb`                                           |
| Fedora, openSUSE, Nobara              | `.rpm`                                           |
| Arch, Manjaro, EndeavourOS            | `moodlight-bin` or `moodlight-git`, from the AUR |
| Anything else                         | AppImage                                         |

Download the file for your distribution from the release, then install it.

**Ubuntu, Debian and their family**

```sh
sudo apt install ./moodlight_*_amd64.deb
```

**Fedora**

```sh
sudo dnf install ./moodlight-*.x86_64.rpm
```

**openSUSE**

```sh
sudo zypper install ./moodlight-*.x86_64.rpm
```

**Arch and its family**, with an AUR helper such as `paru` or `yay`:

```sh
paru -S moodlight-bin    # the released version
paru -S moodlight-git    # built from the latest code
```

**Anything else**: make the AppImage executable and run it.

```sh
chmod +x moodlight_*_amd64.AppImage
./moodlight_*_amd64.AppImage
```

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

## Support Moodlight

Moodlight is free and will stay free. If it lights up your desk, a donation pays for the time it takes: more devices, testing on real hardware, and keeping the packages up to date.

<!-- Liberapay's own button, served from this site rather than theirs, so a visit makes no request to anyone else. -->

<a href="https://liberapay.com/Ahryman40k/donate"><img src="/liberapay-donate.svg" alt="Donate using Liberapay" width="83" height="30"></a>
