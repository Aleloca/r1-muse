# Setup

Installs and configures the app on an R1 that runs Android. For an R1 on rabbitOS, see [Install Android](install-android.md) first.

## 1. Install the App

Connect the R1 by USB with USB debugging authorised, then run:

```sh
scripts/install.sh
```

| Action | Detail |
|---|---|
| Installs | The latest release APK, or a local build if one exists. |
| Grants | Microphone, camera, location, notifications, Bluetooth, exact alarms. |
| Enables | Side-button service, now-playing access, background connection. |
| Sets | The app as the home screen. |
| Does not | Uninstall, clear data, reboot, or change the lock screen. |

Run it again to update.

## 2. Import the SDK Token

1. Create a token at [gadgets.muse.ai/settings/sdk-tokens](https://gadgets.muse.ai/settings/sdk-tokens). The [SDK terms](https://gadgets.muse.ai/sdk-terms) apply.
2. In a terminal, run:

```sh
scripts/import-token.sh
```

3. Type the token at the prompt. Input is hidden.

The app stores the token encrypted with an Android Keystore key and deletes the transfer file. Do not paste the token into a chat, an issue or a file.

## 3. Pair

1. On the R1, swipe up from the bottom edge and open **Settings**.
2. Select **Pair with Muse** and allow Bluetooth.
3. In the Muse phone app, open **Settings > Devices** and turn on **Developer mode**.
4. Add the gadget with the name shown on the R1. The pairing window is two minutes.

After pairing, the R1 connects over its own Wi-Fi or LTE. The avatar appears within about a minute.

## 4. Install the Side-Button Key Map

Android treats the side button as a power key by default. Hold-to-talk requires a key map. The installation needs temporary root access and one reboot.

1. On the R1, open **Settings > System > Developer options** and turn on **Rooted debugging**.
2. Run:

```sh
adb root && adb wait-for-device
adb shell 'mkdir -p /data/system/devices/keylayout; chown system:system /data/system/devices /data/system/devices/keylayout; chmod 755 /data/system/devices /data/system/devices/keylayout'
adb push hardware/mtk-kpd.kl /data/system/devices/keylayout/mtk-kpd.kl
adb shell 'chown system:system /data/system/devices/keylayout/mtk-kpd.kl; chmod 644 /data/system/devices/keylayout/mtk-kpd.kl; restorecon -RF /data/system/devices'
adb reboot && adb wait-for-device
adb shell dumpsys input | grep mtk-kpd.kl
```

3. Turn **Rooted debugging** off.

To remove the key map: turn on **Rooted debugging**, run `adb root`, delete `/data/system/devices/keylayout/mtk-kpd.kl`, and reboot.

## Controls

| Input | Result |
|---|---|
| Hold side button, speak, release | Sends the recording to Muse. |
| Tap side button | Turns the screen off and locks, after a wait of 0.4 seconds. Tap again to wake. In another app: back. |
| Double press side button | Starts a live call with Muse (experimental). |
| Tap side button during a call, or the End button | Ends the call. |
| Hold side button and turn the wheel | Volume. |
| Tap or stroke the avatar | The avatar reacts. |
| Swipe up from the bottom edge | Opens the tray: camera, voice notes, conversation, Spaces, games, settings. **Settings > Appearance > Tray buttons** chooses which of them show and in what order; settings always shows. |
| Turn the R1 upside down | The avatar tumbles and the screen rotates, if **Settings > Appearance > Rotation** allows it. |

## Spaces

A Space is a small app that Muse builds on request. Ask for one by voice, for example "Build me a space: a dice roller with sound."

| Action | Result |
|---|---|
| Muse finishes a Space | Its card appears in the conversation: preview picture, name and **Open**. |
| Tap **Open** | The Space runs full screen. The round button closes it. |
| Tap **Spaces** in the tray | Lists the Spaces the R1 knows: those built while it was connected and those in the recent conversation. |
| Hold a row in the list, then tap it | Removes the Space from the list and deletes the R1's copy. The Space stays in Muse. |

The R1 keeps a copy of each Space it has opened, so a kept Space opens without a connection to Muse.

## Phone Link

The phone link lets the R1 reach Muse through the Muse phone app over Bluetooth when the R1 has no Wi-Fi or mobile data. It is experimental and off by default.

| Phone | Status | What the R1 needs |
|---|---|---|
| Android | Tested on one device, a Samsung Galaxy Z Fold 8. | Nothing more. **Settings > Agent > Android RPA bonding** stays on, and step 5 pairs the two over Bluetooth. |
| iPhone | Contributed by [northstar-labs-ui](https://github.com/northstar-labs-ui). Tested on an iPhone 16 Pro. | A fixed Bluetooth address on the R1: see [Persistent Public BLE Address](ble-public-address.md). The R1 then skips the Bluetooth pairing in step 5. |
| iPad | Setup does not complete yet. | |

Setting up the phone link replaces the R1's pairing. The R1 gets a new token and keeps its own connection to Muse.

1. On the R1, open **Settings > Agent** and select **Phone link**. Allow Bluetooth. The R1 shows the gadget name to look for, `MuseGadget-` followed by six characters.
2. In the Muse phone app, open **Settings > Devices** and add a gadget. Select the name from step 1.
3. On the R1, select **Confirm** in the **Pair with Muse** box.
4. In the phone app, skip the Wi-Fi step. Select replace if the app asks.
5. A Bluetooth pairing code appears on the phone and on the R1. Select **Pair** on both within 30 seconds. If the code appears twice, accept it twice. On an R1 with a fixed Bluetooth address no code appears.
6. Check **Settings > Agent > Phone link** on the R1. It reads **On. Phone connected**.

| Situation | Behaviour |
|---|---|
| R1 connected to Muse over Wi-Fi or mobile data | The side button uses that connection. Reply text, cards and pictures are shown. |
| R1 offline, phone connected | The phone carries the R1's Muse session. Side-button turns, typed messages, reply text, pictures, cards and photo questions work. The link mark in the controls shows a phone. |
| R1 offline, phone out of range | The side button reports no connection. |

To turn the phone link off, select **Phone link** again. To move it to another phone, add the gadget from that phone: the first phone stops working with the R1.

## Optional Settings

| Setting | Location | Effect |
|---|---|---|
| Without Muse's voice | **Settings > Agent > Without Muse's voice** on the R1 | Muse has audio in its own voice only for a reply to something said on the R1. A message it sends unprompted has none, and a download can fail. **System voice** (default) reads such a message in Android's voice, in the display language. **Text only** shows it without reading it. |
| Ignored from Muse | **Settings > Agent > Ignored from Muse** on the R1 | Lists the commands and event types Muse sent that the app does not handle, with counts. A new entry means Muse offers something the app lacks. |
| Rotation | **Settings > Appearance > Rotation** on the R1 | Whether the avatar tumbles over and the screen turns when the R1 is held upside down. **System** (default) follows Android's auto-rotate switch, so the rotation lock stops it. **On** always does it. **Off** never does. |
| Avatar size | **Settings > Appearance > Avatar size** on the R1 | Steps from **Full height**, where the avatar fills the screen top to bottom and a wide avatar loses its sides, to **Whole avatar**, where all of it shows. |
| Avatar shape | **Settings > Appearance > Avatar shape** on the R1 | Applies to avatars whose animation has a light backdrop. Sets the cutout shape (circle, squircle, rounded, square) and how much of the backdrop is cut. Avatars on a black backdrop fill the screen and are not cut. |
| No lock screen | `adb shell locksettings set-disabled true` | A tap wakes directly into the app. Removes lock-screen protection. |
| Wireless debugging | `adb tcpip 5555`, then `adb connect <R1 address>:5555` | adb without the cable. |

## Known Limitations

- Tested with one avatar. Other avatar shapes are untested in the tumble animation.
- The avatar cutout is centred. An avatar that sits off-centre in its animation loses part of itself at a tight cut.
- An avatar with a light backdrop can show as a full square for a moment on the first launch after an update.
- Weather, score and briefing cards appear only when Muse calls the matching device command. If the reply is text only, ask Muse to "show it on my Rabbit".
- Score cards show team initials. Muse does not send logos.
- A Space runs from the R1's copy of its files, outside the Muse app. Parts of a Space that call Muse's servers do not work.
- A Space has no access to the microphone or camera.
- The Spaces list holds only Spaces from the recent conversation. An older Space appears after Muse builds or changes it again.
- No talking-mouth animation outside a live call. Muse does not provide those clips to gadgets.
- Live calls are experimental in the Muse gadget SDK and can change or stop working.
- A live call is half duplex: while Muse speaks, the microphone sends silence, so Muse cannot be interrupted by voice.
- A live call needs UDP to Meta's media server. On a network that blocks it, the call fails.
- Muse draws the call picture, including the mouth. On a custom avatar the mouth may not match the avatar's design.
- The call picture has a white backdrop and is shown in a cutout. Its framing was measured on one avatar.
- A live call ends after 45 seconds of silence or after five minutes.
- Live calls do not run over the phone link. A double press says that live calls need Wi-Fi.
- The avatar does not refresh over the phone link. A changed avatar appears when the R1 is next online by itself.
- A photo question takes several seconds longer over the phone link than on Wi-Fi.
- The phone link does not set up from the Muse app on iPadOS. The app stops at the confirmation on the R1.
- The phone link needs the Muse phone app running and connected to Muse.
- One phone holds the phone link at a time. Setting it up from a second phone ends it for the first.
- Without the Bluetooth pairing in step 5 of [Phone Link](#phone-link), or a [fixed Bluetooth address](ble-public-address.md) on the R1, the phone cannot find the R1 again after a disconnect.
- The R1 and the phone share one token pair. In the first 1.3 builds a renewal on one side could leave the other with a dead copy: turns failed, or the R1 reported that pairing needs renewal. The current 1.3 keeps the two in step. If either still happens, set the gadget up again from the phone.
- The release build is debuggable, which the USB token import requires. A person with the unlocked device and an authorised cable can read app data.

## Troubleshooting

| Symptom | Cause and Fix |
|---|---|
| "Couldn't connect to Muse" or "Your Muse is asleep" | The Muse machine sleeps after idle minutes. The app retries. Opening the Muse phone app wakes it. |
| Avatar stays a grey disc | Same cause. The avatar downloads after the first connection. |
| The camera stays facing down and does not turn | The R1 turns the camera itself when the camera opens: back by default, front with the wheel. If it does not, open the camera while running `adb logcat | grep m35774`. Lines with `run` and `done` mean the motor was driven. Report the result with the output of `adb shell getprop ro.vendor.build.fingerprint`. |
| The new avatar shows, then the old one returns | Open **Settings > Agent > Refresh avatar**. Fixed in 1.2.1. |
| Side button does nothing | Run `scripts/install.sh` again and read its checks. Force-stopping the app turns the service off. |
| No song shown | On the R1, open **Settings > Music controls** and allow access. |
| Install fails with a signature error | A build signed with another key is installed. Replacing it requires uninstalling, which removes the pairing. |
