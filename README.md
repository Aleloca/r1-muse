# Muse on the Rabbit R1

An unofficial Android app that runs Muse on a Rabbit R1. It replaces the home screen with the Muse avatar of the signed-in account and uses the side button for voice.

Not affiliated with Meta or Rabbit.

## New in 1.6

| Feature | Description |
|---|---|
| Sound modes | The Sound setting has three states: **All** replies spoken, **Own only** (replies to what was asked on the R1) and **Silent**. Contributed by [stu-kawasaki](https://github.com/stu-kawasaki). |
| Rotation | A setting turns the upside-down tumble on or off. Contributed by [Aleloca](https://github.com/Aleloca). |
| Without Muse's voice | A setting chooses what happens to a message Muse sends without a voice: the R1 speaks it or stays quiet. Contributed by [Aleloca](https://github.com/Aleloca). |
| Sleep | With the screen off the R1 sleeps and keeps its link to Muse. Contributed by [Aleloca](https://github.com/Aleloca). |
| Italian | Italian as a display and spoken language, under **Display language**. Contributed by [dotwizzy](https://github.com/dotwizzy). |
| Avatar | The avatar clips play from memory, without freezes. Contributed by [dotwizzy](https://github.com/dotwizzy). |
| Linux guide | [Backup, unlock and fastboot on Linux](docs/install-android-linux.md). Contributed by [dotwizzy](https://github.com/dotwizzy). |
| Activity labels | Muse's filler labels, such as "Companion task", are no longer shown while it works. |

## New in 1.5

| Feature | Description |
|---|---|
| Spaces | The small apps Muse builds on request (games, toys, quizzes) run on the R1. A finished Space shows as a card in the conversation with an **Open** link. A new **Spaces** button in the tray lists them. |

## New in 1.3.5

| Feature | Description |
|---|---|
| Phone link on iPhone | Experimental. Contributed by [northstar-labs-ui](https://github.com/northstar-labs-ui). The R1 needs a fixed Bluetooth address: see [Persistent Public BLE Address](docs/ble-public-address.md). |

## New in 1.3

| Feature | Description |
|---|---|
| Phone link | With no Wi-Fi or mobile data, the R1 reaches Muse through the Muse phone app over Bluetooth. Conversation, pictures, cards and photo questions work as on Wi-Fi. Live calls do not. Off by default. Experimental. |

| Platform | Phone link status |
|---|---|
| Muse app on Android | Experimental. Tested on one device, a Samsung Galaxy Z Fold 8. Other Android phones are untested. |
| Muse app on iOS | Experimental. Contributed by [northstar-labs-ui](https://github.com/northstar-labs-ui) and tested on an iPhone 16 Pro. The R1 needs a fixed Bluetooth address: see [Persistent Public BLE Address](docs/ble-public-address.md). |
| Muse app on iPadOS | Setup does not complete yet. |

Setup steps are in [Phone Link](docs/setup.md#phone-link). 1.2 added live calls and device commands. Full list in the [Release Log](CHANGELOG.md). To update, see [Updating](#updating).

## Features

| Feature | Description |
|---|---|
| Avatar | The account's own avatar, animations and theme colour, fetched from Muse. Reacts to touch. Tumbles when the device is turned over. An avatar with a light backdrop is shown in a cutout with an adjustable shape and size. |
| Voice | Hold the side button to talk. Replies are spoken in the Muse voice. |
| Phone Link | The R1's Muse session through the Muse phone app over Bluetooth when the R1 has no connection of its own. Everything but live calls. Experimental. Android was tested on one phone. iOS was tested on an iPhone 16 Pro and needs a fixed Bluetooth address on the R1. |
| Live Call | Double press the side button for a spoken conversation with Muse. Muse's live picture of the avatar is shown and its mouth moves. Experimental. |
| Conversation | Scrollable speech bubbles with pictures and tappable links. |
| Cards | Hotel results, weather, sports scores and briefings. |
| Spaces | Opens the small apps Muse builds, full screen with touch and sound. Listed under **Spaces** in the tray. |
| Task Activity | Shows the site and step Muse is working on during a task. |
| Camera | One tap sends a photo to Muse. Muse can also take a photo when asked by voice. |
| Voice Notes | Recordings of up to 60 seconds, sent to Muse. |
| Timers and Alarms | Set by voice through Muse, or on the device. |
| Music | Now-playing pill and controls for any media app on the R1. |
| Other | Bluetooth pairing, app launcher, four games, theme picker. Muse can read the battery level. |
| Sleep | The screen turns off on battery and the R1 sleeps. The connection to Muse stays open: the R1 wakes for a moment every five minutes to keep it, and reconnects by itself if it drops. With the phone link on, the processor stays awake instead. |

## Requirements

- Rabbit R1.
- Mac or Linux computer with a USB data cable.
- `adb` and `fastboot` from [Android platform-tools](https://developer.android.com/tools/releases/platform-tools).
- Muse account with access to SDK tokens at `gadgets.muse.ai`.
- Muse phone app, for pairing.

**Warning:** Installing Android erases the R1 and can leave it unable to boot. See [Risks](docs/install-android.md#risks).

## Installation

### With a Coding Agent

1. Clone this repository.
2. Open it in [Claude Code](https://claude.com/claude-code) or a similar agent.
3. Connect the R1 by USB.
4. Enter: `Set up my Rabbit R1 with this repository.`

The agent follows [AGENTS.md](AGENTS.md). It asks before any step that erases data. Three steps stay manual: accepting the USB debugging prompt on the R1, entering the SDK token, and pairing from the phone.

### Manual

| R1 State | Guide |
|---|---|
| rabbitOS | [Install Android](docs/install-android.md), then [Setup](docs/setup.md) |
| Android | [Setup](docs/setup.md) |

## Updating

Updating keeps the pairing, history and settings. The app restarts once.

| Method | Steps |
|---|---|
| Coding agent | Connect the R1 by USB. Enter: `Update my Rabbit R1 to the latest release.` |
| Manual | Connect the R1 by USB. Run `git pull`, then `scripts/install.sh`. |

`scripts/install.sh` installs the newest release. To install a local build, pass its path.

The app checks for a newer release once a day and shows it under **Settings > Version**. It does not install updates.

## Status

Tested on one R1 with one Muse account. Report problems as issues. See [Known Limitations](docs/setup.md#known-limitations).

## Credits

| Project | Contribution |
|---|---|
| [muse-r1](https://github.com/cameronapak/muse-r1) by Cameron Pak | The original app: pairing, transport, side button. |
| [MUSE Gadget for Rabbit r1](https://github.com/youlim-bot/MUSE-Gadget-for-Rabbit-r1) by youlim-bot | The version this repository starts from. Android install research, camera, interpreting, library. |
| [northstar-labs-ui](https://github.com/northstar-labs-ui) | Experimental iOS support for the phone link: the fixed Bluetooth address method, its guide and scripts. |

Interpreting, language practice, the library and the desk clock from the youlim-bot version are available under **Settings > Show all features**.

Full list in [CREDITS.md](CREDITS.md). MIT licence.

## Developer Documentation

- [Architecture](docs/architecture.md)
- [Development](docs/development.md)
- [Privacy and Security](SECURITY.md)
