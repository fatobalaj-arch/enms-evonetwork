# EVO GPS mobile app

This is a separate Capacitor 8 worker app for native background location. It does not replace the existing EVO web application.

## Build locally

Requires Node.js 22+, Android Studio / Android SDK for Android, and macOS + Xcode for iOS.

```sh
cd mobile
npm install
npm run build
npx cap add android
npx cap sync android
node scripts/patch-native-config.mjs
```

On a Mac, repeat with `ios` instead of `android`.

## Background behavior

- Android uses a native foreground location service and native HTTP uploads. It is designed to continue after the worker swipes EVO away from Recents. Android Force Stop, revoked permissions, OEM battery restrictions, or device shutdown can stop it.
- iOS uses Core Location background mode. iOS stops background location when the user force-quits the app; this cannot be bypassed.
- The operating system's location-use indicators and Android foreground notification remain visible.
- The native uploader requests a two-hour minimum interval. The server independently enforces the same interval and accepts records only between 08:00 and 17:00 Kosovo local time.
- On Android, the build patch schedules a native OS alarm for 17:00 in the Europe/Belgrade time zone. When it fires, it clears the persisted native tracking configuration and stops the foreground service, preventing a sticky service restart.
- Android 12+ uses an exact idle-allowed alarm only when the OS grants exact-alarm access; otherwise it falls back to an idle-allowed inexact alarm, which the OS may deliver late. The server still rejects all records outside working hours.
- Workers must explicitly opt in and can stop tracking / revoke consent.

## Not production-ready yet

The Android source patch is committed but has not yet been built or verified on a physical phone. Verify both exact-alarm and fallback behavior on supported Android versions, including reboot/process recreation and the 17:00 stop. Do not distribute this build to workers until build validation and real-device testing are completed.

## Build workflow

GitHub Actions can create an Android debug APK and an iOS simulator build. These are for technical testing, not signed production releases. Android Play distribution and iOS device/TestFlight distribution require release signing and store configuration. iOS distribution requires an Apple Developer account.
