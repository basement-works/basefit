/**
 * In-app updates via electron-updater. Nothing downloads on its own: Basefit checks quietly,
 * shows "Update now", streams download progress, then restarts into the new version.
 */
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import type { UpdateState } from '../shared/types'

let state: UpdateState = { status: app.isPackaged ? 'idle' : 'unsupported', current: app.getVersion() }
let emit: (s: UpdateState) => void = () => {}
let timer: ReturnType<typeof setInterval> | null = null

function set(patch: Partial<UpdateState>) {
  state = { ...state, ...patch }
  emit(state)
}

const notesOf = (info: UpdateInfo) =>
  typeof info.releaseNotes === 'string'
    ? info.releaseNotes.replace(/<[^>]+>/g, '').trim()
    : Array.isArray(info.releaseNotes)
      ? info.releaseNotes.map((n) => (n.note ?? '').replace(/<[^>]+>/g, '')).join('\n').trim()
      : undefined

export function initUpdater(onChange: (s: UpdateState) => void) {
  emit = onChange
  // Test/staging override: point at any static folder that holds latest.yml + the installer.
  const testUrl = process.env.BASEFIT_UPDATE_URL
  if (testUrl) {
    // Installed builds ship app-update.yml; for a test feed we write the equivalent ourselves.
    const cfg = path.join(app.getPath('userData'), 'test-app-update.yml')
    fs.writeFileSync(cfg, `provider: generic\nurl: ${testUrl}\nupdaterCacheDirName: basefit-updater\n`)
    autoUpdater.forceDevUpdateConfig = true
    autoUpdater.updateConfigPath = cfg
    state = { ...state, status: 'idle' }
  }
  if (state.status === 'unsupported') return

  autoUpdater.autoDownload = false
  // In real installs a downloaded update also applies on quit. Never with a test feed:
  // that would install the test build onto the developer's machine.
  autoUpdater.autoInstallOnAppQuit = !testUrl
  autoUpdater.allowPrerelease = false

  autoUpdater.on('checking-for-update', () => set({ status: 'checking', error: undefined }))
  autoUpdater.on('update-available', (info: UpdateInfo) =>
    set({ status: 'available', version: info.version, notes: notesOf(info), releaseDate: info.releaseDate, checkedAt: Date.now() })
  )
  autoUpdater.on('update-not-available', () => set({ status: 'not-available', version: undefined, checkedAt: Date.now() }))
  autoUpdater.on('download-progress', (p: ProgressInfo) =>
    set({ status: 'downloading', progress: { percent: p.percent, transferred: p.transferred, total: p.total, bytesPerSecond: p.bytesPerSecond } })
  )
  autoUpdater.on('update-downloaded', (info: UpdateInfo) => set({ status: 'downloaded', version: info.version, progress: undefined }))
  autoUpdater.on('error', (err: Error) => set({ status: 'error', error: friendly(err) }))

  // First check shortly after launch, then every 6 hours.
  setTimeout(() => void check(), 8_000)
  timer = setInterval(() => void check(), 6 * 3600_000)
}

function friendly(err: Error): string {
  const m = err?.message ?? String(err)
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|net::|getaddrinfo/i.test(m)) return 'You’re offline or the update server can’t be reached.'
  if (/404|Cannot find latest/i.test(m)) return 'No published release was found yet.'
  if (/sha512 checksum mismatch/i.test(m)) return 'The download was corrupted. Try again.'
  return m.split('\n')[0].slice(0, 160)
}

export function updateState(): UpdateState {
  return state
}

export async function check(): Promise<UpdateState> {
  if (state.status === 'unsupported' || state.status === 'downloading' || state.status === 'downloaded') return state
  try {
    await autoUpdater.checkForUpdates()
  } catch (e) {
    set({ status: 'error', error: friendly(e as Error) })
  }
  return state
}

export async function download(): Promise<UpdateState> {
  if (state.status !== 'available' && state.status !== 'error') return state
  set({ status: 'downloading', progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 } })
  try {
    await autoUpdater.downloadUpdate()
  } catch (e) {
    set({ status: 'error', error: friendly(e as Error) })
  }
  return state
}

/** Quits, runs the new installer silently and reopens Basefit. */
export function install() {
  if (state.status !== 'downloaded') return
  if (timer) clearInterval(timer)
  setImmediate(() => autoUpdater.quitAndInstall(true, true))
}
