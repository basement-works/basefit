# Basefit

A calm storage cleaner for Windows and the devices you plug into it. Inspired by [Mole](https://github.com/tw93/mole).

- **Overview** – a ring gauge per drive with a health verdict (Healthy / Getting full / Critically full).
- **Storage** – what is using each drive and why: Windows, installed apps, app data & caches, page/hibernation files, developer tools, downloads, media and more, each with a plain-language reason and a shortcut to act on it. Segmented ring + stacked bar, streamed live while measuring.
- **Apps** – every desktop and Microsoft Store app on this PC, or every app on a connected Android phone. See app / data / cache size, clear cache, reset Store apps, clear Android app data, or uninstall. Uninstalls run with administrator rights (one UAC prompt) and are followed by a leftover sweep; **Force remove** handles stubborn apps (stops the app, silent MSI removal, deletes its folder, uninstall entry and shortcuts — with guards against ever deleting system or user root folders).
- **Deep clean** – optional mode: adds Store app caches, Windows web cache, Adobe/Java/Unity caches, Prefetch, all Windows logs, event logs, the Windows component store (DISM) and Windows.old; closes apps that lock their caches, retries files that were in use and flushes DNS. On phones it also clears each app’s cache folder on shared storage.
- **Search everywhere** – every page has a search field (Ctrl+F).

- **Clean up** – temp files, crash dumps, thumbnail/shader caches, Windows Update leftovers, Recycle Bin, browser caches (per profile, never history or passwords), app caches (Discord, Slack, Teams, VS Code, Spotify, Steam…), developer caches (npm, pnpm, Bun, pip/uv, Composer, NuGet, Go, Cargo, Gradle), old installers and iPhone backups.
- **Space Lens** – browse any drive or folder sorted by size; reveal it or delete it permanently.
- **Projects** – find `node_modules`, `vendor`, `target`, `.next`, `build`, `__pycache__`… only next to the manifest that can rebuild them. Projects touched this week stay unchecked.
- **Devices**
  - Android over USB or Wi‑Fi (ADB): app caches (`pm trim-caches`), gallery thumbnails, `LOST.DIR`, viewed WhatsApp statuses, old APKs, gallery trash. Built-in Wireless debugging pairing.
  - USB drives and SD cards: macOS metadata, `Thumbs.db`, Office lock files, `FOUND.000`, drive Recycle Bin.
  - iPhone, MTP-only phones and Bluetooth devices are detected and Basefit explains what is and isn't possible.

## Safety

Nothing is removed without a review and confirmation step. Everything Basefit removes — on the PC and on phones — is **deleted permanently**; nothing goes to the Recycle Bin. Files in use are skipped and reported (Deep clean closes the apps holding them and retries). System folders need administrator rights – use **Elevate** in the sidebar.

## Develop

```bash
npm install
npm run dev        # hot-reloading app
npm run typecheck
npm run dist       # Windows installer in dist/
```

Android cleaning needs [platform-tools](https://developer.android.com/tools/releases/platform-tools) (adb) on PATH, in the Android SDK, or set in Settings.

Stack: Electron, React, TypeScript, Tailwind CSS v4, electron-vite.

## Design notes

- Ranked colours: in Space Lens, Storage, Clean up and Apps the biggest consumer is red, then orange, amber, lime, green, teal, blue, indigo, violet, pink.
- While anything is being deleted, a full-window overlay blocks the app and shows a line-art "sweep" animation with live progress.
- Instant rendering: Storage reports, Space Lens folders and app lists render from the last known result, then refresh in the background.
- Preview the cleaning overlay without touching files: open the app with `#preview-cleaning` in the URL.
