---
name: android-emulator-verify
description: Verify a ResortStatus Android build on the local emulator over adb (install, cold start, large text, rotation, dark mode, offline, push notification, screenshots for design review) before anything runs on the owner's phone. Use when asked to run, test, screenshot or measure the Android app, before any physical-device pass, and after every release build.
---

# Android emulator verification

Distilled from the RightOn R0-08 harness (`/Users/matheusgoncalves/CODE/GIT/right-on/spikes/r0-08/measure.sh` and its README). Copy patterns from there instead of reinventing them.

## Hard gate (owner rule)

- **Nothing runs on the owner's phone until the exact same build has passed on the emulator.** "Same build" means the same APK/AAB file and the same harness. Any rebuild means re-running the emulator pass first.
- A physical-device pass needs the owner's explicit go-ahead **every time**. Show the emulator results for that exact build when asking.
- The phone is never used for debugging.
- Always pass `-s <serial>` explicitly. Never rely on a single attached device: the owner's phone or a TV streamer may also be connected.

## Environment (verify; don't assume)

```sh
adb devices -l                                   # emulator-5554 expected; note other devices
~/Library/Android/sdk/emulator/emulator -list-avds   # e.g. Medium_Phone_API_37.0
/usr/libexec/java_home -V                        # Expo builds with Android Studio's bundled JBR
```

Start the AVD if none is running: `~/Library/Android/sdk/emulator/emulator -avd <name> -no-snapshot-save &`. Stop it with `adb -s emulator-5554 emu kill`.

Expo release build (from right-on R0-08):
`npx expo prebuild --platform android --no-install && cd android && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew assembleRelease`

## Procedure

1. **Record the settings you'll touch, and restore them on exit**, including Ctrl-C. Use `trap restore EXIT` and treat the value `null` as "delete the setting". Settings: `system font_scale`, `system accelerometer_rotation`, `system user_rotation`, night mode (`cmd uimode night`), airplane mode.
2. **Install clean.** `adb -s $S uninstall $PKG; adb -s $S install -r $APK`. Resolve the activity with `cmd package resolve-activity --brief $PKG`.
3. **Cold start ×5.** `am force-stop`, then `am start -W -n $PKG/$ACTIVITY`, and take `TotalTime` (first frame). If the app logs a ready marker (for example `RESORTSTATUS_PROBE {"check":"boot"}` via `console.log` → logcat `ReactNativeJS`), compute content-ready from logcat epoch timestamps. Report the median.
4. **Screenshots for design review**, stored locally only (gitignored): `adb -s $S exec-out screencap -p > evidence-local/<label>/<screen>.png`. Capture the home, resort detail and forecast screens in light and dark modes. Feed them to Impeccable `critique`/`audit`.
5. **Large text.** `settings put system font_scale 2.0`, then screenshot. Primary controls and forecast numbers must not clip (WCAG 2.2 AA). Font-scale changes recreate the activity, so state must survive.
6. **Rotation and split screen.** Disable auto-rotate, then set `user_rotation 1` and screenshot; then `0`. No state loss.
7. **Dark mode.** `cmd uimode night yes`, then screenshot; `night no`. **The locked forecast heat colors (D9) must render identically in both modes.** Sample pixels at cell centres against `docs/website/assets/forecast-heat-reference.json`.
8. **Offline (emulator only, never the phone).** `cmd connectivity airplane-mode enable`, relaunch, and confirm the cached snapshot shows with a "last updated" stamp and no crash. Then `disable`.
9. **Push notification.** Grant `POST_NOTIFICATIONS` with `pm grant $PKG android.permission.POST_NOTIFICATIONS`. Trigger a test push through the server's dev endpoint or Expo's push tool with a per-run mark. Background the app and `am kill` it, then check `cmd notification list | grep "|$PKG|"` for the mark. **Keys only: never dump notification content.**
10. **Logcat errors.** `adb -s $S logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*(Error|Warning)"`; zero fatal is required.
11. **Memory.** `dumpsys meminfo $PKG` → TOTAL PSS after 20 s steady state.
12. **Uninstall** at the end unless the owner wants the build kept.

## Gotchas learned in right-on

- Release WebViews expose no accessibility tree to `uiautomator`. RN views do, so `uiautomator dump` + tap-by-text works for native screens.
- Inexact alarms and notifications fire about 10 s late without `SCHEDULE_EXACT_ALARM`. Don't rely on exact timing.
- Emulator WebView and Chrome versions lag the owner's phone. Record both versions when comparing web-build results.
- APK sizes: compare per-device sizes with bundletool, not universal and arm64-only builds against each other.

## Report

Write `results/<label>.json` (or a markdown table) with: device model and SDK, APK size, cold start median, PSS, and pass/fail per check with evidence paths. Say plainly which checks were skipped and why. Never claim a pass you didn't observe.
