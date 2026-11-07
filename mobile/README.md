# EVO GPS mobile shell

This is a separate Capacitor 8 app for worker GPS sharing. It does not replace the existing EVO web application.

## Configure

Create a `.env` file from `.env.example` if the API domain or Supabase public settings differ.

```sh
cd mobile
npm install
npm run build
npx cap add android
npx cap add ios
npx cap sync
```

Open native projects with Android Studio / Xcode and complete platform permission review before signing.

## Background behavior

- Android uses the native foreground location service and native HTTP uploads. The service is designed to continue when the user swipes EVO away from Recents. Android Force Stop, revoked permissions, OEM battery restrictions, or device shutdown can stop it.
- iOS uses Core Location background mode. iOS stops background location when the user force-quits the app; this cannot be bypassed.
- The operating system's location-use indicators and Android foreground notification remain visible.
- The native uploader requests a two-hour minimum interval. The server independently enforces the same interval and accepts records only between 08:00 and 17:00 Kosovo local time.
- The worker must explicitly opt in and can stop tracking / revoke consent in EVO.

## Build prerequisites

Android builds require Android Studio / Android SDK. iOS builds require macOS, Xcode, signing, and Apple distribution credentials. No native binary is produced by this source-only commit.
