# Cinemastamps

A screening room for Fire TV. Watch your own rough cut, stamp **Great moment**, **Dragging**, or **Confusing** with the remote, revisit the exact playback moment, and export useful editing feedback.

**[Add a stamp to the sample timeline](https://project-demos.alx21.chatgpt.site/cinemastamps/)** · [Demo source](https://github.com/agammann/cinemastamps/blob/main/docs/try-it.html)

[**00:07 · Great moment**](docs/screenshots/vega-review.png) — “Keep the quiet character beat before the action.” In the *Sintel* trailer review, selecting that stamp takes the editor straight back to the shot.

Created by agammann.

- **Browser and phone companion** — **[Download browser source v0.2.4](https://github.com/agammann/cinemastamps/releases/download/v0.2.4/Cinemastamps-0.2.4-browser-source.zip)** · [SHA-256 checksums](https://github.com/agammann/cinemastamps/releases/download/v0.2.4/SHA256SUMS-0.2.4.txt). [Run on a computer](#run-on-a-computer) with Node.js and pnpm. Open <http://127.0.0.1:4318>, play the bundled trailer and press **1**. Look for **Great moment** at that timestamp in Review. No TV, pairing or upload is required.
- **Android and Fire OS** — [Download the signed APK](https://github.com/agammann/cinemastamps/releases/download/v0.2.4/Cinemastamps-Android-0.2.4.apk) and [its checksum](https://github.com/agammann/cinemastamps/releases/download/v0.2.4/SHA256SUMS-0.2.4.txt). Install over 0.1.1. If you still use the 0.1.0 preview, [export your reviews before reinstalling](https://github.com/agammann/cinemastamps/releases/tag/v0.1.1).
- **Fire TV (Vega)** — [Run the Vega demo](#run-the-vega-demo) with the Docker companion and native package. The Vega Virtual Device reaches the companion at `http://10.0.2.2:8091`. For a physical TV, follow the LAN setup in that section.

**[Watch the 1:58 native Vega demonstration](https://www.youtube.com/watch?v=EfczFnhj0PA)** · [Download native Fire TV Vega packages v0.2.2](https://github.com/agammann/cinemastamps/releases/tag/v0.2.2)

![Cinemastamps running on the Vega Virtual Device](docs/screenshots/vega-screening.png)

**Native Vega v0.2.2:** the native React Native app runs on Amazon's official Vega Virtual Device. Playback, remote stamping, review filters, companion notes, uploads, export, and restart persistence were exercised there. Follow-up testing captured actual simulator audio and exercised VoiceView navigation and speech. This update fixes duplicate remote media commands, preserves pairing after a companion outage, and restores all reactions when leaving a filtered review. Installable packages are in [Vega v0.2.2](https://github.com/agammann/cinemastamps/releases/tag/v0.2.2), with detailed evidence in [Verification](docs/VERIFICATION.md).

**Completed hackathon demo route:** Cinemastamps is demonstrated on the official Vega simulator. The [Fire TV track rules](https://amazonappdev2026.devpost.com/rules) accept a demo running on an actual Fire TV device or the Fire TV/Vega simulator. This project uses the simulator option; physical hardware testing is not an outstanding submission requirement.

## Run the Vega demo

The native Vega application is the hackathon demonstration target. Start the local companion with Docker:

```sh
docker compose up --build -d
```

The companion is served on `http://127.0.0.1:8091`. Install the matching Vega package and open Cinemastamps. The default companion address is `http://10.0.2.2:8091` for the virtual device. Use **Settings** to change it. See [Vega build and installation instructions](vega/README.md).

For a phone or physical TV, set `BIND_ADDRESS` to your computer's LAN address and `PUBLIC_BASE_URL` to its full URL before starting Compose. Keep the companion computer running. The native demo prepares local MP4/WebM clips up to five minutes into bounded H.264/AAC media; arbitrary streaming URLs are unsupported in the native player. Prepared media is limited to 32 MB. Sending a new film starts a new review.

## What works

- Real video playback, pause, seeking, and a theater view with stamp controls.
- Three timestamped reactions, editable notes, chronological review, and reaction filters.
- Saved review data across app restarts. CSV, Markdown, and JSON exports.
- A bundled Sintel trailer for an offline demonstration.
- Direct MP4/WebM links and local files in the browser.
- A local-network phone companion: scan a QR code, send a video, edit notes, and download the review.
- A native Vega app with remote focus, playback timestamps, review filters, companion pairing, and persistent reviews.
- An additional Android APK with TV launcher support, directional navigation, media keys, and Back handling, intended for Fire OS.

## Run on a computer

The 0.2.5 development build protects local edits when another tab saves a review. The links above stay on 0.2.4 until the signed release is available.

Version 0.2.4 includes the browser and phone companion source and a signed Android APK. A late stamp from a previous film can no longer appear in a new review. This release also includes the keyboard and filter fixes from 0.2.3.

Use Node.js 22.13+ and pnpm 11. Dependencies and versions are recorded in `pnpm-lock.yaml`.

If pnpm is not installed, run `npm install -g pnpm@11` once.

Save the release ZIP and checksum file together. Run `sha256sum --ignore-missing -c SHA256SUMS-0.2.4.txt` in that folder and check that the ZIP reports `OK`. Extract the entire ZIP and open a terminal in `cinemastamps-<commit>`.

Alternatively, clone the release tag.

```sh
git clone --branch v0.2.4 https://github.com/agammann/cinemastamps.git
cd cinemastamps
```

For the current development build, [download main.zip](https://github.com/agammann/cinemastamps/archive/refs/heads/main.zip) and open the extracted folder `cinemastamps-main`.

Run these commands from the folder containing `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open <http://127.0.0.1:4318>. The app immediately offers the bundled film. Select Play and use the reaction buttons. Keyboard shortcuts: **1** great, **2** dragging, **3** confusing, **Space** play/pause. Arrow keys move focus; Enter selects. On the seek slider, Left/Right seek and Up/Down leave the slider.

For phone pairing, start the service on the local network instead:

```sh
pnpm start:lan
```

Select **Pair phone → Create phone link**, then scan the QR code from a phone on the same Wi-Fi. When using a mapped port, set `PUBLIC_BASE_URL` to the companion's reachable HTTP(S) origin. Pairing uses this configured address. Host-interface suggestions are advertised only when the server runs in LAN mode, for example with `pnpm start:lan`. On a standalone TV, enter the computer's local address, for example `http://192.168.1.20:4318`. The computer must stay on while using the companion. The firewall must permit the chosen local port, and the Wi-Fi must allow devices to communicate. A VPN or multiple network adapters may require using the correct computer address manually.

Phone uploads support MP4 and WebM up to **250 MB**. H.264 video with AAC audio in MP4 is the recommended starting format for TV compatibility. Sending a new video starts a new review; export the current review first.

## Build and install on Fire OS

The Android project uses Java, Gradle 9.9.2, Android Gradle Plugin 9.5.3, compile SDK 37, target SDK 35, and minimum API 25. Use JDK 21 and an updated WebView. Run the following commands from the repository root to build the Fire OS APK.

```sh
pnpm build
pnpm android:sync
cd android
./gradlew assembleDebug
cd ..
```

On Windows use `gradlew.bat`. Set `ANDROID_HOME` to the Android SDK and `JAVA_HOME` to a compatible JDK, or use Android Studio. Install Android SDK Platform 37 (SDK Manager package `platforms;android-37.0`) and the build tools required by the Android Gradle Plugin if needed.

Run the install commands from the repository root. Replace `FIRE_TV_IP` with your Fire TV's IP address.

```sh
adb connect FIRE_TV_IP:5555
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.agammann.cinemastamps/.MainActivity
```

Enable developer options and ADB debugging on your own Fire TV and accept its connection prompt. Use a **Fire OS** model. Devices running Vega OS cannot install this APK.

Native exports are saved under the app's external Documents folder. Pairing a phone is the easiest way to download them. For development, retrieve native reports with:

```sh
adb pull /sdcard/Android/data/com.agammann.cinemastamps/files/Documents/reviews
```

## Data and boundaries

The standalone app stores the current review locally. After a reload, reselect your local video. If you have stamps, choose **Restore review** only for the original cut, even when the filename matches. A different filename or known size mismatch blocks restoration. **Start new review** discards the saved feedback. **Cancel** keeps it unchanged. Uploaded videos remain available through the companion service for the session lifetime. Disconnecting an uploaded video preserves notes and asks you to reopen the film.

The companion stores reviews and uploads in `data/` on the hosting computer. Pairing links grant access to that screening and expire after 24 hours; expired folders are pruned at startup, hourly, and when a new screening is created. Switching films removes the previous upload and prepared native copy. Each screening has a 550 MB storage limit, and the companion has a 2 GB total storage limit; an upload may be refused while its replacement is being staged if either limit would be exceeded. Disconnecting the TV does **not** revoke an existing phone link. This service is designed for a trusted local network and uses HTTP by default. Do not expose it directly to the public internet. There are no analytics, account registration, or external model calls. The bundled font and film work offline.

Playback timestamps are captured from the active player in seconds, including fractional seconds. They are suitable for review notes; this version does not promise frame-accurate editing timecode or direct editor integrations. CSV exports neutralize spreadsheet formulas and quote multiline notes.

## Verification

```sh
pnpm test
pnpm build
```

The native-media integration test needs FFmpeg and FFprobe on `PATH`; it is
skipped when FFmpeg is absent. The Docker companion includes them.

See [verification notes](docs/VERIFICATION.md) for the exact tested environments, completed workflows, and observed simulator behavior. The submitted demonstration uses the native Vega app on the official Vega Virtual Device. Browser and Android TV emulator results document the additional implementations.

## Structure

- `src/`: React screening room, player, remote focus, dialogs, and phone companion.
- `shared/`: review model, timestamps, validation, and exports.
- `server/`: local companion API, authenticated sessions, and video uploads.
- `vega/`: native React Native application for Vega OS 1.2.
- `android/`: Fire OS Android wrapper and offline web assets after syncing.
- `tests/`: model and companion API tests.
- `docs/`: design, demo, and verification notes.

## Credits and license

Application source: MIT, copyright 2026 agammann. The bundled film, poster, and font have separate licenses documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Routine Android CI boundary

`Verify Android` compiles and tests the existing Android wrapper on a hosted Ubuntu runner, checks the debug APK signature and verifies both debug and unsigned release assets against the production build. It retains the APKs, asset hashes and runner/JDK evidence for 14 days. The existing workflow provisions its required Android platform with the SDK manager.

The workflow also installs the APK in a disposable API 30 Android emulator, disables its network access, and checks that the packaged WebView opens the screening room and pairing dialog. This is a bounded offline startup and dialog check. Mobile/TV navigation, Back/relaunch, media/audio, storage recovery and accessibility still need broader testing on a compatible disposable emulator/device. Native Vega packages require the separate Vega SDK and supported virtual device; an Android result does not establish Vega behavior. Physical Fire TV hardware performance must be measured before bundle optimization. Nothing in this lane publishes an APK or contacts a companion/provider.
