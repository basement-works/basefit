import { useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { HistoryEntry } from '@shared/types'
import { api } from '@/lib/api'
import { bytes, cx } from '@/lib/format'
import { Button, Dialog } from './ui'

const day = (at: number) => {
  const d = new Date(at)
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

export function HistoryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [list, setList] = useState<HistoryEntry[] | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setShown(null)
    api.history.list().then(setList)
  }, [open])
  const days = useMemo(() => {
    const m = new Map<string, HistoryEntry[]>()
    for (const e of list ?? []) m.set(day(e.at), [...(m.get(day(e.at)) ?? []), e])
    return [...m]
  }, [list])

  return (
    <Dialog open={open} onClose={onClose}>
      <h3 className="font-display text-[18px] font-semibold">History</h3>
      {list && !list.length && <p className="mt-1.5 text-[13.5px] text-muted">Everything Basefit removes from now on is listed here.</p>}
      <div className="scroll -mx-2 mt-3 max-h-[52vh] overflow-y-auto px-2">
        {days.map(([d, entries]) => (
          <section key={d} className="mb-4">
            <h4 className="mb-1 text-[12px] font-semibold text-muted">{d}</h4>
            {entries.map((e) => {
              const on = shown === e.id
              return (
                <div key={e.id} className="border-t border-line first-of-type:border-t-0">
                  <button disabled={!e.items.length} onClick={() => setShown(on ? null : e.id)} aria-expanded={on} className="flex w-full items-center gap-2.5 py-2 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">{e.title}</span>
                      <span className="block truncate text-[12px] text-muted">
                        {new Date(e.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                        {e.items.length === 1 && ` · ${e.items[0].label}`}
                        {e.items.length > 1 && ` · ${e.items.length} items`}
                      </span>
                    </span>
                    <span className="num shrink-0 text-[13px] text-ink-2">{bytes(e.bytes)}</span>
                    <ChevronRight size={14} className={cx('shrink-0 text-faint transition-transform', on && 'rotate-90', !e.items.length && 'invisible')} />
                  </button>
                  {on && (
                    <ul className="rise mb-2 space-y-1 rounded-lg bg-panel px-3 py-2">
                      {e.items.map((i) => (
                        <li key={i.path ?? i.label} className="flex justify-between gap-4 text-[12px]">
                          <span className="selectable truncate text-ink-2" title={i.path}>
                            {i.path ?? i.label}
                          </span>
                          <span className="num shrink-0 text-muted">{bytes(i.bytes)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </section>
        ))}
      </div>
      <div className="mt-4 flex justify-between">
        {list?.length ? (
          <Button variant="ghost" onClick={() => api.history.clear().then(setList)}>
            Clear history
          </Button>
        ) : (
          <span />
        )}
        <Button autoFocus onClick={onClose}>
          Done
        </Button>
      </div>
    </Dialog>
  )
}
