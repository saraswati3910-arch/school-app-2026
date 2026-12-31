# Unified platform release

The canonical release version is recorded in `release.json`. The root package,
Expo app config, and Electron desktop package must all match it.

## Before preparing a release

1. Update `release.json` with the next semantic version and increment
   `androidVersionCode`.
2. Copy that version into root `package.json`, `app.config.ts` and
   `desktop/package.json`.
3. Run `pnpm check:release`, then the full type-check, tests and production
   builds.
4. Build a new installable Android APK with `pnpm android:release-apk` (EAS `preview` profile, already mapped to the `production` OTA channel). Because Expo uses
   `runtimeVersion: { policy: "appVersion" }`, changing the app version creates
   a new runtime. Existing APKs on the previous runtime cannot receive this
   release's OTA bundle until the new native APK is installed.
5. Publish OTA JavaScript updates only to the matching EAS `production`
   runtime after compatibility checks. OTA cannot replace native modules,
   permissions, app icons, or other native changes.
6. Deploy the same source revision to Render for Web and API. Windows opens
   that same web app, so web features update on reload; rebuild the Windows
   installer only when the Electron shell changes. Windows updater releases
   must use the matching version and GitHub Release feed.
7. Verify Android, Web, and Windows against the same release before announcing
   it. Do not run database migrations against production until separately
   reviewed and backed up.

## Current prepared version

- App/Web/Windows semantic version: `1.2.10`
- Android versionCode: `7`
- OTA channel: `production`

This change only aligns release metadata and adds a guard check. It does not
publish an OTA update, build or distribute an APK/EXE, deploy Render, or change
production data.
