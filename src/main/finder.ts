import path from 'node:path'
import { createHash } from 'node:crypto'
import { createReadStream, promises as fsp } from 'node:fs'
import type { DuplicateGroup, FinderProgress, FoundFile, TrashResult } from '../shared/types'
import { isExcluded } from './guard'
import { readDir } from './fsutil'
import { moveToBin } from './trash'

export const LARGE = 100 * 1024 ** 2
export const DUPLICATE_MIN = 1024 ** 2
const MAX_LARGE = 200
const MAX_GROUPS = 200

// Your own files only: what apps and Windows keep for themselves is left out.
const SKIP_AT_ROOT = new Set(['windows', 'windows.old', 'program files', 'program files (x86)', 'programdata', 'recovery', 'perflogs', 'msocache', 'config.msi', 'windowsapps', 'xboxgames'])
const SKIP_ANYWHERE = new Set(['appdata', 'node_modules', 'steamapps', 'system volume information'])
const SKIP_DUPLICATE = /\.(dll|sys|pak|node|pdb|lib|so)$/i

export const skipDir = (parent: string, name: string) => {
  const n = name.toLowerCase()
  return n.startsWith('.') || n.startsWith('$') || SKIP_ANYWHERE.has(n) || (path.dirname(parent) === parent && SKIP_AT_ROOT.has(n))
}

let controller: AbortController | null = null
/** What the last scan of each kind offered; only these can be moved to the bin. */
const offered = { large: new Map<string, FoundFile>(), duplicates: new Map<string, FoundFile>() }
let groups: DuplicateGroup[] = []

export const cancelFinder = () => controller?.abort()

async function walk(root: string, min: number, signal: AbortSignal, onFile: (f: FoundFile) => void, tick: (dir: string) => void) {
  const stack = [root]
  let busy = 0
  await new Promise<void>((resolve) => {
    const next = () => {
      if (!busy && (!stack.length || signal.aborted)) return resolve()
      while (busy < 16 && stack.length && !signal.aborted) {
        const dir = stack.pop()!
        busy++
        visit(dir).finally(() => {
          busy--
          next()
        })
      }
    }
    const visit = async (dir: string) => {
      tick(dir)
      for (const e of await readDir(dir)) {
        if (signal.aborted) return
        if (e.isSymbolicLink()) continue
        const full = path.join(dir, e.name)
        if (e.isDirectory()) {
          if (!skipDir(dir, e.name) && !isExcluded(full)) stack.push(full)
        } else if (e.isFile()) {
          const st = await fsp.lstat(full).catch(() => null)
          // No blocks on disk: an online-only OneDrive file. Reading it would download it, removing it frees nothing.
          if (!st || st.size < min || st.blocks === 0 || isExcluded(full)) continue
          onFile({ path: full, name: e.name, dir, bytes: st.size, modified: st.mtimeMs })
        }
      }
    }
    next()
  })
}

function start(emit: (p: FinderProgress) => void, mode: FinderProgress['mode']) {
  controller?.abort()
  const mine = (controller = new AbortController())
  let last = 0
  const p: FinderProgress = { mode, found: 0, bytes: 0, current: '' }
  return {
    signal: mine.signal,
    p,
    tick: (current: string) => {
      p.current = current
      if (Date.now() - last < 120) return
      last = Date.now()
      emit({ ...p })
    }
  }
}

export async function findLarge(root: string, emit: (p: FinderProgress) => void): Promise<FoundFile[]> {
  const { signal, p, tick } = start(emit, 'large')
  const found: FoundFile[] = []
  await walk(root, LARGE, signal, (f) => {
    found.push(f)
    p.found++
    p.bytes += f.bytes
  }, tick)
  const top = found.sort((a, b) => b.bytes - a.bytes).slice(0, MAX_LARGE)
  offered.large = new Map(top.map((f) => [f.path, f]))
  return top
}

const EDGE = 64 * 1024

async function edges(f: FoundFile): Promise<string | null> {
  const h = await fsp.open(f.path, 'r').catch(() => null)
  if (!h) return null
  try {
    const hash = createHash('sha256')
    const buf = Buffer.alloc(EDGE)
    for (const at of [0, Math.max(0, f.bytes - EDGE)]) {
      const { bytesRead } = await h.read(buf, 0, EDGE, at)
      hash.update(buf.subarray(0, bytesRead))
    }
    return hash.digest('hex')
  } catch {
    return null
  } finally {
    await h.close()
  }
}

function whole(f: FoundFile, signal: AbortSignal): Promise<string | null> {
  return new Promise((resolve) => {
    const hash = createHash('sha256')
    createReadStream(f.path, { highWaterMark: 1024 ** 2, signal })
      .on('data', (d) => hash.update(d))
      .on('error', () => resolve(null))
      .on('end', () => resolve(hash.digest('hex')))
  })
}

