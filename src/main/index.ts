import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import type { HistoryItem, RemoveReply, Settings } from '../shared/types'
import { cancelScan, cleanJunk, scanJunk } from './junk'
import { cancelFinder, findDuplicates, findLarge, trashFound } from './finder'
import { clearBuildCache, devSpace, shrinkDisk } from './devdisks'
import { clearHistory, listHistory, record } from './history'
import { isExcluded, protectedReason } from './guard'
import { moveToBin } from './trash'
import { isWatching, setWatching } from './watch'
import { cancelLens, forget, openFolder } from './lens'
import { cancelProjects, purgeProjects, scanProjects } from './projects'
import { getSettings, listDrives, saveSettings } from './system'
import { forceRemove, isAdmin, run } from './shell'
import { snapshot, scanDrive, cleanDrive } from './devices'
import { androidAppAction, cleanAndroid, connect, disconnect, findAdb, listAndroidApps, pair, resetAdb, scanAndroid } from './devices/adb'
import { apkMeta } from './devices/apk'
import { androidInfo } from './devices/info'
import { analyzeDrive, forgetStorage } from './storage'
import { appDetail, appIcon, appIcons, clearAppCache, forceUninstall, isGone, leftovers, listPcApps, removeLeftovers, resetStoreApp, uninstall } from './apps'
import { cancelDamage, cancelLost, checkDrive, findLost, fixHidden, launchWinfr, listBin, listShadows, repairDamaged, repairWindows, restoreBin, restoreLost, scanDamaged, scanHidden, winfrInstalled } from './recovery'
import { check as checkUpdate, download as downloadUpdate, initUpdater, install as installUpdate, updateState } from './updater'

let win: BrowserWindow | null = null

// Same as --bg and --ink-2 in styles.css, so the window buttons sit on the page's own colour.
const OVERLAY = {
  light: { color: '#fbfaf7', symbolColor: '#2d2d33' },
  dark: { color: '#121215', symbolColor: '#d8d7d3' }
}

function applyOverlay() {
  if (!win) return
  const o = nativeTheme.shouldUseDarkColors ? OVERLAY.dark : OVERLAY.light
  win.setTitleBarOverlay({ ...o, height: 44 })
  win.setBackgroundColor(o.color)
}

function createWindow() {
  const o = nativeTheme.shouldUseDarkColors ? OVERLAY.dark : OVERLAY.light
  win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    title: 'Basefit',
    icon: path.join(app.getAppPath(), 'resources', 'icon.png'),
    show: false,
    backgroundColor: o.color,
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...o, height: 44 },
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.once('ready-to-show', () => win?.show())
  win.on('closed', () => (win = null))
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))
}

