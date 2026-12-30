import { promises as fsp, type Dirent } from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { cpus } from 'node:os'
import { protectedReason } from './guard'

/** A tiny counting semaphore so huge trees never open thousands of handles at once. */
class Semaphore {
  private queue: (() => void)[] = []
  constructor(private slots: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.slots > 0) this.slots--
    else await new Promise<void>((r) => this.queue.push(r))
    try {
      return await fn()
    } finally {
      const next = this.queue.shift()
      if (next) next()
      else this.slots++
    }
  }
}

const io = new Semaphore(128)

export interface Size {
  bytes: number
  files: number
}

export const ZERO: Size = { bytes: 0, files: 0 }

export async function exists(p: string): Promise<boolean> {
  try {
    await fsp.lstat(p)
    return true
  } catch {
    return false
  }
}

export async function readDir(dir: string): Promise<Dirent[]> {
  try {
    return await io.run(() => fsp.readdir(dir, { withFileTypes: true }))
  } catch {
    return []
  }
}

const robo = new Semaphore(Math.min(16, Math.max(6, cpus().length)))
let roboBroken = false

/**
 * Directory totals via `robocopy /L`: it reads sizes straight from the directory
 * listing (no per-file stat), skips junctions (/XJ) and runs out-of-process,
 * so 300k-file caches take seconds and never touch our heap.
 */
async function roboSize(dir: string, signal?: AbortSignal): Promise<Size | null> {
  if (roboBroken || process.platform !== 'win32') return null
  const bare = dir.replace(/[\\/]+$/, '')
  // "C:" alone means the current folder on C:, so a drive root needs its backslash.
  const src = /^[A-Za-z]:$/.test(bare) ? `${bare}\\` : bare
  return robo.run(
    () =>
      new Promise<Size | null>((resolve) => {
        if (signal?.aborted) return resolve(null)
        const child = execFile(
          'robocopy.exe',
          [src, 'C:\\__basefit_null__', '/L', '/S', '/NJH', '/NFL', '/NDL', '/BYTES', '/XJ', '/R:0', '/W:0', '/NC', '/NP'],
          { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
          (err, stdout) => {
            signal?.removeEventListener('abort', kill)
            const code = (err as { code?: number } | null)?.code ?? 0
            if (typeof code === 'number' && code >= 8 && !stdout) return resolve(null)
            // Summary rows are Dirs, Files, Bytes (labels may be localised, so match by shape).
            const rows = [...String(stdout).matchAll(/^\s*[^\d\r\n:]+:\s+(\d+)\s+\d+/gm)].map((m) => Number(m[1]))
            if (rows.length < 3) return resolve(null)
            resolve({ files: rows[1], bytes: rows[2] })
          }
        )
        const kill = () => child.kill()
        signal?.addEventListener('abort', kill, { once: true })
        child.on('error', () => {
          roboBroken = true
          resolve(null)
        })
      })
  )
}

/** Bounded-memory fallback walker: a fixed pool of workers over an explicit stack. */
async function walkSize(root: string, signal?: AbortSignal, onProgress?: (s: Size) => void): Promise<Size> {
  const total: Size = { bytes: 0, files: 0 }
  const stack = [root]
  let active = 0
  let waiters: (() => void)[] = []
  let lastReport = 0
  const notify = () => {
    const w = waiters
    waiters = []
    w.forEach((f) => f())
  }
  const worker = async (): Promise<void> => {
    for (;;) {
      if (signal?.aborted) return notify()
      const dir = stack.pop()
      if (dir === undefined) {
        if (active === 0) return notify()
        await new Promise<void>((r) => waiters.push(r))
        continue
      }
      active++
      try {
        const entries = await readDir(dir)
        const files: string[] = []
        for (const e of entries) {
          if (e.isSymbolicLink()) continue
          const full = path.join(dir, e.name)
          if (e.isDirectory()) stack.push(full)
          else files.push(full)
        }
        for (let i = 0; i < files.length; i += 32) {
          const stats = await Promise.all(files.slice(i, i + 32).map((f) => fsp.lstat(f).catch(() => null)))
          for (const s of stats) if (s) (total.bytes += s.size), total.files++
        }
      } finally {
        active--
        notify()
      }
      if (onProgress && Date.now() - lastReport > 150) {
        lastReport = Date.now()
        onProgress({ ...total })
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  return total
}

/**
 * Total size of a file or directory. Never follows symlinks or junctions,
 * so it can't loop through the "Application Data" style reparse points.
 */
export async function sizeOf(target: string, signal?: AbortSignal, onProgress?: (s: Size) => void): Promise<Size> {
  let st
  try {
    st = await io.run(() => fsp.lstat(target))
  } catch {
    return { ...ZERO }
  }
  if (st.isSymbolicLink()) return { ...ZERO }
  if (!st.isDirectory()) return { bytes: st.size, files: 1 }
  return (await roboSize(target, signal)) ?? walkSize(target, signal, onProgress)
}

/** Lists the top-level children of a directory that are older than `minAgeMs`. */
export async function childrenOlderThan(dir: string, minAgeMs = 0): Promise<string[]> {
  const entries = await readDir(dir)
  const out: string[] = []
  const cutoff = Date.now() - minAgeMs
  await Promise.all(
    entries.map(async (e) => {
      if (e.isSymbolicLink()) return
      const full = path.join(dir, e.name)
      if (minAgeMs > 0) {
        try {
          const st = await io.run(() => fsp.lstat(full))
          if (st.mtimeMs > cutoff) return
        } catch {
          return
        }
      }
      out.push(full)
    })
  )
  return out
}

export async function sizeOfMany(paths: string[], signal?: AbortSignal): Promise<Size> {
  const sizes = await Promise.all(paths.map((p) => sizeOf(p, signal)))
  return sizes.reduce((a, b) => ({ bytes: a.bytes + b.bytes, files: a.files + b.files }), { ...ZERO })
}

export interface RemoveOutcome {
  freed: number
  removed: number
  skipped: number
  failed: string[]
  /** Refused by the guard: protected system or user folders. Never retried, never elevated. */
  blocked: string[]
}

/**
 * Removes paths one by one, measuring what actually disappeared. Locked files are skipped, not fatal.
 * `strict` is for paths a person picked by hand (see guard.ts).
 */
export async function removePaths(paths: string[], onEach?: (freedSoFar: number) => void, opts: { strict?: boolean } = {}): Promise<RemoveOutcome> {
  const out: RemoveOutcome = { freed: 0, removed: 0, skipped: 0, failed: [], blocked: [] }
  for (const p of paths) {
    const reason = protectedReason(p, opts)
    if (reason) {
      console.warn(`[basefit] refused to delete ${p}: ${reason}`)
      out.skipped++
      out.blocked.push(p)
      onEach?.(out.freed)
      continue
    }
    const before = await sizeOf(p)
    try {
      await fsp.rm(p, { recursive: true, force: true, maxRetries: 1, retryDelay: 50 })
      out.freed += before.bytes
      out.removed += before.files || 1
    } catch {
      const after = await sizeOf(p)
      out.freed += Math.max(0, before.bytes - after.bytes)
      out.removed += Math.max(0, before.files - after.files)
      out.skipped += Math.max(1, after.files)
      if (out.failed.length < 20) out.failed.push(p)
    }
    onEach?.(out.freed)
  }
  return out
}
