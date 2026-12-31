---
title: Features
---

# What Moodlight does

One ambience across every light on your desk, and the tools to shape it.

## Groups

The first time it starts, Moodlight puts everything it finds in one group and lights it. From there you can make as many groups as you like, and drag devices between them. Each move can also be made with the keyboard.

Groups are saved as you change them and come back exactly as they were after a restart.

Devices not yet in a group wait in a tray of their own. Above it, one button per brand says where Moodlight looks: turn one off and it stops looking there at all, network included. A second row hides kinds of device you don't want to see there, such as the bulbs.

## Ambiences

An ambience is made of separate choices that combine freely:

- **Colour**: one colour, a rainbow, or a palette of your own.
- **Motion**: still, a wave in any of eight directions, a pulse, or starlight.
- **Brightness**: fixed, or following the time of day.
- **Reaction**: a ripple, a wave or a flash from each key you press.

Every choice shows in a live preview, even with no device plugged in.

## Wallpapers

Choose folders of pictures and arrange them into a slideshow. Moodlight sets the wallpaper, picks out its colours and passes them to the groups that follow the show. It keeps going with the window closed, and waits while you are on battery.

It knows how to set the wallpaper on GNOME, KDE Plasma, XFCE, Cinnamon, MATE, LXQt, sway and DankMaterialShell, and through swww, hyprpaper and feh. For anything else, give it your own command. So far only DankMaterialShell has been confirmed on a real desktop.

## An interface that matches

Moodlight’s own window takes the colour of the group you choose. With DankMaterialShell’s dynamic theme, it can take your desktop’s accent colour instead. Only the hue changes, so text stays easy to read whatever the colour.

## Not there yet

- **Per-device Razer settings.** The pages for sensitivity, polling rate and key bindings exist, but do not reach the hardware.
- **Reconnecting to OpenRazer.** If its daemon starts after Moodlight, restart Moodlight.
- **Lights off on exit.** Quitting should darken every device; some models stay lit.
- **Time of day** follows UTC rather than your local hour.
- **Only Razer, Twinkly, WiZ and Alienware.** Govee, Nanoleaf and OpenRGB are being studied; nothing else is supported. White-only WiZ bulbs, and Alienware models other than the Alienware 18, are not handled yet. See [devices](./devices).
- **Languages.** The interface is in English only.
