<p align="center">
  <img src="docs/banner.jpg" alt="Basefit — storage, kept healthy" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/basement-works/basefit/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/basement-works/basefit?style=flat-square&color=c96442&label=release" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-3d3d3a?style=flat-square" />
  <img alt="Android" src="https://img.shields.io/badge/devices-Android%20%C2%B7%20USB%20%C2%B7%20SD-3d3d3a?style=flat-square" />
  <img alt="Built with Electron" src="https://img.shields.io/badge/built%20with-Electron-3d3d3a?style=flat-square" />
</p>

<p align="center">
  <b>Basefit</b> shows what’s filling your drives and why, then cleans it — on your PC and on the phones,<br />
  USB drives and SD cards you plug in. Calm by design: you review everything before anything is removed.
</p>

<p align="center">
  <a href="https://github.com/basement-works/basefit/releases/latest"><b>Download for Windows</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#safety">Safety</a> ·
  <a href="#development">Development</a>
</p>

<br />

<p align="center">
  <img src="docs/screenshot.jpg" alt="Basefit Storage view: what is using the drive and why" width="92%" />
</p>

## Features

| | |
|---|---|
| **Overview** | Every drive at a glance with a health verdict — and Bit, a tiny mascot who smiles when there’s room and sweats when a drive is nearly full. |
| **Storage** | What’s using each drive and *why*: Windows, apps, app data & caches, page files, developer tools, downloads, media. Each row links to the fix. |
| **Clean up** | Temp files, crash dumps, shader & thumbnail caches, update leftovers, browser caches (per profile — never history or passwords), app and developer caches. |
| **Deep clean** | Opt-in: Store app caches, Prefetch, Windows logs, event logs, the component store (DISM) and Windows.old. Closes apps that lock their caches and retries. |
| **Apps** | Desktop, Store and phone apps with real icons and sizes. Clear caches, or uninstall with administrator rights and sweep up leftovers. **Force remove** for stubborn apps. |
| **Space Lens** | Browse any folder sorted by size, colour-ranked so the biggest stands out. |
| **Projects** | Reclaims `node_modules`, `vendor`, `target`, `.next`, `build` and friends — only next to the manifest that can rebuild them. |
| **Devices** | Android over USB or Wi‑Fi: phone details (chip, RAM, storage, battery), per-app cache breakdown, gallery thumbnails, old APKs. USB drives and SD cards too. |
| **Updates** | Checks quietly, updates in place with one click, keeps your settings. |

Every page has search (<kbd>Ctrl</kbd> <kbd>F</kbd>), and a 30-second tour walks first-time users through it all.

## Install

1. Download **Basefit-Setup.exe** from the [latest release](https://github.com/basement-works/basefit/releases/latest).
2. Run it and pick where to install. Basefit opens when setup finishes.
3. To clean an Android phone, turn on **USB debugging** (or Wireless debugging) and install Google’s [platform-tools](https://developer.android.com/tools/releases/platform-tools).

Basefit updates itself afterwards — look for **Update** in the sidebar.

## Safety

- **Review first, always.** Scans only read. Nothing is removed until you confirm a list you can inspect item by item.
- **Deletes permanently.** What you confirm doesn’t go to the Recycle Bin — on the PC or the phone.
- **Personal files are never in a scan.** Old installers and iPhone backups are listed separately and off by default.
- **Files in use are skipped and reported**, never forced (Deep clean asks apps to close first).
- **Guard rails on uninstall.** Force remove refuses to touch system folders, Program Files roots or your user folders.
- **Honest about limits.** Where Android or iOS doesn’t allow something (per-app cache clearing before Android 14, any iPhone storage), Basefit says so instead of pretending.

## Development

```bash
npm install
npm run dev          # hot-reloading app
npm run typecheck
npm run dist         # Windows installer in dist/ (no publish)
```

Stack: Electron · React · TypeScript · Tailwind CSS v4 · electron-vite · electron-updater. Type: Plus Jakarta Sans.

### Releasing

Releases are published to GitHub Releases, where installed copies pick them up.

```powershell
# bump "version" in package.json, then:
$env:GH_TOKEN = "<token with repo access>"
npm run release
```

To test updates locally, serve a folder containing `latest.yml` and the installer, then start the app with `BASEFIT_UPDATE_URL=http://127.0.0.1:8765`. In this mode updates never install on quit.

### Design previews

Open the app with `#preview-cleaning` or `#preview-mascot` in the URL to see the cleaning overlay or all of Bit’s moods without touching any files.

---

<p align="center"><sub>Basefit is made by <b>Basement Works</b>. Inspired by <a href="https://github.com/tw93/mole">Mole</a>.</sub></p>
