import { useEffect, useRef, useMemo, useState } from 'react'
import { ArrowRight, HardDrive, RefreshCw, Usb } from 'lucide-react'
import type { StorageReport, StorageSegment } from '@shared/types'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { BigBytes, Button, Dot, Page, Ring, Tag, matches, rankColor } from '@/components/ui'
import { ago, bytes, cx, usedOf } from '@/lib/format'
import { load, save } from '@/lib/cache'
import { compact } from '@/lib/segments'


export function segmentColors(segments: StorageSegment[]): Map<string, string> {
  // Rank by size: whatever eats the most space is red, the rest walk the spectrum.
  const m = new Map<string, string>()
  let i = 0
  for (const s of [...segments].sort((a, b) => b.bytes - a.bytes)) {
    if (s.id === 'other' || s.id === 'dir:*') m.set(s.id, 'var(--rest)')
    else m.set(s.id, rankColor(i++))
  }
  return m
}

export function health(used: number, total: number) {
  const r = total ? used / total : 0
  if (r > 0.95) return { tone: 'red' as const, label: 'Critically full', note: 'Free up space soon.' }
  if (r > 0.85) return { tone: 'amber' as const, label: 'Getting full', note: 'Best kept under 85%.' }
  return { tone: 'ok' as const, label: 'Healthy', note: 'Plenty of room.' }
}

