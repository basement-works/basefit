import os from 'node:os'
import path from 'node:path'
import type { StorageKind, StorageReport, StorageSegment } from '../shared/types'
import { readDir, sizeOf } from './fsutil'
import { remember, type Part } from './changes'
import { listDrives } from './system'
import { ps, psJson } from './shell'

const cache = new Map<string, StorageReport>()
const measuredAt = new Map<string, number>()
/** A finished report is reused for this long, or until something is cleaned. */
const FRESH = 10 * 60_000
let running: { drive: string; abort: AbortController; emit: (r: StorageReport) => void } | null = null

export const forgetStorage = () => measuredAt.clear()

/** For the daily background look: never interrupts a measurement someone is watching. */
export async function analyzeQuietly(letter: string) {
  if (!running) await analyzeDrive(letter, () => {}, true)
}

const WHY: Record<string, { label: string; kind: StorageKind; why: string; action?: StorageSegment['action'] }> = {
  windows: { label: 'Windows', kind: 'system', why: 'System files, drivers and update backups.', action: { view: 'clean', label: 'Clean up' } },
  apps: { label: 'Installed apps', kind: 'apps', why: 'Programs installed for everyone on this PC.', action: { view: 'apps', label: 'Review' } },
  programdata: { label: 'Shared app data', kind: 'appdata', why: 'Launchers, antivirus definitions and package caches.', action: { view: 'lens', label: 'Explore' } },
  appdata: { label: 'App data & caches', kind: 'appdata', why: 'Browser, chat and dev-tool caches and settings.', action: { view: 'clean', label: 'Clean' } },
  documents: { label: 'Documents & desktop', kind: 'documents', why: 'Your own files — never removed automatically.', action: { view: 'lens', label: 'Explore' } },
  media: { label: 'Photos, videos & music', kind: 'media', why: 'Media libraries; old ones can move to an external drive.', action: { view: 'lens', label: 'Explore' } },
  downloads: { label: 'Downloads', kind: 'downloads', why: 'Installers and archives that already did their job.', action: { view: 'lens', label: 'Explore' } },
  developer: { label: 'Developer tools', kind: 'developer', why: 'SDKs, toolchains and package caches.', action: { view: 'projects', label: 'Find junk' } },
  personal: { label: 'Other personal files', kind: 'documents', why: 'Everything else in your user folder.', action: { view: 'lens', label: 'Explore' } },
  swap: { label: 'Page & hibernation files', kind: 'swap', why: 'Virtual memory and the hibernation image, managed by Windows.' },
  bin: { label: 'Recycle Bin', kind: 'bin', why: 'Deleted files that still take up space.', action: { view: 'clean', label: 'Empty' } },
  other: { label: 'System-protected & other', kind: 'other', why: 'Restore points, other accounts and protected files.' }
}

const DEV_DIRS = /^(\.gradle|\.m2|\.cargo|\.rustup|\.npm|\.bun|\.nuget|\.android|\.cache|\.vscode|\.cursor|\.docker|\.conda|anaconda3|miniconda3|go|scoop|\.pyenv|\.nvm|\.deno|\.dotnet|\.composer|\.local)$/i
const MEDIA = /^(Pictures|Videos|Music)$/i
const DOCS = /^(Documents|Desktop|OneDrive.*)$/i

function classifyUserChild(name: string): string {
  if (/^AppData$/i.test(name)) return 'appdata'
  if (/^Downloads$/i.test(name)) return 'downloads'
  if (MEDIA.test(name)) return 'media'
  if (DOCS.test(name)) return 'documents'
  if (DEV_DIRS.test(name)) return 'developer'
  return 'personal'
}

async function swapFiles(root: string): Promise<{ bytes: number; paths: string[] }> {
  const rows = await psJson<{ FullName: string; Length: number }>(
    `Get-ChildItem -LiteralPath '${root}' -Force -File -ErrorAction SilentlyContinue | Where-Object Name -match '^(pagefile|hiberfil|swapfile)\\.sys$' | Select-Object FullName,Length`
  )
  return { bytes: rows.reduce((s, r) => s + (r.Length || 0), 0), paths: rows.map((r) => r.FullName) }
}

