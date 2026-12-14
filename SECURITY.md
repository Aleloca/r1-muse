# Privacy and security

This is a community prototype. Do not attach tokens, raw device backups, identifiers, private transcripts or pairing screenshots to issues.

| Data | Destination / retention |
|---|---|
| Muse SDK token, pairing credentials, ElevenLabs key/voice ID | Android Keystore AES-GCM protected app storage; pending plaintext provisioning files deleted after import. Android backup disabled. |
| Voice question with ElevenLabs configured | Audio to ElevenLabs for STT; recognized text to Muse; reply text to ElevenLabs for speech unless quiet. |
| Voice question without ElevenLabs | Audio to Muse; local Android TTS reads replies. Engine/voice availability determines offline speech support. |
| Photo question/translation/follow-up | Resized JPEG and question to Muse after explicit send. Last photo is memory-only. |
| Explicit photo Save | Android shared media gallery, Pictures/Muse. |
| Voice memo | Audio to ElevenLabs, then editable text saved locally. No audio archive; not automatically sent to Muse. |
| Make to-dos | Selected memo text to Muse after confirmation. Reviewed checklist saved separately; original memo retained. |
| Phone link (off by default) | With no network of its own, the R1 sends its Muse session through the owner's phone: the phone opens the encrypted connection to Muse as the R1 and passes messages both ways over Bluetooth. Each message is sealed between the R1 and the phone under a key derived from the ownership proof. Voice audio goes to the owner's phone over Bluetooth, and from there to Muse. The phone proves it holds the key made at setup before the R1 opens the microphone for it or plays audio from it. The R1 hands its Muse token pair to that phone only after the proof, encrypted under a key derived from it. The proof key is stored with the other credentials. The microphone opens only on a side-button press on the R1. |
| Display history, favorites, memos, checklists | App-private local text files, not separately application-encrypted. Android sandbox/storage security still applies. |

Clearing local display history does not delete Muse's server-side conversation or separate favorite copies. Uninstalling/clearing app data loses local content and credentials. `adb install -r` preserves app data only with a compatible signature. Keep signing keys private.

An unlocked bootloader, disabled AVB verification, rooted debugging or removal of screen lock reduces protection. None is hidden behind an app feature; firmware and security settings are separate user decisions. The side-button keylayout replaces native power behavior and depends on the accessibility service for its replacement behavior. The service does not request window-content access.

No stock backup or private signing key is distributed. Report a suspected secret privately to the repository owner before posting reproductions publicly.

## Charm-Style Interface Data

| Data | Destination / retention |
|---|---|
| Avatar still, clips and colour | Fetched from the owner's Muse account; app-private files. |
| Voice notes | Saved app-private until sent to Muse as a voice turn, then deleted. |
| Photos | One tap sends the photo to Muse. A copy stays app-private so the conversation can show it. |
| Pictures and cards from Muse | App-private files and local history. |
| Now playing | Read on the device from Android's media sessions when the owner allows notification access. Not sent anywhere. |
| Links | Opened in an in-app page viewer; the site sees an ordinary browser visit. |
| Local alarms, timers | App-private preferences. Muse can set and cancel them through gadget commands. |
| Photos Muse takes | Muse can take one photo with the `camera.capture` command. The camera opens on the screen while it does. The command is refused while the device is locked. The photo is sent to Muse and not kept on the device. |
| Pictures from the web | Muse can show a picture from a public `https` address with the `display.draw_url` command. The device downloads it directly, so that site sees the device's network address. Addresses on the device or the home network are refused. |
| Ignored commands and events | The app counts the names of commands, event types and cards Muse sends that it does not handle. For a card it also writes the kind and its field names to the device log, never what the fields hold. Names and counts only, in app-private preferences, shown under **Settings > Agent > Ignored from Muse**. Not sent anywhere. |
| Update check | Once a day the app reads the public release list of this repository from `api.github.com` and compares version numbers. GitHub sees the device's network address. Nothing is downloaded or installed. |
| Live calls | A double press on the side button starts a call. During the call the microphone is streamed to Muse, and Muse's voice and picture are streamed back, directly between the device and Meta's media server, encrypted. Nothing is recorded on the device. What is said also appears in the conversation as text. One press of the side button or the End button ends the call. The app cannot start a call by itself. |
| Battery state | Muse can read battery level, voltage and charging state with the `device.health` command. |
| Removal from Muse | When the owner removes the device in the Muse app, the app deletes the pairing, display history, avatar files, pictures and unsent voice notes. The SDK token stays. |
| Servers | The app connects only to `api.muse.ai` and `hatch.metaaivm.com`, the hosts listed in the Muse gadget SDK. |

The published build is debuggable so the SDK token can be handed over by USB. Anyone holding the unlocked device
and a cable with debugging authorised can read the app's data. Weather for the older desk clock uses Open-Meteo
with rounded coordinates. The app keeps its link to Muse while the screen is dark, so it uses some battery asleep.
