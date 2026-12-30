import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { shell } from 'electron'
import type { CleanProgress, CleanResult, HistoryItem, ScanCategory, ScanItem, ScanProgress } from '../shared/types'
import { isDeletable } from './guard'
import { catalogue, type CategoryDef, type Target } from './targets'
import { childrenOlderThan, readDir, removePaths, sizeOf, sizeOfMany } from './fsutil'
import { isAdmin, ps, run, runningProcesses } from './shell'

interface Resolved {
  def: CategoryDef
  /** item id -> concrete paths to remove */
  paths: Map<string, string[]>
}

let lastScan = new Map<string, Resolved>()
let controller: AbortController | null = null

async function expand(target: Target): Promise<string[]> {
  const minAge = (target.minAgeHours ?? 0) * 3600_000
  if (target.mode === 'self') return [target.path]
  if (target.mode === 'files') {
    const cutoff = Date.now() - minAge
    const out: string[] = []
    for (const e of await readDir(target.path)) {
      if (!e.isFile() || (target.match && !target.match.test(e.name))) continue
      const full = path.join(target.path, e.name)
      if (minAge) {
        try {
          if ((await fsp.stat(full)).mtimeMs > cutoff) continue
        } catch {
          continue
        }
      }
      out.push(full)
    }
    return out
  }
  const lists = await Promise.all([target.path, ...(target.also ?? [])].map((p) => childrenOlderThan(p, minAge)))
  return lists.flat()
}

async function recycleBinSize(): Promise<{ bytes: number; count: number }> {
  const out = await ps(
    `$s=(New-Object -ComObject Shell.Application).NameSpace(10); $i=@($s.Items()); $b=0; foreach($x in $i){ $b += [int64]$x.ExtendedProperty('Size') }; "$b|$($i.Count)"`,
    20_000
  )
  const [b, c] = out.trim().split('|').map(Number)
  return { bytes: b || 0, count: c || 0 }
}

export async function scanJunk(downloadsAgeDays: number, deep: boolean, emit: (p: ScanProgress) => void): Promise<ScanCategory[]> {
  controller?.abort()
  controller = new AbortController()
  const signal = controller.signal
  const admin = await isAdmin()
  const procs = await runningProcesses()
  const defs = catalogue().filter((d) => deep || !d.deep)
  const next = new Map<string, Resolved>()
  const results: ScanCategory[] = []

  // Scan a few categories at a time so the UI fills in progressively.
  let cursor = 0
  const worker = async () => {
    while (cursor < defs.length && !signal.aborted) {
      const def = defs[cursor++]
      emit({ kind: 'category-start', id: def.id, name: def.name, group: def.group })
      const items: ScanItem[] = []
      const paths = new Map<string, string[]>()

      if (def.measure) {
        const m = await def.measure().catch(() => null)
        if (m && m.bytes > 0) {
          items.push({ id: 'all', label: m.label, bytes: m.bytes, count: m.count })
          paths.set('all', [])
        }
      } else if (def.id === 'recycle-bin') {
        const rb = await recycleBinSize().catch(() => ({ bytes: 0, count: 0 }))
        if (rb.bytes > 0) {
          items.push({ id: 'bin', label: 'All drives', bytes: rb.bytes, count: rb.count })
          paths.set('bin', [])
        }
      } else {
        const targets = await def.resolve({ downloadsAgeDays }).catch(() => [] as Target[])
        await Promise.all(
          targets.map(async (tg) => {
            const all = await expand(tg)
            const list = all.filter((p) => isDeletable(p))
            if (!list.length) return
            // One pass over the folder is far cheaper than one per child.
            const size = tg.mode === 'contents' && !tg.minAgeHours && list.length === all.length ? await sizeOfMany([tg.path, ...(tg.also ?? [])], signal) : await sizeOfMany(list, signal)
            if (size.bytes <= 0) return
            items.push({ id: tg.id, label: tg.label, detail: tg.detail, path: tg.path, bytes: size.bytes, count: size.files })
            paths.set(tg.id, list)
          })
        )
      }

      items.sort((a, b) => b.bytes - a.bytes)
      const cat: ScanCategory = {
        id: def.id,
        name: def.name,
        description: def.description,
        group: def.group,
        safety: def.safety,
        requiresAdmin: !!def.requiresAdmin && !admin,
        defaultSelected: def.defaultSelected ?? def.safety === 'safe',
        runningApps: (def.processes ?? []).filter((p) => procs.has(p.exe)).map((p) => p.name),
        disposal: def.disposal ?? 'delete',
        items,
        bytes: items.reduce((s, i) => s + i.bytes, 0)
      }
      next.set(def.id, { def, paths })
      if (cat.bytes > 0) results.push(cat)
      emit({ kind: 'category-done', category: cat })
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  if (!signal.aborted) lastScan = next
  return results
}

export function cancelScan() {
  controller?.abort()
}

/** Politely asks running apps to quit (like clicking ×) so their caches aren't locked. */
async function closeApps(exes: string[], emit: (label: string) => void): Promise<string[]> {
  const closed: string[] = []
  for (const exe of exes) {
    emit(`Closing ${exe.replace(/\.exe$/i, '')}…`)
    await run('taskkill.exe', ['/IM', exe, '/T'], 10_000)
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 500))
      const procs = await runningProcesses(true)
      if (!procs.has(exe.toLowerCase())) {
        closed.push(exe)
        break
      }
    }
  }
  return closed
}