async function recycleBytes(): Promise<number> {
  const out = await ps(`$s=(New-Object -ComObject Shell.Application).NameSpace(10); $b=0; foreach($x in @($s.Items())){ $b += [int64]$x.ExtendedProperty('Size') }; $b`, 20_000)
  return Number(out.trim()) || 0
}

export async function analyzeDrive(letter: string, emit: (r: StorageReport) => void, refresh = false): Promise<StorageReport> {
  const drive = letter.replace(/[\\/]+$/, '').toUpperCase()
  const cached = cache.get(drive)
  if (cached && !refresh) {
    if (running?.drive === drive) {
      running.emit = emit
      return cached
    }
    if (cached.done && Date.now() - (measuredAt.get(drive) ?? 0) < FRESH) return cached
  }

  running?.abort.abort()
  const abort = new AbortController()
  const job = (running = { drive, abort, emit })
  const parts: Part[] = []

  const info = (await listDrives()).find((d) => d.letter.toUpperCase() === drive)
  const root = drive + '\\'
  const report: StorageReport = { drive, total: info?.total ?? 0, free: info?.free ?? 0, segments: [], done: false }
  cache.set(drive, report)

  const segs = new Map<string, StorageSegment>()
  const seg = (key: string, override?: Partial<StorageSegment>): StorageSegment => {
    let s = segs.get(key)
    if (!s) {
      const w = WHY[key] ?? { label: key, kind: 'folder' as StorageKind, why: '' }
      s = { id: key, label: w.label, kind: w.kind, why: w.why, action: w.action, bytes: 0, paths: [], pending: true, ...override }
      segs.set(key, s)
    }
    return s
  }

  let lastEmit = 0
  const publish = (force = false) => {
    const used = report.total - report.free
    const known = [...segs.values()].filter((s) => s.id !== 'other').reduce((a, s) => a + s.bytes, 0)
    const anyPending = [...segs.values()].some((s) => s.pending && s.id !== 'other')
    if (!anyPending) {
      const o = seg('other')
      o.bytes = Math.max(0, used - known)
      o.pending = false
    }
    report.segments = [...segs.values()].filter((s) => s.bytes > 0 || s.pending).sort((a, b) => b.bytes - a.bytes)
    if (force || Date.now() - lastEmit > 250) {
      lastEmit = Date.now()
      job.emit({ ...report, segments: report.segments.map((s) => ({ ...s })) })
    }
  }

  const jobs: Promise<void>[] = []
  const open = new Map<string, number>()
  const measure = (key: string, p: string, override?: Partial<StorageSegment>) => {
    const s = seg(key, override)
    s.paths.push(p)
    open.set(key, (open.get(key) ?? 0) + 1)
    jobs.push(
      sizeOf(p, abort.signal).then((r) => {
        s.bytes += r.bytes
        parts.push({ path: p, area: s.label, bytes: r.bytes })
        const left = (open.get(key) ?? 1) - 1
        open.set(key, left)
        if (left === 0) s.pending = false
        publish()
      })
    )
  }

  const systemDrive = (process.env.SystemDrive ?? 'C:').toUpperCase()
  const home = os.homedir()
  const entries = await readDir(root)

  if (drive === systemDrive) {
    const sw = swapFiles(root).then((r) => {
      const s = seg('swap')
      s.bytes = r.bytes
      s.paths = r.paths
      s.pending = false
      publish()
    })
    const bin = recycleBytes().then((b) => {
      const s = seg('bin')
      s.bytes = b
      s.pending = false
      publish()
    })
    seg('swap')
    seg('bin')
    jobs.push(sw, bin)

    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue
      const full = path.join(root, e.name)
      const n = e.name.toLowerCase()
      if (n === 'windows') measure('windows', full)
      else if (n === 'program files' || n === 'program files (x86)') measure('apps', full)
      else if (n === 'programdata') measure('programdata', full)
      else if (n === 'users') {
        for (const u of await readDir(full)) {
          if (!u.isDirectory() || u.isSymbolicLink()) continue
          const up = path.join(full, u.name)
          if (up.toLowerCase() !== home.toLowerCase()) continue // other accounts aren't readable; they fall into "other"
          for (const c of await readDir(up)) {
            if (c.isSymbolicLink()) continue
            const cp = path.join(up, c.name)
            const key = classifyUserChild(c.name)
            if (key === 'appdata') {
              // Installed-per-user apps live in AppData\Local\Programs; count them as apps.
              for (const a of await readDir(cp)) {
                if (!a.isDirectory() || a.isSymbolicLink()) continue
                const ap = path.join(cp, a.name)
                if (a.name === 'Local') {
                  for (const l of await readDir(ap)) {
                    if (l.isSymbolicLink()) continue
                    measure(l.name === 'Programs' ? 'apps' : 'appdata', path.join(ap, l.name))
                  }
                } else measure('appdata', ap)
              }
            } else measure(key, cp)
          }
        }
      } else if (n === '$recycle.bin' || n === 'system volume information' || n === 'recovery' || n === '$windows.~ws' || n === '$windows.~bt') continue
      else if (n === 'windows.old') measure('windows.old', full, { label: 'Previous Windows (Windows.old)', kind: 'system', why: 'Your previous Windows, kept so you can roll back.', action: { view: 'clean', label: 'Clean' } })
      else measure(`dir:${e.name}`, full, { label: e.name, kind: 'folder', why: 'Top-level folder, usually made by an app or tool.', action: { view: 'lens', label: 'Explore', path: full } })
    }
  } else {
    let looseFiles = 0
    for (const e of entries) {
      if (e.isSymbolicLink()) continue
      const full = path.join(root, e.name)
      const n = e.name.toLowerCase()
      if (n === 'system volume information') continue
      if (n === '$recycle.bin') measure('bin', full)
      else if (e.isDirectory()) measure(`dir:${e.name}`, full, { label: e.name, kind: 'folder', why: '', action: { view: 'lens', label: 'Explore', path: full } })
      else looseFiles++
    }
    if (looseFiles) {
      const files = entries.filter((e) => e.isFile()).map((e) => path.join(root, e.name))
      for (const f of files) measure('files', f, { label: 'Files at top level', kind: 'folder', why: 'Loose files at the root of the drive.', action: { view: 'lens', label: 'Explore', path: root } })
    }
  }

  // Merge small top-level folders so the chart stays readable.
  publish(true)
  await Promise.all(jobs)
  if (abort.signal.aborted) return report
  for (const id of ['swap', 'bin', 'other']) {
    const s = segs.get(id)
    if (s && !parts.some((p) => s.paths.includes(p.path))) parts.push({ path: id, area: s.label, bytes: s.bytes })
  }
  if (report.total) report.changes = await remember(drive, report.total - report.free, parts).catch(() => undefined)
  const small = [...segs.values()].filter((s) => s.id.startsWith('dir:') && s.bytes < Math.max(512 * 1024 ** 2, (report.total - report.free) * 0.015))
  if (small.length > 1) {
    const merged = seg('dir:*', { label: 'Other folders', kind: 'folder', why: 'Smaller top-level folders combined.', action: { view: 'lens', label: 'Explore', path: root }, pending: false })
    for (const s of small) {
      merged.bytes += s.bytes
      merged.paths.push(...s.paths)
      segs.delete(s.id)
    }
  }
  for (const s of segs.values()) s.pending = false
  report.done = true
  measuredAt.set(drive, Date.now())
  publish(true)
  if (running?.abort === abort) running = null
  return report
}
