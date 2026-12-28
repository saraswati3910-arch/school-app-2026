# Shree Saraswati School — Windows desktop app

This is a Windows desktop wrapper for the live school web application:

- App URL: https://school-app-2026.onrender.com
- Package version: 1.2.8
- Installer target: Windows 10/11, 64-bit (NSIS setup .exe)

## Important architecture note

The Android APK is not converted into a Windows executable. This desktop app opens the same published web application in a dedicated Electron window. It uses the same Render API and school cloud database. It therefore needs an internet connection.

When the web application is updated on Render, the desktop app receives the updated web features the next time it reloads. The Windows installer itself only needs rebuilding when the desktop shell changes.

## Build locally

From this directory:

```bash
npm install
npm run dist
```

The installer is written to `dist/`.

## Login

Use the school's normal web/username login. Google sign-in may be subject to Google's restrictions on embedded browser windows; when that happens, use the school's assigned username and password or open the web app in Edge/Chrome.

## Data

Windows updates are downloaded and installed from the app's Check Update button. The silent NSIS update reuses the registered installation directory; it does not require downloading and manually launching a separate setup file for every release.

The desktop shell does not keep a separate school database. School records remain in the same cloud backend used by the APK and website. Keep using the app's normal save/sync process.
