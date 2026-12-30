import type { StorageChange, StorageChanges } from '../shared/types'
import { JsonFile } from './jsonfile'

const DAY = 864e5
const KEEP = 40
/** Parts smaller than this aren't stored; changes smaller than NOTABLE aren't worth a line. */
const MIN_PART = 20 * 1024 ** 2
export const NOTABLE = 200 * 1024 ** 2

export interface Part {
  /** A real folder, or a segment id for things without one (page file, Recycle Bin). */
  path: string
  area: string
  bytes: number
}
export interface Snapshot {
  at: number
  used: number
  parts: Part[]
}

const store = new JsonFile<Record<string, Snapshot[]>>('snapshots.json', () => ({}))

/** What to compare with: about a week back when we can, and never less than most of a day. */
export function baseline(all: Snapshot[], now: number): Snapshot | null {
  const old = all.filter((s) => now - s.at > 0.8 * DAY)
  if (!old.length) return null
  return old.reduce((best, s) => (Math.abs(now - s.at - 7 * DAY) < Math.abs(now - best.at - 7 * DAY) ? s : best))
}

export function compare(before: Snapshot, now: Snapshot): StorageChanges {
  const was = new Map(before.parts.map((p) => [p.path, p]))
  const is = new Map(now.parts.map((p) => [p.path, p]))
  const items: StorageChange[] = []
  for (const path of new Set([...was.keys(), ...is.keys()])) {
    const p = is.get(path) ?? was.get(path)!
    const delta = (is.get(path)?.bytes ?? 0) - (was.get(path)?.bytes ?? 0)
    if (Math.abs(delta) < NOTABLE) continue
    const real = /^[a-z]:\\/i.test(path)
    items.push({ label: real ? path.split('\\').pop()! : p.area, area: real ? p.area : '', path: real && is.has(path) ? path : undefined, delta })
  }
  items.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
  return { since: before.at, net: now.used - before.used, items: items.slice(0, 5) }
}

/** Remembers today's sizes (one per drive per day) and says what is different since the last week. */
export async function remember(drive: string, used: number, parts: Part[], now = Date.now()): Promise<StorageChanges | undefined> {
  const snap: Snapshot = { at: now, used, parts: parts.filter((p) => p.bytes >= MIN_PART) }
  const before = baseline((await store.get())[drive] ?? [], now)
  await store.update((all) => {
    const today = new Date(now).toDateString()
    const rest = (all[drive] ?? []).filter((s) => new Date(s.at).toDateString() !== today)
    return { ...all, [drive]: [...rest, snap].slice(-KEEP) }
  })
  return before ? compare(before, snap) : undefined
}