/** Brings Basefit to the front, opening its window again if it was closed to the tray. */
function showWindow(view?: 'clean') {
  if (!win) {
    createWindow()
    if (view) win!.webContents.once('did-finish-load', () => setTimeout(() => send('nav:go', view), 300))
    return
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  if (view) send('nav:go', view)
}

/** Every cleanup goes through here: history, totals, and Storage measuring again next time. */
async function done(title: string, bytes: number, items: HistoryItem[] = [], opts?: { bin?: boolean }) {
  forgetStorage()
  await record(title, bytes, items, opts)
}

const send = (channel: string, payload: unknown) => win?.webContents.send(channel, payload)

function registerIpc() {
  ipcMain.handle('update:state', () => updateState())
  ipcMain.handle('update:check', () => checkUpdate())
  ipcMain.handle('update:download', () => downloadUpdate())
  ipcMain.handle('update:install', () => installUpdate())
  ipcMain.handle('sys:info', async () => ({
    isAdmin: await isAdmin(),
    user: os.userInfo().username,
    host: os.hostname(),
    os: `Windows ${os.release()}`
  }))
  ipcMain.handle('sys:drives', () => listDrives())
  ipcMain.handle('sys:reveal', (_e, p: string) => shell.showItemInFolder(p))
  ipcMain.handle('sys:open', (_e, url: string) => (/^https:\/\//.test(url) ? shell.openExternal(url) : undefined))
  ipcMain.handle('sys:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('sys:relaunchAdmin', async () => {
    // The elevated copy must be able to become the one running Basefit.
    app.releaseSingleInstanceLock()
    const args = process.argv.slice(1).filter((a) => a !== '--hidden').map((a) => `'${a.replace(/'/g, "''")}'`).join(',')
    const cmd = `Start-Process -FilePath '${process.execPath.replace(/'/g, "''")}' ${args ? `-ArgumentList ${args}` : ''} -Verb RunAs`
    const r = await run('powershell.exe', ['-NoProfile', '-Command', cmd], 60_000)
    if (r.code === 0) app.quit()
    else app.requestSingleInstanceLock()
    return r.code === 0
  })

  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', async (_e, patch: Partial<Settings>) => {
    // First, so the window buttons never lag behind the page.
    if (patch.theme) {
      nativeTheme.themeSource = patch.theme
      applyOverlay()
    }
    const s = await saveSettings(patch)
    if (patch.adbPath !== undefined) resetAdb()
    if (patch.watch !== undefined) setWatching(patch.watch, showWindow)
    return s
  })

  ipcMain.handle('junk:scan', async () => {
    const s = await getSettings()
    return scanJunk(s.downloadsAgeDays, s.deepClean, (p) => send('junk:progress', p))
  })
  ipcMain.handle('junk:cancel', () => cancelScan())
  ipcMain.handle('junk:clean', async (_e, selection: Record<string, string[]>, opts: { closeApps: boolean }) => {
    const s = await getSettings()
    const r = await cleanJunk(selection, { deep: s.deepClean, closeApps: !!opts?.closeApps }, (p) => send('clean:progress', p))
    await done('Clean up', r.freed, r.breakdown)
    return r
  })

  ipcMain.handle('lens:open', (_e, dir: string) => openFolder(dir, (u) => send('lens:update', u)))
  ipcMain.handle('lens:cancel', () => cancelLens())
  ipcMain.handle('lens:trash', async (_e, p: string): Promise<RemoveReply> => {
    const r = await moveToBin(p)
    if (r.ok) {
      forget(p)
      await done('Moved to Recycle Bin', r.bytes, [{ label: path.basename(p), path: p, bytes: r.bytes }], { bin: true })
    }
    return r
  })
  ipcMain.handle('lens:remove', async (_e, p: string): Promise<RemoveReply> => {
    if (isExcluded(p)) return { ok: false, bytes: 0, reason: 'excluded' }
    if (protectedReason(p, { strict: true })) return { ok: false, bytes: 0, reason: 'protected' }
    // A path picked by hand in Space Lens: the strict guard also keeps everything under Windows.
    const r = await forceRemove([p], { strict: true })
    forget(p)
    if (r.freed) await done('Deleted in Space Lens', r.freed, [{ label: path.basename(p), path: p, bytes: r.freed }])
    return r.failed.length ? { ok: false, bytes: r.freed, reason: 'failed' } : { ok: true, bytes: r.freed }
  })

  ipcMain.handle('finder:large', (_e, dir: string) => findLarge(dir, (p) => send('finder:progress', p)))
  ipcMain.handle('finder:duplicates', (_e, dir: string) => findDuplicates(dir, (p) => send('finder:progress', p)))
  ipcMain.handle('finder:cancel', () => cancelFinder())
  ipcMain.handle('finder:trash', async (_e, mode: 'large' | 'duplicates', paths: string[]) => {
    const r = await trashFound(mode, paths)
    r.moved.forEach((f) => forget(f.path))
    const items = r.moved.map((f) => ({ label: f.name, path: f.path, bytes: f.bytes }))
    if (items.length) await done(mode === 'large' ? 'Large files' : 'Duplicates', r.bytes, items, { bin: true })
    return r
  })

  ipcMain.handle('history:list', () => listHistory())
  ipcMain.handle('history:clear', () => clearHistory())

  ipcMain.handle('dev:space', () => devSpace())
  ipcMain.handle('dev:clearCache', async () => {
    const r = await clearBuildCache()
    if (r.freed) await done('Docker build cache', r.freed)
    return r
  })
  ipcMain.handle('dev:shrink', async (_e, file: string) => {
    const r = await shrinkDisk(file)
    if (r.freed) await done('Shrunk a virtual disk', r.freed, [{ label: path.basename(path.dirname(file)), path: file, bytes: r.freed }])
    return r
  })

  ipcMain.handle('projects:scan', (_e, roots: string[]) => scanProjects(roots, (a) => send('projects:found', a)))
  ipcMain.handle('projects:cancel', () => cancelProjects())
  ipcMain.handle('projects:purge', async (_e, ids: string[]) => {
    const r = await purgeProjects(ids, (done, freed) => send('clean:progress', { done, total: ids.length, label: 'Project artifacts', freed }))
    await done('Projects', r.freed, r.items)
    return r
  })

  ipcMain.handle('devices:snapshot', () => snapshot())
  ipcMain.handle('devices:androidInfo', (_e, serial: string) => androidInfo(serial))
  ipcMain.handle('devices:scanAndroid', async (_e, serial: string) => scanAndroid(serial, (await getSettings()).deepClean))
  ipcMain.handle('devices:cleanAndroid', async (_e, serial: string, selection: Record<string, string[]>) => {
    const r = await cleanAndroid(serial, selection, (done, total, label) => send('clean:progress', { done, total, label, freed: 0 }))
    await done('Android phone', r.freed)
    return r
  })
  ipcMain.handle('devices:scanDrive', (_e, letter: string) => scanDrive(letter))
  ipcMain.handle('devices:cleanDrive', async (_e, letter: string, selection: Record<string, string[]>) => {
    const r = await cleanDrive(letter, selection, (done, total, label) => send('clean:progress', { done, total, label, freed: 0 }))
    await done(`Drive ${letter}`, r.freed, r.items)
    return r
  })
  ipcMain.handle('devices:pair', (_e, hostPort: string, code: string) => pair(hostPort, code))
  ipcMain.handle('devices:connect', (_e, hostPort: string) => connect(hostPort))
  ipcMain.handle('devices:disconnect', (_e, serial: string) => disconnect(serial))

  ipcMain.handle('storage:analyze', (_e, drive: string, refresh?: boolean) => analyzeDrive(drive, (r) => send('storage:update', r), !!refresh))

  ipcMain.handle('apps:list', () => listPcApps())
  ipcMain.handle('apps:icon', (_e, p: string) => appIcon(p))
  ipcMain.handle('apps:icons', (_e, paths: string[]) => appIcons(paths))
  ipcMain.handle('apps:detail', (_e, id: string) => appDetail(id))
  ipcMain.handle('apps:clearCache', async (_e, id: string) => {
    const r = await clearAppCache(id)
    await done('App cache', r.freed)
    return r
  })
  ipcMain.handle('apps:uninstall', (_e, id: string) => uninstall(id))
  ipcMain.handle('apps:force', (_e, id: string) => forceUninstall(id))
  ipcMain.handle('apps:isGone', (_e, id: string) => isGone(id))
  ipcMain.handle('apps:leftovers', (_e, id: string) => leftovers(id))
  ipcMain.handle('apps:removeLeftovers', async (_e, paths: string[]) => {
    const r = await removeLeftovers(paths)
    await done('Uninstall leftovers', r.freed)
    return r
  })
  ipcMain.handle('apps:reset', (_e, id: string) => resetStoreApp(id))
  ipcMain.handle('apps:android', (_e, serial: string, system: boolean) => listAndroidApps(serial, system))
  ipcMain.handle('apps:androidMeta', async (_e, serial: string, pkg: string, version: string) => {
    const bin = await findAdb()
    return bin ? apkMeta(bin, serial, pkg, version).catch(() => ({ label: null, icon: null })) : { label: null, icon: null }
  })
  ipcMain.handle('apps:androidAction', (_e, serial: string, pkg: string, action: 'cache' | 'data' | 'uninstall') => androidAppAction(serial, pkg, action))

  ipcMain.handle('recovery:bin', () => listBin())
  ipcMain.handle('recovery:restoreBin', (_e, ids: string[]) => restoreBin(ids))
  ipcMain.handle('recovery:shadows', () => listShadows())
  ipcMain.handle('recovery:findLost', (_e, folder: string) => findLost(folder, (p) => send('recovery:progress', p)))
  ipcMain.handle('recovery:cancelLost', () => cancelLost())
  ipcMain.handle('recovery:restoreLost', (_e, files: { device: string; rel: string }[], toFolder?: string | null) => restoreLost(files, toFolder))
  ipcMain.handle('recovery:scanDamaged', (_e, folder: string) => scanDamaged(folder, (p) => send('recovery:progress', p)))
  ipcMain.handle('recovery:cancelDamaged', () => cancelDamage())
  ipcMain.handle('recovery:repairDamaged', (_e, items: { path: string; fix: 'rename' | 'patch'; realExt?: string }[]) => repairDamaged(items))
  ipcMain.handle('recovery:checkDrive', (_e, letter: string, mode: 'scan' | 'repair') => checkDrive(letter, mode))
  ipcMain.handle('recovery:scanHidden', (_e, letter: string) => scanHidden(letter))
  ipcMain.handle('recovery:fixHidden', (_e, letter: string, picks: { path: string; action: 'unhide' | 'delete' }[]) => fixHidden(letter, picks))
  ipcMain.handle('recovery:repairWindows', (_e, mode: 'scan' | 'repair') => repairWindows(mode))
  ipcMain.handle('recovery:winfrInstalled', () => winfrInstalled())
  ipcMain.handle('recovery:launchWinfr', (_e, source: string, dest: string, mode: 'regular' | 'extensive', filters: string[]) => launchWinfr(source, dest, mode, filters))
}

// One Basefit at a time: opening it again shows the one in the tray.
const first = app.requestSingleInstanceLock()
if (!first) app.quit()
app.on('second-instance', () => app.isReady() && showWindow())

app.whenReady().then(async () => {
  if (!first) return
  app.setAppUserModelId('app.basefit.desktop')
  const s = await getSettings()
  nativeTheme.themeSource = s.theme
  nativeTheme.on('updated', applyOverlay)
  registerIpc()
  setWatching(s.watch, showWindow)
  if (!(s.watch && process.argv.includes('--hidden'))) createWindow()
  initUpdater((s) => send('update:state', s))
})

app.on('window-all-closed', () => {
  if (!isWatching()) app.quit()
})