export default function Storage() {
  const { drives, go, refreshDrives } = useApp()
  const local = drives.filter((d) => d.kind !== 'network')
  const sysDrive = local.find((d) => d.letter.toUpperCase() === 'C:') ?? local[0]
  const [drive, setDrive] = useState<string | null>(null)
  const [report, setReport] = useState<StorageReport | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const current = drive ?? sysDrive?.letter ?? null

  // Last finished report for this drive, shown instantly while a fresh one is measured.
  const [snapshot, setSnapshot] = useState<StorageReport | null>(null)
  const accept = (r: StorageReport) => {
    if (r.drive.toUpperCase() !== current?.toUpperCase()) return
    setReport(r)
    if (r.done) {
      save(`storage:${r.drive.toUpperCase()}`, r)
      setSnapshot(r)
    }
  }

  useEffect(() => {
    const off = api.storage.onUpdate(accept)
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current])

  useEffect(() => {
    if (!current) return
    setSnapshot(load<StorageReport>(`storage:${current.toUpperCase()}`))
    setReport(null)
    api.storage.analyze(current).then(accept)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current])

  // Pages stay mounted: when you come back (say, after a cleanup), quietly re-measure.
  const active = useApp((s) => s.view === 'storage')
  const wasActive = useRef(active)
  useEffect(() => {
    const back = active && !wasActive.current
    wasActive.current = active
    if (back && current && report?.done) api.storage.analyze(current).then(accept)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const refresh = async () => {
    if (!current) return
    await refreshDrives()
    setReport(null)
    accept(await api.storage.analyze(current, true))
  }

  const info = local.find((d) => d.letter === current)
  const total = report?.total || info?.total || 0
  const free = report?.free ?? info?.free ?? 0
  const used = total - free
  // Merge: while a segment is still being measured, show the larger of live and last-known size,
  // so bars never collapse to zero and then regrow.
  const segs = useMemo(() => {
    const live = report?.segments ?? []
    if (report?.done || !snapshot) return live
    const prev = new Map(snapshot.segments.map((s) => [s.id, s]))
    if (!live.length) return snapshot.segments.map((s) => ({ ...s, pending: true }))
    const merged = live.map((s) => (s.pending ? { ...s, bytes: Math.max(s.bytes, prev.get(s.id)?.bytes ?? 0) } : s))
    for (const s of snapshot.segments) if (!live.some((l) => l.id === s.id) && s.id !== 'other') merged.push({ ...s, pending: true })
    return merged.sort((a, b) => b.bytes - a.bytes)
  }, [report, snapshot])
  const colors = useMemo(() => segmentColors(segs), [segs])
  const visible = segs.filter((s) => matches(q, s.label, s.why))
  const h = health(used, total)
  const hovered = segs.find((s) => s.id === hover)
  const measuring = !report || !report.done
  // Ring and bar show the biggest parts; the long tail becomes one calm segment.
  const shape = useMemo(() => {
    const c = compact(segs, total)
    const parts = c.keep.map((s) => ({ id: s.id, value: s.bytes, color: colors.get(s.id)!, label: `${s.label} · ${bytes(s.bytes)}` }))
    if (c.rest > 0) parts.push({ id: '__rest', value: c.rest, color: 'var(--rest)', label: `${c.restCount} smaller areas · ${bytes(c.rest)}` })
    return parts
  }, [segs, total, colors])

  return (
    <Page
      title="Storage"
      subtitle="What’s using each drive, and why."
      search={{ value: q, onChange: setQ, placeholder: 'Search categories' }}
      actions={
        <Button variant="ghost" onClick={refresh} disabled={!!measuring}>
          <RefreshCw size={14} className={measuring ? 'animate-spin' : ''} /> Refresh
        </Button>
      }
    >
      <div className="max-w-[960px]">
        <div className="mb-5 flex flex-wrap gap-2">
          {local.map((d) => {
            const r = d.total ? (d.total - d.free) / d.total : 0
            const on = d.letter === current
            return (
              <button
                key={d.letter}
                onClick={() => setDrive(d.letter)}
                className={cx('flex items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors', on ? 'border-accent-line bg-raised shadow-soft' : 'border-line bg-panel hover:bg-raised')}
              >
                {d.kind === 'fixed' ? <HardDrive size={15} className={on ? 'text-accent' : 'text-muted'} /> : <Usb size={15} className={on ? 'text-accent' : 'text-muted'} />}
                <span>
                  <span className="block text-[13px] font-medium">
                    {d.label} <span className="font-normal text-muted">{d.letter}</span>
                  </span>
                  <span className="mt-1 block h-1 w-28 overflow-hidden rounded-full bg-track">
                    <span className={cx('block h-full rounded-full', r > 0.95 ? 'bg-red' : r > 0.85 ? 'bg-amber' : 'bg-ok')} style={{ width: `${r * 100}%` }} />
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-[auto_1fr] items-center gap-10 rounded-xl border border-line bg-raised p-8">
          <Ring
            size={248}
            thickness={14}
            total={total}
            active={hover}
            onHover={setHover}
            segments={shape}
          >
            {hovered ? (
              <div className="px-8">
                <div className="text-[12px] text-muted">{hovered.label}</div>
                <div className="num font-display text-[28px] leading-tight font-semibold">{bytes(hovered.bytes)}</div>
                <div className="num text-[12px] text-faint">{total ? ((hovered.bytes / total) * 100).toFixed(1) : 0}% of drive</div>
              </div>
            ) : (
              <div>
                <div className="text-[12px] text-muted">Free</div>
                <BigBytes value={free} className="block text-[34px] leading-tight font-semibold" />
                <div className="num text-[12px] text-faint">of {bytes(total)}</div>
              </div>
            )}
          </Ring>

          <div className="min-w-0">
            <Tag tone={h.tone}>{h.label}</Tag>
            <p className="mt-3 font-display text-[22px] leading-snug font-semibold">
              {usedOf(used, total)} <span className="text-muted">used</span>
            </p>
            <p className="mt-1 max-w-[46ch] text-[13.5px] text-muted">{h.note}</p>

            {/* Stacked bar mirrors the ring so proportions read at a glance */}
            <div className="grow mt-6 flex h-3.5 gap-[2px] overflow-hidden rounded-full bg-track">
              {shape.map((s) => (
                <div
                  key={s.id}
                  title={s.label}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  className="h-full first:rounded-l-full transition-[width,opacity,background] duration-700"
                  style={{ width: `${total ? (s.value / total) * 100 : 0}%`, background: s.color, opacity: hover && hover !== s.id ? 0.35 : 1 }}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[12px] text-muted">
              <span className="flex items-center gap-2">{measuring ? (<><Dot /> Measuring {segs.filter((s) => s.pending).length} areas…</>) : `${segs.length} areas`}</span>
              <span className="num">{bytes(free)} free</span>
            </div>

            <div className="mt-6 flex gap-2">
              <Button variant="primary" onClick={() => go('clean')}>
                Clean up
              </Button>
              <Button variant="ghost" onClick={() => current && go('lens', current + '\\')}>
                Explore
              </Button>
            </div>
          </div>
        </div>

        <Changes report={report?.done ? report : snapshot} onOpen={(p) => go('lens', p)} />

        <h2 className="mt-9 mb-2.5 text-[12.5px] font-semibold text-muted">What’s using space</h2>
        <div className="stagger overflow-hidden rounded-xl border border-line bg-raised">
          {visible.map((s, i) => {
            const pct = used ? s.bytes / used : 0
            return (
              <div
                key={s.id}
                onMouseEnter={() => setHover(s.id)}
                onMouseLeave={() => setHover(null)}
                className={cx(
                  'group grid grid-cols-[10px_minmax(0,1fr)_minmax(120px,180px)_76px_88px] items-center gap-x-5 px-5 py-3 transition-colors',
                  i > 0 && 'border-t border-line',
                  hover === s.id && 'bg-hover'
                )}
              >
                <span className="size-2.5 rounded-full" style={{ background: colors.get(s.id) }} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13.5px] font-medium text-ink">{s.label}</span>
                    {s.pending && <Dot />}
                  </div>
                  {s.why && (
                    <p className="mt-px truncate text-[12px] text-muted" title={s.why}>
                      {s.why}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
                    <div className="grow h-full rounded-full transition-[width,background] duration-700" style={{ width: `${Math.max(pct * 100, 1)}%`, background: colors.get(s.id) }} />
                  </div>
                  <span className="num w-10 shrink-0 text-right text-[11.5px] text-muted">{pct >= 0.1 ? (pct * 100).toFixed(0) : (pct * 100).toFixed(1)}%</span>
                </div>
                <span className={cx('num text-right text-[13.5px] font-medium', s.pending ? 'text-muted' : 'text-ink')}>{bytes(s.bytes)}</span>
                <span className="flex justify-end">
                  {s.action && (
                    <button
                      onClick={() => go(s.action!.view, s.action!.path ?? (s.action!.view === 'lens' ? s.paths[0] : undefined))}
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12.5px] font-medium whitespace-nowrap text-accent opacity-75 transition-[opacity,background] group-hover:opacity-100 hover:bg-accent-soft"
                    >
                      {s.action.label}
                      <ArrowRight size={12} />
                    </button>
                  )}
                </span>
              </div>
            )
          })}
          {!segs.length && <div className="px-5 py-6 text-[13px] text-muted">Reading the drive…</div>}
          {segs.length > 0 && !visible.length && <div className="px-5 py-6 text-[13px] text-muted">Nothing matches “{q}”.</div>}
        </div>
      </div>
    </Page>
  )
}

const signed = (n: number) => `${n > 0 ? '+' : '−'}${bytes(Math.abs(n))}`

/** What grew or shrank since the last measurement about a week ago. Nothing to compare, nothing shown. */
function Changes({ report, onOpen }: { report: StorageReport | null; onOpen: (path: string) => void }) {
  const c = report?.changes
  if (!c) return null
  const still = !c.items.length && Math.abs(c.net) < 200 * 1024 ** 2
  return (
    <section className="mt-9">
      <h2 className="mb-2.5 flex items-baseline justify-between text-[12.5px] font-semibold text-muted">
        What changed
        <span className="font-normal text-faint">compared with {ago(c.since)}</span>
      </h2>
      <div className="overflow-hidden rounded-xl border border-line bg-raised">
        <p className={cx('px-5 py-3.5 text-[13.5px]', c.items.length > 0 && 'border-b border-line')}>
          {still ? (
            <span className="text-muted">Nothing much. This drive is about as full as it was.</span>
          ) : (
            <>
              <span className="font-medium">{c.net >= 0 ? `${bytes(c.net)} more in use` : `${bytes(-c.net)} less in use`}</span>
              <span className="text-muted">{c.items[0] && c.items[0].delta > 0 && c.net > 0 ? `, mostly ${c.items[0].label}.` : '.'}</span>
            </>
          )}
        </p>
        {c.items.map((i) => (
          <button
            key={i.path ?? i.label + i.area}
            disabled={!i.path}
            onClick={() => i.path && onOpen(i.path)}
            className="group flex w-full items-center gap-4 border-t border-line px-5 py-2.5 text-left first-of-type:border-t-0 enabled:hover:bg-hover"
          >
            <span className="min-w-0 flex-1 truncate text-[13.5px]">
              {i.label}
              {i.area && i.area !== i.label && <span className="ml-2 text-[12px] text-muted">{i.area}</span>}
            </span>
            <span className={cx('num shrink-0 text-[13px] font-medium', i.delta > 0 ? 'text-ink' : 'text-ok')}>{signed(i.delta)}</span>
            <ArrowRight size={13} className={cx('shrink-0 text-faint', !i.path && 'invisible')} />
          </button>
        ))}
      </div>
    </section>
  )
}
