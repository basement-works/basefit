<p align="center">
  <img src="docs/banner.jpg" alt="Basefit" width="100%" />
</p>

**Basefit shows what's filling your drives and helps you clear it.** It works on Windows 10 and 11, and on the Android phones, USB drives and SD cards you plug in.

<p align="center">
  <img src="docs/screenshot.jpg" alt="The Storage page, listing what uses the most space on a drive" width="92%" />
</p>

## What it does

- **Storage** lists what takes up each drive, and what grew since last week.
- **Clean up** finds caches, logs, temp files and update leftovers.
- **Apps** uninstalls programs along with the files they leave behind.
- **Space Lens** sorts any folder by size, and finds large files and duplicates.
- **Projects** clears `node_modules`, build folders and other things you can reinstall. If you use Docker or WSL, it can shrink their disks too.
- **Devices** cleans Android phones, USB drives and SD cards.
- **Recovery** (beta) restores deleted files and repairs damaged ones.

Turn on **Watch my drives** in Settings and Basefit will tell you before a drive fills up.

## What it won't do

- Remove anything before you confirm it.
- Delete Windows, your user folders, or any folder on your **Never touch** list.
- Remove every copy when you clear duplicates. One always stays.
- Clear your browser history or saved passwords.

Space Lens uses the Recycle Bin. Most other cleaning is permanent, so check the list first. **History**, on the Overview page, shows what was removed.

## Install

There is no public release yet. To build the installer you need Node.js 24 on Windows:

```bash
npm install
npm run dist
```

The installer ends up in `dist/`.

To clean an Android phone, turn on USB debugging and install Google's [platform-tools](https://developer.android.com/tools/releases/platform-tools).

## Development

```bash
npm run dev         # run the app with hot reload
npm run typecheck
npm test            # unit tests, mostly about what must never be deleted
npm run test:e2e    # opens the real app on sample files
```

The app is Electron, React and TypeScript. The website is in [`web/`](web) and uses pnpm. GitHub Actions runs every check on each push to `main` and each pull request.

<details>
<summary>Releasing</summary>

Bump `version` in `package.json`, then:

```powershell
$env:GH_TOKEN = "<token with repo access>"
npm run release
```

This publishes to GitHub Releases, where installed copies look for updates. To test an update locally, serve a folder with `latest.yml` and the installer, and start the app with `BASEFIT_UPDATE_URL=http://127.0.0.1:8765`.

</details>

---

Made by Basement Works. Inspired by [Mole](https://github.com/tw93/mole).
