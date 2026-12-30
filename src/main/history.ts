import { randomUUID } from 'node:crypto'
import type { HistoryEntry, HistoryItem } from '../shared/types'
import { JsonFile } from './jsonfile'
import { recordClean } from './system'

const MAX_ENTRIES = 200
const MAX_ITEMS = 40
const store = new JsonFile<HistoryEntry[]>('history.json', () => [])

/** Biggest first, same names added together, the long tail folded into one line. */
export function tidyItems(items: HistoryItem[]): HistoryItem[] {
  const m = new Map<string, HistoryItem>()
  for (const i of items) {
    if (i.bytes <= 0 && !i.path) continue
    const k = i.path ?? i.label
    const had = m.get(k)
    if (had) had.bytes += i.bytes
    else m.set(k, { ...i })
  }
  const all = [...m.values()].sort((a, b) => b.bytes - a.bytes)
  if (all.length <= MAX_ITEMS) return all
  const rest = all.slice(MAX_ITEMS - 1)
  return [...all.slice(0, MAX_ITEMS - 1), { label: `${rest.length} more`, bytes: rest.reduce((s, i) => s + i.bytes, 0) }]
}

/**
 * Notes what a cleanup did. Things in the Recycle Bin still use their space, so `bin`
 * entries are listed but don't count towards the total freed.
 */
export async function record(title: string, bytes: number, items: HistoryItem[], opts: { bin?: boolean } = {}) {
  const tidy = tidyItems(items)
  if (bytes <= 0 && !tidy.length) return
  if (!opts.bin) await recordClean(bytes)
  const entry: HistoryEntry = { id: randomUUID(), at: Date.now(), title, bytes, bin: !!opts.bin, items: tidy }
  await store.update((h) => [entry, ...h].slice(0, MAX_ENTRIES))
}

export const listHistory = () => store.get()
export const clearHistory = () => store.update(() => [])
