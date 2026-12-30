import path from 'node:path'
import { promises as fsp } from 'node:fs'
import type { LensEntry, LensUpdate } from '../shared/types'
import { protectedReason } from './guard'
import { readDir, sizeOf } from './fsutil'

let token = 0
let controller: AbortController | null = null
const cache = new Map<string, LensEntry>()

/**
 * Lists a folder immediately (sizes pending), then streams each child's size as it's measured.
 * Results are cached so navigating back and forth is instant.
 */
export async function openFolder(dir: string, emit: (u: LensUpdate) => void): Promise<{ token: number; entries: LensEntry[] }> {
  controller?.abort()
  controller = new AbortController()
  const signal = controller.signal
  const my = ++token
  const dirents = await readDir(dir)
  const entries: LensEntry[] = []
  for (const d of dirents) {
    if (d.isSymbolicLink()) continue
    const full = path.join(dir, d.name)
    const cached = cache.get(full)
    const locked = protectedReason(full, { strict: true }) !== null
    entries.push(cached ? { ...cached, locked } : { name: d.name, path: full, isDir: d.isDirectory(), bytes: 0, files: 0, modified: 0, pending: true, locked })
  }

  ;(async () => {
    // Measure files first (cheap), then directories, a few at a time.
    const todo = entries.filter((e) => e.pending).sort((a, b) => Number(a.isDir) - Number(b.isDir))
    let i = 0
    const worker = async () => {
      while (i < todo.length && !signal.aborted) {
        const e = todo[i++]
        let modified = 0
        try {
          modified = (await fsp.lstat(e.path)).mtimeMs
        } catch {}
        const s = await sizeOf(e.path, signal, (partial) => {
          if (my === token) emit({ token: my, path: dir, entry: { ...e, bytes: partial.bytes, files: partial.files, modified, pending: true } })
        })
        if (signal.aborted) return
        const done: LensEntry = { ...e, bytes: s.bytes, files: s.files, modified, pending: false }
        cache.set(e.path, done)
        emit({ token: my, path: dir, entry: done })
      }
    }
    await Promise.all(Array.from({ length: 10 }, worker))
  })()

  return { token: my, entries }
}

export function forget(p: string) {
  for (const key of cache.keys()) if (key === p || key.startsWith(p + path.sep) || p.startsWith(key + path.sep)) cache.delete(key)
}

export function cancelLens() {
  controller?.abort()
}