export interface CleanOptions {
  deep: boolean
  closeApps: boolean
}

export async function cleanJunk(selection: Record<string, string[]>, opts: CleanOptions, emit: (p: CleanProgress) => void): Promise<CleanResult & { closedApps: string[]; breakdown: HistoryItem[] }> {
  const started = Date.now()
  const result: CleanResult & { closedApps: string[]; breakdown: HistoryItem[] } = { freed: 0, removed: 0, skipped: 0, skippedSamples: [], durationMs: 0, closedApps: [], breakdown: [] }
  const jobs: { label: string; def: CategoryDef; paths: string[] }[] = []
  for (const [catId, itemIds] of Object.entries(selection)) {
    const r = lastScan.get(catId)
    if (!r) continue
    for (const id of itemIds) {
      const p = r.paths.get(id)
      if (p) jobs.push({ label: r.def.name, def: r.def, paths: p })
    }
  }

  if (opts.closeApps) {
    const procs = await runningProcesses(true)
    const exes = [...new Set(jobs.flatMap((j) => (j.def.processes ?? []).map((p) => p.exe)).filter((e) => procs.has(e)))]
    if (exes.length) result.closedApps = await closeApps(exes, (label) => emit({ done: 0, total: jobs.length, label, freed: 0 }))
  }

  const retry: string[] = []
  let done = 0
  for (const job of jobs) {
    const had = result.freed
    emit({ done, total: jobs.length, label: job.label, freed: result.freed })
    if (job.def.run) {
      result.freed += await job.def.run().catch(() => 0)
      result.removed++
    } else if (job.def.id === 'recycle-bin') {
      const before = await recycleBinSize().catch(() => ({ bytes: 0, count: 0 }))
      await ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue', 120_000)
      const after = await recycleBinSize().catch(() => ({ bytes: 0, count: 0 }))
      result.freed += Math.max(0, before.bytes - after.bytes)
      result.removed += Math.max(0, before.count - after.count)
    } else if ((job.def.disposal ?? 'delete') === 'trash') {
      for (const p of job.paths) {
        if (!isDeletable(p)) {
          result.skipped++
          continue
        }
        const s = await sizeOf(p)
        try {
          await shell.trashItem(p)
          result.freed += s.bytes
          result.removed += s.files || 1
        } catch {
          result.skipped++
          if (result.skippedSamples.length < 20) result.skippedSamples.push(p)
        }
      }
    } else {
      const base = result.freed
      const r = await removePaths(job.paths, (f) => emit({ done, total: jobs.length, label: job.label, freed: base + f }))
      result.freed += r.freed
      result.removed += r.removed
      if (opts.deep) {
        retry.push(...r.failed)
        result.skipped += r.blocked.length
      } else {
        result.skipped += r.skipped
        for (const f of r.failed) if (result.skippedSamples.length < 20) result.skippedSamples.push(f)
      }
    }
    result.breakdown.push({ label: job.label, bytes: result.freed - had })
    done++
  }

  if (opts.deep) {
    // Second pass: handles that were open a moment ago are often released by now.
    if (retry.length) {
      emit({ done, total: jobs.length, label: 'Retrying files that were in use…', freed: result.freed })
      await new Promise((r) => setTimeout(r, 1500))
      const r = await removePaths(retry)
      result.breakdown.push({ label: 'Files that were in use', bytes: r.freed })
      result.freed += r.freed
      result.removed += r.removed
      result.skipped += r.skipped
      result.skippedSamples.push(...r.failed.slice(0, 20))
    }
    emit({ done, total: jobs.length, label: 'Flushing DNS cache…', freed: result.freed })
    await run('ipconfig.exe', ['/flushdns'], 15_000)
  }
  emit({ done, total: jobs.length, label: 'Done', freed: result.freed })
  result.durationMs = Date.now() - started
  lastScan = new Map()
  return result
}
