import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { app, Menu, nativeImage, Notification, powerMonitor, Tray } from 'electron'
import { JsonFile } from './jsonfile'
import { analyzeQuietly } from './storage'
import { listDrives } from './system'

const GB = 1024 ** 3
const CHECK_EVERY = 10 * 60_000
const REMIND_AFTER = 7 * 864e5

export interface Warned {
  at: number
  /** Set once the drive has had room again, so the next time counts as new. */
  recovered: boolean
}

/** Low means under 5% or under 5 GB, whichever comes first (small drives only by share). */
export const isLow = (free: number, total: number) => total > 0 && (free / total < 0.05 || (total > 64 * GB && free < 5 * GB))
const hasRoom = (free: number, total: number) => free / total > 0.08 && (total <= 64 * GB || free > 8 * GB)

/** One quiet word per drive: again only after it recovered, or a week later. */
export function nextWarning(free: number, total: number, last: Warned | undefined, now: number): { warn: boolean; state: Warned | undefined } {
  if (isLow(free, total)) {
    if (!last || last.recovered || now - last.at > REMIND_AFTER) return { warn: true, state: { at: now, recovered: false } }
    return { warn: false, state: last }
  }
  return { warn: false, state: last && hasRoom(free, total) ? { ...last, recovered: true } : last }
}

const store = new JsonFile<{ warned: Record<string, Warned>; measuredAt: number }>('watch.json', () => ({ warned: {}, measuredAt: 0 }))
const size = (n: number) => (n >= GB ? `${(n / GB).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`)

let tray: Tray | null = null
let timer: ReturnType<typeof setInterval> | null = null
let letters: string[] = []
let open: (view?: 'clean') => void = () => {}
/** Notifications are dropped (and their clicks lost) once garbage collected. */
const shown = new Set<Notification>()

function menu(drives: { letter: string; free: number }[]) {
  tray?.setToolTip(drives.length ? `Basefit · ${drives.map((d) => `${d.letter} ${size(d.free)} free`).join(' · ')}`.slice(0, 127) : 'Basefit')
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      ...drives.map((d) => ({ label: `${d.letter}  ${size(d.free)} free`, enabled: false })),
      { type: 'separator' as const },
      { label: 'Open Basefit', click: () => open() },
      { label: 'Clean up…', click: () => open('clean') },
      { type: 'separator' as const },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
}

async function check() {
  if (!letters.length) letters = (await listDrives()).filter((d) => d.kind === 'fixed').map((d) => d.letter)
  const now: { letter: string; free: number; total: number }[] = []
  for (const letter of letters) {
    const s = await fsp.statfs(letter + '\\').catch(() => null)
    if (s) now.push({ letter, free: s.bavail * s.bsize, total: s.blocks * s.bsize })
  }
  if (!tray) return
  menu(now)
  const { warned, measuredAt } = await store.get()
  const next = { ...warned }
  for (const d of now) {
    const r = nextWarning(d.free, d.total, warned[d.letter], Date.now())
    if (r.state) next[d.letter] = r.state
    if (r.warn && Notification.isSupported()) {
      const n = new Notification({ title: `${d.letter} is almost full`, body: `${size(d.free)} left. See what can be cleared.` })
      shown.add(n)
      n.on('click', () => {
        shown.delete(n)
        open('clean')
      })
      n.on('close', () => shown.delete(n))
      n.show()
    }
  }
  if (JSON.stringify(next) !== JSON.stringify(warned)) await store.update((s) => ({ ...s, warned: next }))

  // Once a day, while nobody is using the PC, note how big things are so Storage can say what changed.
  if (Date.now() - measuredAt > 20 * 3600_000 && powerMonitor.getSystemIdleTime() > 300 && !powerMonitor.isOnBatteryPower()) {
    await store.update((s) => ({ ...s, measuredAt: Date.now() }))
    for (const l of letters) await analyzeQuietly(l)
  }
}

const safeCheck = () => void check().catch((e) => console.warn('[basefit] drive check failed:', e))

export const isWatching = () => !!tray

export function setWatching(on: boolean, onOpen: typeof open) {
  open = onOpen
  // Only an installed Basefit starts with Windows; a dev build would register itself.
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] })
  if (on === !!tray) return
  if (on) {
    tray = new Tray(nativeImage.createFromPath(path.join(app.getAppPath(), 'resources', 'icon-256.png')).resize({ width: 32, height: 32, quality: 'best' }))
    tray.on('click', () => open())
    menu([])
    letters = []
    safeCheck()
    timer = setInterval(safeCheck, CHECK_EVERY)
  } else {
    if (timer) clearInterval(timer)
    timer = null
    tray?.destroy()
    tray = null
  }
}
