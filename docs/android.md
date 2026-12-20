# Standalone Android test build

Kavach includes a local Expo module in `mobile/modules/kavach-monitoring`. Only an Android build with that module can run background sessions. Expo Go and the web preview retain their existing controls.

## Install and test

Install the signed Kavach APK on an ARM Android phone. Keep the previous signing key for updates. The local build embeds JavaScript and assets, so it runs without Metro, Expo Go or a network connection. No live notification goes to a contact or emergency service.

1. Open **Sahara → Use phone sensors**. Enable **Keep monitoring in the background**, then **Start background motion**. Allow notifications. Verify the ongoing notification appears, go Home and lock the screen. Reopen Kavach from the notification and check that the session still shows a reading. Select **Stop** from the notification. Verify it disappears and the app reports no active monitoring. Use gentle movement and the replay screen for testing, never a staged fall.
2. Open **SafeRoute → Use phone GPS**. Grant precise location while using the app. Record a route outdoors with the screen open and save it once four fixes and at least 100 m of displacement are available. Enable background monitoring and select **Follow route in background**. Confirm GPS updates after locking and reopening. The recorded path stays in memory. Recording and following are separate operations.
3. If a possible incident occurs, the check-in notification offers **I'm safe** and **Stop**. Detection pauses during the prompt and stays paused after the 30-second countdown until the user responds or ends the session. An acknowledgement suppresses repeat prompts for five minutes.
4. Verify denial of notification permission blocks background start. Verify turning GPS off displays signal loss. Confirm stopping, force-stopping or rebooting does not silently restart monitoring.

Only one mode runs at a time. Start it while the app is visible. A foreground service holds a partial wake lock for up to four hours and can drain battery. Android or the device manufacturer can interrupt it. The app does not ask for all-the-time location or start on boot. Background monitoring is experimental and unsuitable for emergency reliance.

## Rebuild

From `mobile/` use Node 22, JDK 21 and an Android SDK with build tools 37, platform 37, the React Native NDK and CMake. Use a private machine with sufficient space and set ANDROID_HOME and JAVA_HOME. Install packages and run checks before building.

```sh
npm ci
npm run typecheck
npm run lint
npm test
bash scripts/apk.sh
```

The script regenerates native sources through Expo, builds release mode, re-signs with a local test certificate and verifies the APK at `mobile/dist/Kavach.apk`. It disables API environment overrides. Back up the test keystore and password in `~/.kavach-signing` securely, outside Git. The EAS preview profile is a separate optional build route and may use a different signing key.

For independent detector tests with a Kotlin compiler on PATH, run these from `mobile/`.

```sh
kotlinc modules/kavach-monitoring/android/src/main/java/expo/modules/kavachmonitoring/Detection.kt tests/android/DetectionChecks.kt -include-runtime -d /tmp/kavach-check.jar
java -jar /tmp/kavach-check.jar
```
