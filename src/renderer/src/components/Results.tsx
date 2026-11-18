import { useMemo, useState } from 'react'
import { ChevronRight, Lock, AppWindow, Trash2 } from 'lucide-react'
import type { CategoryGroup, CleanProgress, CleanResult, ScanCategory } from '@shared/types'
import { BigBytes, Button, Checkbox, Dialog, Meter, Tag, matches, rankColor } from './ui'
import { bytes, count, cx } from '@/lib/format'
import { CleaningOverlay } from './CleaningOverlay'
import { Mascot } from './Mascot'
import { compact } from '@/lib/segments'

export type Selection = Record<string, string[]>

export function defaultSelection(cats: ScanCategory[]): Selection {
  const s: Selection = {}
  for (const c of cats) s[c.id] = c.defaultSelected && !c.requiresAdmin ? c.items.map((i) => i.id) : []
  return s
}

export function selectedBytes(cats: ScanCategory[], sel: Selection): number {
  let total = 0
  for (const c of cats) {
    const ids = new Set(sel[c.id] ?? [])
    for (const i of c.items) if (ids.has(i.id)) total += i.bytes
  }
  return total
}

const GROUP_LABEL: Record<CategoryGroup, string> = {
  system: 'System',
  browsers: 'Browsers',
  apps: 'Apps',
  developer: 'Developer tools',
  review: 'Worth a look'
}

