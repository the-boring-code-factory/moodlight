# Installing

Moodlight is published on the
[GitHub releases page](https://github.com/the-boring-code-factory/moodlight/releases)
for every version, in the formats below. Whichever you pick, the application
needs the **OpenRazer daemon** to reach a Razer device — see
[what you need](./#what-you-need).

| Distribution                          | Install                                                     |
| ------------------------------------- | ----------------------------------------------------------- |
| Ubuntu, Debian, Mint, Pop!\_OS, Zorin | `sudo apt install ./moodlight_<version>_amd64.deb`          |
| Fedora, openSUSE, Nobara              | `sudo dnf install ./moodlight-<version>-1.x86_64.rpm`       |
| Arch, Manjaro, EndeavourOS            | `paru -S moodlight-bin` (release) or `moodlight-git` (main) |
| Anything else                         | the AppImage: `chmod +x moodlight_*.AppImage` and run it    |

::: tip Where the packages come from
Every version tagged `v<version>` builds the `.deb`, `.rpm` and AppImage in
CI and attaches them to a GitHub release. When the release is published,
`moodlight-bin` on the AUR follows it automatically (`aur.yml`);
`moodlight-git` builds the default branch. To run the latest code instead,
see [getting started](./#running-it).
:::

## OpenRazer

The packages **recommend** OpenRazer rather than require it: on Ubuntu it comes
from a PPA, on Fedora from openSUSE's build service, so a hard dependency would
fail to install. Install `openrazer-daemon` from
[openrazer.github.io](https://openrazer.github.io/#download), then
`sudo gpasswd -a $USER plugdev` and log back in.

The AppImage cannot declare any dependency at all.

## Finding it once installed

The menu entry is **Moodlight**; the command is `moodlight`. Closing the
window keeps it running in the tray — on GNOME the tray needs the
[AppIndicator extension](https://extensions.gnome.org/extension/615/appindicator-support/).
Without it, launching `moodlight` again brings the running window back.
