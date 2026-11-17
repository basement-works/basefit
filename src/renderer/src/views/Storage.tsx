import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, HardDrive, RefreshCw, Usb } from 'lucide-react'
import type { StorageReport, StorageSegment } from '@shared/types'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { BigBytes, Button, Dot, Page, Ring, Tag, matches, rankColor } from '@/components/ui'
import { bytes, cx } from '@/lib/format'
import { load, save } from '@/lib/cache'


export function segmentColors(segments: StorageSegment[]): Map<string, string> {
  // Rank by size: whatever eats the most space is red, the rest walk the spectrum.
  const m = new Map<string, string>()
  let i = 0
  for (const s of [...segments].sort((a, b) => b.bytes - a.bytes)) {
    if (s.id === 'other' || s.id === 'dir:*') m.set(s.id, 'var(--k-other)')
    else m.set(s.id, rankColor(i++))
  }
  return m
}

export function health(used: number, total: number) {
  const r = total ? used / total : 0
  if (r > 0.95) return { tone: 'red' as const, label: 'Critically full', note: 'Windows needs room to update, page memory and save files. Free up space soon.' }
  if (r > 0.85) return { tone: 'amber' as const, label: 'Getting full', note: 'Keeping 15% free helps updates and keeps the drive fast.' }
  return { tone: 'accent' as const, label: 'Healthy', note: 'Plenty of room for updates and new files.' }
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

  return (
    <Page
      title="Storage"
      subtitle="What’s using each drive, and why — with a way to act on each part."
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
                  <span className="mt-1 block h-1 w-28 overflow-hidden rounded-full bg-sunken">
                    <span className={cx('block h-full rounded-full', r > 0.95 ? 'bg-red' : r > 0.85 ? 'bg-amber' : 'bg-accent')} style={{ width: `${r * 100}%` }} />
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-[auto_1fr] items-center gap-10 rounded-2xl border border-line bg-raised p-8">
          <Ring
            size={248}
            thickness={22}
            total={total}
            active={hover}
            onHover={setHover}
            segments={segs.map((s) => ({ id: s.id, value: s.bytes, color: colors.get(s.id)!, label: `${s.label} · ${bytes(s.bytes)}` }))}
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
              {bytes(used)} used <span className="text-muted">of {bytes(total)}</span>
            </p>
            <p className="mt-1 max-w-[46ch] text-[13.5px] text-muted">{h.note}</p>

            {/* Stacked bar mirrors the ring so proportions read at a glance */}
            <div className="grow mt-6 flex h-3.5 gap-[2px] overflow-hidden rounded-full bg-sunken">
              {segs.map((s) => (
                <div
                  key={s.id}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  className="h-full transition-[width,opacity,background] duration-700"
                  style={{ width: `${total ? (s.bytes / total) * 100 : 0}%`, background: colors.get(s.id), opacity: hover && hover !== s.id ? 0.35 : 1 }}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[12px] text-muted">
              <span className="flex items-center gap-2">{measuring ? (<><Dot /> Measuring {segs.filter((s) => s.pending).length} areas…</>) : `${segs.length} areas measured`}</span>
              <span className="num">{bytes(free)} free</span>
            </div>

            <div className="mt-6 flex gap-2">
              <Button variant="primary" onClick={() => go('clean')}>
                Find junk to clean
              </Button>
              <Button variant="ghost" onClick={() => current && go('lens', current + '\\')}>
                Explore in Space Lens
              </Button>
            </div>
          </div>
        </div>

        <h2 className="mt-9 mb-2.5 text-[12.5px] font-semibold text-muted">What’s using space</h2>
        <div className="stagger overflow-hidden rounded-2xl border border-line bg-raised">
          {visible.map((s, i) => {
            const pct = used ? s.bytes / used : 0
            return (
              <div
                key={s.id}
                onMouseEnter={() => setHover(s.id)}
                onMouseLeave={() => setHover(null)}
                className={cx('group grid grid-cols-[14px_1fr_170px_86px_auto] items-center gap-4 px-5 py-3.5 transition-colors', i > 0 && 'border-t border-line', hover === s.id && 'bg-panel')}
              >
                <span className="size-3 rounded-[4px]" style={{ background: colors.get(s.id) }} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="truncate">{s.label}</span>
                    {s.pending && <Dot />}
                  </div>
                  {s.why && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{s.why}</p>}
                </div>
                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                    <div className="grow h-full rounded-full transition-[width,background] duration-700" style={{ width: `${pct * 100}%`, background: colors.get(s.id) }} />
                  </div>
                  <div className="num mt-1 text-[11.5px] text-faint">{(pct * 100).toFixed(1)}% of used</div>
                </div>
                <span className={cx('num text-right text-[13.5px]', s.pending ? 'text-faint' : 'text-ink-2')}>{bytes(s.bytes)}</span>
                <span className="w-[136px] text-right">
                  {s.action && (
                    <button
                      onClick={() => go(s.action!.view, s.action!.path ?? (s.action!.view === 'lens' ? s.paths[0] : undefined))}
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent opacity-70 transition-opacity group-hover:opacity-100"
                    >
                      {s.action.label} <ArrowRight size={13} />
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