export function ResultsList({
  categories,
  selection,
  onChange,
  groupLabels = GROUP_LABEL,
  onAdmin,
  query = ''
}: {
  categories: ScanCategory[]
  selection: Selection
  onChange: (s: Selection) => void
  groupLabels?: Partial<Record<CategoryGroup, string>>
  onAdmin?: () => void
  query?: string
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const rankOf = useMemo(() => new Map([...categories].sort((a, b) => b.bytes - a.bytes).map((c, i) => [c.id, i])), [categories])
  const groups = useMemo(() => {
    const order: CategoryGroup[] = ['system', 'browsers', 'apps', 'developer', 'review']
    return order
      .map((g) => ({ g, cats: categories.filter((c) => c.group === g && (matches(query, c.name, c.description) || c.items.some((i) => matches(query, i.label, i.detail, i.path)))).sort((a, b) => b.bytes - a.bytes) }))
      .filter((x) => x.cats.length)
  }, [categories, query])

  const setCat = (c: ScanCategory, on: boolean) => onChange({ ...selection, [c.id]: on ? c.items.map((i) => i.id) : [] })
  const setItem = (c: ScanCategory, id: string, on: boolean) => {
    const cur = new Set(selection[c.id] ?? [])
    if (on) cur.add(id)
    else cur.delete(id)
    onChange({ ...selection, [c.id]: [...cur] })
  }

  return (
    <div className="space-y-8">
      {groups.map(({ g, cats }) => {
        const total = cats.reduce((s, c) => s + c.bytes, 0)
        return (
          <section key={g} className="rise">
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-[12.5px] font-semibold text-muted">{groupLabels[g] ?? GROUP_LABEL[g]}</h2>
              <span className="num text-[12.5px] text-faint">{bytes(total)}</span>
            </div>
            <div className="stagger overflow-hidden rounded-xl border border-line bg-raised">
              {cats.map((c, idx) => {
                const ids = new Set(selection[c.id] ?? [])
                const state = ids.size === 0 ? false : ids.size === c.items.length ? true : 'mixed'
                const expanded = !!open[c.id] || (!!query.trim() && !matches(query, c.name, c.description))
                const expandable = c.items.length > 1 || !!c.items[0]?.path
                return (
                  <div key={c.id} className={cx(idx > 0 && 'border-t border-line')}>
                    <div
                      className={cx('group flex items-center gap-3.5 px-4 py-3', expandable && 'cursor-pointer hover:bg-hover')}
                      onClick={() => expandable && setOpen({ ...open, [c.id]: !expanded })}
                    >
                      <Checkbox state={c.requiresAdmin ? false : state} onChange={(on) => !c.requiresAdmin && setCat(c, on)} label={c.name} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: rankColor(rankOf.get(c.id) ?? 99) }} />
                          <span className={cx('font-medium', c.requiresAdmin && 'text-muted')}>{c.name}</span>
                          {c.atomic && (
                            <Tag title={c.note}>Clears all together</Tag>
                          )}
                          {c.requiresAdmin && (
                            <Tag tone="amber" title="Windows only lets administrators remove these">
                              <Lock size={11} /> Needs admin
                            </Tag>
                          )}
                          {c.runningApps.length > 0 && (
                            <Tag tone="amber" title="Files in use are skipped. Close the app to clean everything.">
                              <AppWindow size={11} /> {c.runningApps[0]} is open
                            </Tag>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[12.5px] text-muted">{c.description}</p>
                      </div>
                      <span className="num w-20 shrink-0 text-right text-[13.5px] text-ink-2">{c.bytes <= 1 ? "—" : bytes(c.bytes)}</span>
                      <ChevronRight
                        size={15}
                        className={cx('shrink-0 text-faint transition-transform', expanded && 'rotate-90', !expandable && 'invisible')}
                      />
                    </div>
                    {c.requiresAdmin && onAdmin && expanded && (
                      <div className="mx-4 mb-3 flex items-center justify-between rounded-lg bg-amber-soft px-3 py-2 text-[12.5px] text-amber">
                        Restart Basefit as administrator to include this.
                        <Button size="sm" variant="ghost" className="text-amber" onClick={onAdmin}>
                          Restart as admin
                        </Button>
                      </div>
                    )}
                    {expanded && (
                      <div className="border-t border-line bg-panel py-1">
                        {c.note && (
                          <p className="mx-[46px] mt-1 mb-1.5 rounded-lg bg-sunken px-3 py-2 text-[12px] leading-relaxed text-muted">{c.note}</p>
                        )}
                        {c.items.filter((i) => matches(query, c.name, c.description) || matches(query, i.label, i.detail, i.path)).map((i) => (
                          <div key={i.id} className="flex items-center gap-3 py-1.5 pr-[46px] pl-[46px]">
                            {c.items.length > 1 && !c.requiresAdmin && !c.atomic && (
                              <Checkbox state={ids.has(i.id)} onChange={(on) => setItem(c, i.id, on)} label={i.label} />
                            )}
                            {i.icon ? (
                              <img src={i.icon} alt="" className="size-6 shrink-0 rounded-md" />
                            ) : c.items.some((x) => x.icon) ? (
                              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-sunken text-[11px] font-semibold text-muted">{i.label.charAt(0).toUpperCase()}</span>
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px]">{i.label}</div>
                              {(i.detail || i.path) && (
                                <div className="selectable truncate font-mono text-[11.5px] text-faint" title={i.path}>
                                  {i.detail ?? i.path}
                                </div>
                              )}
                            </div>
                            <span className="num shrink-0 text-[12.5px] text-muted">{i.count > 1 ? `${count(i.count, 'file')} · ` : ''}{bytes(i.bytes)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/** Sticky summary + confirm dialog. */
export function CleanBar({
  categories,
  selection,
  onChange,
  onClean,
  verb = 'Clean',
  deep = false
}: {
  categories: ScanCategory[]
  selection: Selection
  onChange: (s: Selection) => void
  onClean: (opts: { closeApps: boolean }) => void
  deep?: boolean
  verb?: string
}) {
  const [confirm, setConfirm] = useState(false)
  const running = [...new Set(categories.filter((c) => (selection[c.id] ?? []).length).flatMap((c) => c.runningApps))]
  const [closeApps, setCloseApps] = useState(deep)
  const total = categories.reduce((s, c) => s + c.bytes, 0)
  const sel = selectedBytes(categories, selection)
  const selCats = categories.filter((c) => (selection[c.id] ?? []).length)
  const trashing = selCats.some((c) => c.safety === 'review')
  const allOn = categories.filter((c) => !c.requiresAdmin).every((c) => (selection[c.id] ?? []).length === c.items.length)

  return (
    <>
      <div className="flex items-end justify-between gap-6 pb-7">
        <div>
          <BigBytes value={total} className="text-[52px] leading-none font-semibold" />
          <p className="mt-2 text-[13.5px] text-muted">
            <span className="num text-ink-2">{bytes(sel)}</span> selected · {count(categories.length, 'place')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="md"
            onClick={() => {
              const next: Selection = {}
              for (const c of categories) next[c.id] = !allOn && !c.requiresAdmin ? c.items.map((i) => i.id) : []
              onChange(next)
            }}
          >
            {allOn ? 'Select none' : 'Select all'}
          </Button>
          <Button variant="primary" size="lg" disabled={sel === 0} onClick={() => setConfirm(true)}>
            {verb} {bytes(sel)}
          </Button>
        </div>
      </div>

      {(() => {
        const ranked = [...categories].sort((a, b) => b.bytes - a.bytes)
        return (
          <div className="-mt-2 mb-8">
            <div className="grow flex h-3.5 gap-[2px] overflow-hidden rounded-full bg-track">
              {(() => {
                const cc = compact(ranked, total)
                return (
                  <>
                    {cc.keep.map((c, i) => (
                      <div
                        key={c.id}
                        title={`${c.name} · ${bytes(c.bytes)}`}
                        className="h-full transition-[width,opacity] duration-700"
                        style={{ width: `${total ? (c.bytes / total) * 100 : 0}%`, background: rankColor(i), opacity: (selection[c.id] ?? []).length ? 1 : 0.25 }}
                      />
                    ))}
                    {cc.rest > 0 && <div className="h-full" style={{ width: `${(cc.rest / total) * 100}%`, background: 'var(--rest)' }} title={`${cc.restCount} more · ${bytes(cc.rest)}`} />}
                  </>
                )
              })()}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {ranked.slice(0, 6).map((c, i) => (
                <span key={c.id} className="flex items-center gap-1.5 text-[12px] text-muted">
                  <span className="size-2 rounded-full" style={{ background: rankColor(i) }} />
                  <span className="text-ink-2">{c.name}</span>
                  <span className="num">{bytes(c.bytes)}</span>
                </span>
              ))}
            </div>
          </div>
        )
      })()}

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <div className="mb-4 grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
          <Trash2 size={18} />
        </div>
        <h3 className="font-display text-[18px] font-semibold">
          {verb} {bytes(sel)}?
        </h3>
        <p className="mt-1.5 text-[13.5px] text-muted">
          {trashing
            ? 'Deleted permanently.'
            : 'Deleted permanently. Apps rebuild what they need.'}{' '}
          {deep ? 'Locked files are retried.' : 'Files in use are skipped.'}
        </p>
        {running.length > 0 && (
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-amber/30 bg-amber-soft px-3 py-2.5 text-[13px] text-amber">
            <Checkbox state={closeApps} onChange={setCloseApps} label="Close apps first" />
            <span>
              <span className="font-medium">Close {running.join(', ')} first</span>
              <span className="block opacity-90">Open apps lock their caches. Basefit asks them to quit normally, the same as clicking ×.</span>
            </span>
          </label>
        )}
        <ul className="mt-4 max-h-44 space-y-1 overflow-auto rounded-lg bg-panel p-3 text-[13px]">
          {selCats.map((c) => (
            <li key={c.id} className="flex justify-between gap-3">
              <span className="truncate text-ink-2">{c.name}</span>
              <span className="num text-muted">{bytes(selectedBytes([c], selection))}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            autoFocus
            onClick={() => {
              setConfirm(false)
              onClean({ closeApps: closeApps && running.length > 0 })
            }}
          >
            {verb} now
          </Button>
        </div>
      </Dialog>
    </>
  )
}


export function Done({ result, onDone, note }: { result: CleanResult; onDone: () => void; note?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="rise mx-auto flex max-w-[460px] flex-col items-center py-16 text-center">
      <Mascot mood="happy" size={60} celebrate className="text-ink" title="Nice and tidy" />
      <BigBytes value={result.freed} className="mt-5 text-[56px] leading-none font-semibold" />
      <p className="mt-2 text-[14px] text-ink-2">freed up</p>
      <p className="num mt-4 text-[13px] text-muted">
        {count(result.removed, 'item')} removed in {(result.durationMs / 1000).toFixed(1)} s
        {result.skipped > 0 && (
          <>
            {' · '}
            <button className="underline decoration-line-strong underline-offset-2 hover:text-ink" onClick={() => setShow(!show)}>
              {count(result.skipped, 'file')} in use, skipped
            </button>
          </>
        )}
      </p>
      {note && <p className="mt-2 text-[12.5px] text-faint">{note}</p>}
      {show && result.skippedSamples.length > 0 && (
        <ul className="selectable mt-3 max-h-40 w-full overflow-auto rounded-lg bg-panel p-3 text-left font-mono text-[11.5px] text-muted">
          {result.skippedSamples.map((s) => (
            <li key={s} className="truncate" title={s}>
              {s}
            </li>
          ))}
        </ul>
      )}
      <Button className="mt-8" onClick={onDone}>
        Done
      </Button>
    </div>
  )
}

export { CleaningOverlay }

export function Cleaning({ progress, approx }: { progress: CleanProgress | null; approx?: number }) {
  return <CleaningOverlay progress={progress} approx={approx} />
}
