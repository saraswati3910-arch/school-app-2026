# Shree Saraswati School — Windows desktop app

This is a Windows desktop wrapper for the live school web application:

- App URL: https://school-app-2026.onrender.com
- Package version: 1.2.9
- Installer target: Windows 10/11, 64-bit (NSIS setup .exe)

## Important architecture note

The Android APK is not converted into a Windows executable. This desktop app opens the same published web application in a dedicated Electron window. It uses the same Render API and school cloud database. It therefore needs an internet connection.

When the web application is updated on Render, the desktop app receives the updated web features the next time it reloads. The Windows installer itself only needs rebuilding when the desktop shell changes.

## Build locally

From this directory:

```bash
npm install
npm run build:icon
npm run dist
```

The installer is written to `dist/`.

## Windows app icon

The Windows executable, desktop window, installer, and uninstaller use the school app icon. The source artwork is `assets/school-app-icon.svg`; `npm run build:icon` renders a multi-resolution `.ico` file before packaging.

## Windows code signing

The build supports Authenticode signing through a trusted Windows code-signing certificate in PKCS#12/PFX format. Signing is optional until the school has such a certificate; builds remain unsigned when the secrets are absent.

1. Obtain a trusted code-signing certificate from a recognised certificate authority and export it as a password-protected `.pfx`/`.p12` file.
2. Base64-encode that file without line breaks.
3. In GitHub, open the repository **Settings → Secrets and variables → Actions** and create:
   - `WIN_CSC_LINK`: the base64-encoded PFX/P12 file contents.
   - `WIN_CSC_KEY_PASSWORD`: the PFX/P12 password.
4. Re-run the **Build Windows desktop installer** workflow. The workflow passes these secrets to electron-builder; it never prints them or stores them in the repository.

Do not send the private certificate or its password in a chat message or commit either one to source control. A self-signed certificate does not establish a trusted publisher identity and does not remove normal SmartScreen reputation warnings.

## Login

Use the school's normal web/username login. Google sign-in may be subject to Google's restrictions on embedded browser windows; when that happens, use the school's assigned username and password or open the web app in Edge/Chrome.

## Data

Windows updates are downloaded and installed from the app's Check Update button. The silent NSIS update reuses the registered installation directory; it does not require downloading and manually launching a separate setup file for every release.

The desktop shell does not keep a separate school database. School records remain in the same cloud backend used by the APK and website. Keep using the app's normal save/sync process.