async function split(sets: FoundFile[][], key: (f: FoundFile) => Promise<string | null>, workers: number, signal: AbortSignal, tick: (f: string) => void): Promise<FoundFile[][]> {
  const out: FoundFile[][] = []
  let i = 0
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (i < sets.length && !signal.aborted) {
        const by = new Map<string, FoundFile[]>()
        for (const f of sets[i++]) {
          if (signal.aborted) return
          tick(f.path)
          const k = await key(f)
          if (k) by.set(k, [...(by.get(k) ?? []), f])
        }
        for (const g of by.values()) if (g.length > 1) out.push(g)
      }
    })
  )
  return out
}

/** Two names for the same data on disk (hard links): removing one frees nothing. */
async function withoutHardLinks(set: FoundFile[]): Promise<FoundFile[]> {
  const seen = new Set<string>()
  const out: FoundFile[] = []
  for (const f of set) {
    const st = await fsp.lstat(f.path, { bigint: true }).catch(() => null)
    const id = st && `${st.dev}:${st.ino}`
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(f)
  }
  return out
}

const COPY = /( \(\d+\)| - copy( \(\d+\))?| copy( \d+)?| - salinan.*)(\.[^.]*)?$/i
/** The one to keep: not in Downloads, not named like a copy, then the oldest. */
export function keeperFirst(files: FoundFile[]): FoundFile[] {
  const score = (f: FoundFile) => (/\\(downloads|temp|tmp)(\\|$)/i.test(f.dir) ? 2 : 0) + (COPY.test(f.name) ? 1 : 0)
  return [...files].sort((a, b) => score(a) - score(b) || a.modified - b.modified || a.path.length - b.path.length || a.path.localeCompare(b.path))
}

export async function findDuplicates(root: string, emit: (p: FinderProgress) => void): Promise<DuplicateGroup[]> {
  const { signal, p, tick } = start(emit, 'duplicates')
  const bySize = new Map<number, FoundFile[]>()
  await walk(root, DUPLICATE_MIN, signal, (f) => {
    if (SKIP_DUPLICATE.test(f.name)) return
    const same = bySize.get(f.bytes)
    if (same) same.push(f)
    else bySize.set(f.bytes, [f])
  }, tick)
  const sameSize = (await Promise.all([...bySize.values()].filter((s) => s.length > 1).map(withoutHardLinks))).filter((s) => s.length > 1)
  const sameEdges = await split(sameSize, edges, 8, signal, tick)
  // Every byte is compared before anything is called a duplicate.
  sameEdges.sort((a, b) => b[0].bytes * (b.length - 1) - a[0].bytes * (a.length - 1))
  const same = await split(sameEdges, (f) => whole(f, signal), 3, signal, tick)
  groups = same
    .map((g) => ({ id: g[0].path, bytes: g[0].bytes, files: keeperFirst(g) }))
    .sort((a, b) => b.bytes * (b.files.length - 1) - a.bytes * (a.files.length - 1))
    .slice(0, MAX_GROUPS)
  p.found = groups.length
  offered.duplicates = new Map(groups.flatMap((g) => g.files).map((f) => [f.path, f]))
  return groups
}

const unchanged = async (f: FoundFile) => {
  const st = await fsp.lstat(f.path).catch(() => null)
  return !!st && st.isFile() && st.size === f.bytes && st.mtimeMs === f.modified
}

/** Moves picked files to the bin. Only what the last scan showed, only if untouched since, and one copy always stays. */
export async function trashFound(mode: FinderProgress['mode'], paths: string[]): Promise<TrashResult> {
  const out: TrashResult = { moved: [], bytes: 0, failed: [] }
  const picked = new Set(paths)
  if (mode === 'duplicates') {
    for (const g of groups) {
      const mine = g.files.filter((f) => picked.has(f.path))
      if (!mine.length) continue
      const kept = await Promise.all(g.files.filter((f) => !picked.has(f.path)).map(unchanged))
      if (kept.some(Boolean)) continue
      for (const f of mine) {
        picked.delete(f.path)
        out.failed.push({ path: f.path, reason: 'last-copy' })
      }
    }
  }
  for (const p of picked) {
    const f = offered[mode].get(p)
    if (!f || !(await unchanged(f))) {
      out.failed.push({ path: p, reason: 'changed' })
      continue
    }
    const r = await moveToBin(p)
    if (r.ok) {
      out.moved.push(f)
      out.bytes += f.bytes
      offered[mode].delete(p)
    } else out.failed.push({ path: p, reason: r.reason ?? 'no-bin' })
  }
  const gone = new Set(out.moved.map((f) => f.path))
  groups = groups.map((g) => ({ ...g, files: g.files.filter((f) => !gone.has(f.path)) })).filter((g) => g.files.length > 1)
  // A file whose copies are all gone is the original now: no longer on offer.
  offered.duplicates = new Map(groups.flatMap((g) => g.files).map((f) => [f.path, f]))
  return out
}
