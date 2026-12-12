# Architecture

One Android app, package `dev.cameronpak.muser1`, plain Kotlin views, no UI framework. Sources are under
`app/src/main/java/dev/cameronpak/muser1/`.

## Transport

| File | Job |
|---|---|
| `pairing/` | Bluetooth pairing with the Muse phone app. |
| `transport/NoiseSession.kt`, `WireCodec.kt` | Encrypted link and message framing. Derived from the Muse gadget SDK; see `transport/PROVENANCE.md`. |
| `transport/MuseConnection.kt` | Connects, registers the device and its commands, sends text, voice and photos, answers commands Muse invokes. Holds the device description Muse reads. |
| `transport/ReplyTracker.kt` | Turns the event stream into replies, follow-up answers, status text, browser activity, pictures, cards and Space cards. |
| `transport/VoiceLink.kt` | The second connection a live call runs on, and the call's signalling: voice call and video call. |
| `transport/CallJoin.kt` | The video call's join message (Thrift Compact). |
| `transport/CallMedia.kt` | The video call's media: connectivity checks over UDP, SRTP, RTP, H.264 reassembly. |
| `gadget/GadgetSession.kt` | The phone link's protocol: commands from the Muse phone app over Bluetooth, the ownership proof, the sealed hand-over of the token pair, talk turns and reply audio. No Android types. |
| `gadget/GadgetAudio.kt` | The phone link's microphone and speaker: 16 kHz LC3. |
| `pairing/PairingServer.kt` | Also serves the phone link: one Bluetooth server with the setup service and the gadget service, advertised from one address. |
| `transport/Unhandled.kt` | Counts commands and event types Muse sends that the app does not handle. |
| `CredentialStore.kt` | Token and pairing secrets, encrypted with an Android Keystore key. |
| `AvatarSync.kt` | Fetches the account's avatar still, clips and colour; rechecks every few minutes. |

Protocol notes:

- After a holding reply ("give me a second"), the real answer arrives later as a separate assistant message.
- Pictures and browser activity arrive as presentation events, not inside the reply text.
- Hotel lists, links and answer buttons arrive as widgets on the assistant message.
- Weather and scores arrive as plain text. The cards exist because the device registers commands
  (`display.show_weather`, `display.show_score`, `display.show_card`) and asks Muse to call them.
- Use only routes documented in the public gadget SDK, or addresses Muse itself sends. Do not guess others.
- A live call runs on a second connection opened with `app_id` in its address. The chat connection keeps the
  device's registration. What is said on a call also arrives on the chat connection as ordinary messages, so
  the app does not read messages aloud while a call is on.
- A video call's picture and sound do not travel on either connection. They go to Meta's media server over
  UDP, encrypted with a key the join message carries. If no route answers, the app falls back to a voice call,
  whose sound travels on the second connection.
- No intent from outside the app may start a call: a call opens the microphone.
- With no network of its own, the R1 asks the phone for a tunnel (the protocol's device session). `MuseConnection`
  then sends the same request envelopes it sends over Wi-Fi, one per sealed session message, and takes response
  envelopes back. The control stream is `POST /link-control` there, not `/api/gadget/control`. A body larger than
  the phone's message limit goes as a request followed by body chunks. When the R1's own network returns, it asks
  the phone to close the tunnel and connects directly.
- A side-button turn over the phone link still goes as compressed audio to the phone, not as a recording through
  the tunnel: it is several seconds faster. The reply text arrives through the tunnel as a message.
- The phone link is a second way to Muse, not a second pairing. The phone app runs the turn as the R1, with the
  R1's own token pair, which it asks for on every connection. The R1 keeps refreshing that pair itself.
- Android gives the R1 a new Bluetooth address every few minutes, and the phone app remembers a gadget by
  address. The R1 bonds with the phone after setup so the phone can recognise it under later addresses.
- This Android build's Bluetooth service crashes if it shows a pairing code for a device whose name it does not
  know. The R1 asks the phone for its name first and does not bond without it.
- A server can only end a Bluetooth link it has claimed. After a restart the R1 claims a leftover link and
  releases it, so the phone connects afresh.

## Interface

| File | Job |
|---|---|
| `MainActivity.kt` | Owns the connection, a turn's life cycle, speech, settings, sleep and wake, test hooks. Large; also holds the older interface. |
| `MuseScreen.kt` | The simple-mode screen: avatar, captions, conversation bubbles, cards in the chat, lock, tumble, music pill, overlays. |
| `AvatarVideo.kt`, `AvatarClip.kt` | Loop the avatar clips from memory, evenly paced and faded. Show a clip with a light backdrop in a cutout. |
| `CallAudio.kt`, `OpusCodec.kt`, `VideoSink.kt` | A live call's microphone and speaker, Opus encoder and decoder, and H.264 decoder. |
| `UpdateCheck.kt` | Daily check of this repository's release list. |
| `ControlTray.kt`, `Panels.kt` | The swipe-up tray, settings pages, voice notes. |
| `UiText.kt`, `ItalianText.kt` | Korean, Japanese and English sit side by side at each call; Italian is looked up by the English text. |
| `Polish.kt` | Alarm card, theme picker, weather, score and briefing cards. |
| `Toys.kt` | The four games. |
| `Spaces.kt` | Files of a Space (a small web app Muse built): fetched from the workspace with the gadget file call, kept on the device, and served to the page viewer under an address of its own per Space. |
| `Music.kt` | Reads what is playing from Android's media sessions; pill and card. |
| `Bluetooth.kt`, `WebActivity.kt`, `CameraActivity.kt` | Bluetooth page, in-app page viewer, camera. |
| `SideButtonService.kt`, `SideButtonGesture.kt` | Accessibility service that reads the side button and wheel. |
| `LocalClock.kt`, `ClockPanel.kt`, `Clock*.kt` | Local alarms and timers, also set by Muse through `clock.*` commands. |

## Constraints

- Never force-stop the app in a script or a test: Android disables the accessibility service.
- The link stays up while the screen is dark, so Muse can wake the device with a message. The device sleeps meanwhile: no wake lock is held, and an alarm wakes it every five minutes for a keep-alive or a reconnect (`SleepLink`). It needs the app to be exempt from battery optimisation, which `scripts/install.sh` sets. With the phone link on, a partial wake lock is held instead, as before.
- Everything avatar-specific must be measured from the avatar at run time (its outline, its colour). No
  constants tuned to one character.
