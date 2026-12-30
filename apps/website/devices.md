---
title: Devices
---

# Will it work with my devices?

For now, Moodlight supports three brands: **Razer** devices, through OpenRazer, **Twinkly** light strings and **WiZ** Wi-Fi bulbs. Govee, Nanoleaf and OpenRGB are being studied, and nothing else is supported yet.

## Razer

Look for your model in the [list of devices OpenRazer supports](https://openrazer.github.io/#devices). What it can show depends on its lights:

| Device                                     | What it shows                    |
| ------------------------------------------ | -------------------------------- |
| Keyboards and keypads with a light per key | The full picture, key by key     |
| Mice with several lights                   | The picture, across those lights |
| Mats, headsets and others with one light   | The picture’s average colour     |

Most testing so far uses OpenRazer’s simulated devices, so reports from real ones are very welcome. [Tell us how yours does](https://github.com/the-boring-code-factory/moodlight/issues).

## Twinkly

Strings on your local network are found automatically and can join a group like any other device. This part is new and has not been confirmed on a real string yet.

## WiZ

WiZ bulbs on your local network are found automatically — no account, no bridge, nothing to pair — and can join a group like any other device. A bulb has one light, so it shows the picture’s average colour. Out of a group, its page switches it on and off and sets its colour.

Colour bulbs are confirmed on real ones (Philips WiZ A19). Bulbs that only do white, and WiZ smart plugs, are not handled yet.

WiZ is sold by Signify, the maker of Philips Hue, but it is a different range: a Philips bulb set up in the **WiZ** app works; one set up in the **Hue** app does not.

## Being studied

These are not supported yet. They are being looked at, with no date promised:

- **Govee** lamps and strips.
- **Nanoleaf** panels.
- **[OpenRGB](https://openrgb.org)**, which would bring the keyboards, memory, fans and motherboards of many other brands.

## Not supported

Everything else, Philips Hue included.
