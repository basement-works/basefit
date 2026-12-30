import { useCallback, useEffect, useMemo, useState } from 'react'
import { Copy, File, FolderOpen } from 'lucide-react'
import type { DuplicateGroup, FinderProgress, FoundFile, TrashResult } from '@shared/types'
import { api } from '@/lib/api'
import { useApp } from '@/lib/store'
import { ago, bytes, count, cx } from '@/lib/format'
import { BigBytes, Button, Checkbox, Empty, Indeterminate, Tag, matches } from './ui'
import { Notice, REASON } from './Notice'

type Mode = FinderProgress['mode']

/** Large files and duplicates share one shape: scan, tick what you don't need, move it to the bin. */
export function Finder({ dir, mode, query }: { dir: string; mode: Mode; query: string }) {
  const go = useApp((s) => s.go)
  const [busy, setBusy] = useState(true)
  const [stopped, setStopped] = useState(false)
  const [progress, setProgress] = useState<FinderProgress | null>(null)
  const [files, setFiles] = useState<FoundFile[]>([])
  const [groups, setGroups] = useState<DuplicateGroup[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [moving, setMoving] = useState(false)
  const [outcome, setOutcome] = useState<TrashResult | null>(null)
  const [run, setRun] = useState(0)

  useEffect(() => {
    let live = true
    setBusy(true)
    setStopped(false)
    setProgress(null)
    setPicked(new Set())
    const off = api.finder.onProgress((p) => live && p.mode === mode && setProgress(p))
    const job = mode === 'large' ? api.finder.large(dir).then((f) => live && setFiles(f)) : api.finder.duplicates(dir).then((g) => live && setGroups(g))
    job.catch(() => {}).finally(() => live && setBusy(false))
    return () => {
      live = false
      off()
      api.finder.cancel()
    }
  }, [dir, mode, run])

  const toggle = (paths: string[], on: boolean) =>
    setPicked((p) => {
      const next = new Set(p)
      for (const x of paths) on ? next.add(x) : next.delete(x)
      return next
    })

  const shownFiles = useMemo(() => files.filter((f) => matches(query, f.name, f.dir)), [files, query])
  const shownGroups = useMemo(() => groups.filter((g) => g.files.some((f) => matches(query, f.name, f.dir))), [groups, query])
  const total = mode === 'large' ? files.reduce((s, f) => s + f.bytes, 0) : groups.reduce((s, g) => s + g.bytes * (g.files.length - 1), 0)
  const size = useMemo(() => new Map([...files, ...groups.flatMap((g) => g.files)].map((f) => [f.path, f.bytes])), [files, groups])
  const pickedBytes = [...picked].reduce((s, p) => s + (size.get(p) ?? 0), 0)
  const extras = groups.flatMap((g) => g.files.slice(1).map((f) => f.path))
  const allExtras = extras.length > 0 && extras.every((p) => picked.has(p))

  const move = useCallback(async () => {
    setMoving(true)
    try {
      const r = await api.finder.trash(mode, [...picked])
      const gone = new Set(r.moved.map((f) => f.path))
      setFiles((fs) => fs.filter((f) => !gone.has(f.path)))
      setGroups((gs) => gs.map((g) => ({ ...g, files: g.files.filter((f) => !gone.has(f.path)) })).filter((g) => g.files.length > 1))
      setPicked(new Set())
      setOutcome(r)
    } finally {
      setMoving(false)
    }
  }, [mode, picked])

  if (busy)
    return (
      <div>
        <p className="font-display text-[22px] font-semibold">{mode === 'large' ? 'Looking for large files' : 'Looking for duplicates'}</p>
        <p className="mt-1.5 h-5 truncate text-[13px] text-muted">{progress?.current ?? 'Getting ready…'}</p>
        <Indeterminate className="mt-5" />
        <div className="mt-5 flex items-center justify-between text-[13px] text-muted">
          <span>{mode === 'large' && progress?.found ? `${count(progress.found, 'file')} · ${bytes(progress.bytes)} so far` : 'Apps and Windows are left out.'}</span>
          <Button size="sm" variant="ghost" onClick={() => { setStopped(true); api.finder.cancel() }}>
            Stop
          </Button>
        </div>
      </div>
    )

  const nothing = mode === 'large' ? !files.length : !groups.length
  return (
    <div>
      {outcome && (
        <Notice onClose={() => setOutcome(null)} action={outcome.moved.length ? ['Restore', () => go('recovery')] : undefined}>
          {outcome.moved.length > 0 && `${count(outcome.moved.length, 'file')} moved to the Recycle Bin. The space comes back when you empty it. `}
          {outcome.failed.length > 0 && `${count(outcome.failed.length, 'file')} stayed: ${REASON[outcome.failed[0].reason]}`}
        </Notice>
      )}
      {nothing ? (
        <Empty icon={mode === 'large' ? <File size={18} /> : <Copy size={18} />} title={stopped ? 'Stopped' : mode === 'large' ? 'No large files here' : 'No duplicates here'}>
          <p>{stopped ? 'Nothing found up to that point.' : mode === 'large' ? 'Nothing over 100 MB among your own files.' : 'Every file over 1 MB is one of a kind.'}</p>
          <Button size="sm" className="mt-4" onClick={() => setRun(run + 1)}>
            Look again
          </Button>
        </Empty>
      ) : (
        <>
          <div className="flex items-end justify-between gap-6 pb-6">
            <div>
              <BigBytes value={total} className="text-[44px] leading-none font-semibold" />
              <p className="mt-2 text-[13px] text-muted">
                {mode === 'large' ? `in ${count(files.length, 'large file')}` : `in extra copies of ${count(groups.length, 'file')}`}
                {stopped && ' · stopped early'}
              </p>
            </div>
            <div className="flex gap-2">
              {mode === 'duplicates' && (
                <Button variant="ghost" onClick={() => setPicked(allExtras ? new Set() : new Set(extras))}>
                  {allExtras ? 'Clear' : 'Select extras'}
                </Button>
              )}
              <Button variant="primary" disabled={!picked.size || moving} onClick={move}>
                {moving ? 'Moving…' : picked.size ? `Move ${bytes(pickedBytes)} to Recycle Bin` : 'Move to Recycle Bin'}
              </Button>
            </div>
          </div>

          {mode === 'large' ? (
            <div className="overflow-hidden rounded-xl border border-line bg-raised">
              {shownFiles.map((f, i) => (
                <Row key={f.path} f={f} line={i > 0} on={picked.has(f.path)} onChange={(v) => toggle([f.path], v)} aside={bytes(f.bytes)} />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {shownGroups.map((g) => (
                <div key={g.id} className="overflow-hidden rounded-xl border border-line bg-raised">
                  <div className="flex items-baseline justify-between gap-4 px-4 pt-3 pb-1.5">
                    <span className="truncate font-medium">{g.files[0].name}</span>
                    <span className="num shrink-0 text-[12.5px] text-muted">
                      {g.files.length} × {bytes(g.bytes)}
                    </span>
                  </div>
                  {g.files.map((f, i) => {
                    // The last copy left can't be ticked.
                    const last = !picked.has(f.path) && g.files.filter((x) => !picked.has(x.path)).length === 1
                    return <Row key={f.path} f={f} compact on={picked.has(f.path)} disabled={last} onChange={(v) => toggle([f.path], v)} aside={i === 0 ? <Tag tone="ok">Keep</Tag> : null} />
                  })}
                </div>
              ))}
            </div>
          )}
          {query && !(mode === 'large' ? shownFiles : shownGroups).length && <p className="py-8 text-center text-[13px] text-muted">Nothing matches “{query}”.</p>}
        </>
      )}
    </div>
  )
}

function Row({ f, on, onChange, line, compact, disabled, aside }: { f: FoundFile; on: boolean; onChange: (v: boolean) => void; line?: boolean; compact?: boolean; disabled?: boolean; aside: React.ReactNode }) {
  return (
    <div onClick={() => !disabled && onChange(!on)} className={cx('group flex items-center gap-3.5 px-4', compact ? 'py-1.5 last:pb-3' : 'py-2.5', line && 'border-t border-line', !disabled && 'cursor-pointer hover:bg-hover')}>
      <span className={cx(disabled && 'pointer-events-none opacity-30')} title={disabled ? 'One copy always stays' : undefined}>
        <Checkbox state={on} onChange={(v) => !disabled && onChange(v)} label={f.path} />
      </span>
      <div className="min-w-0 flex-1">
        {!compact && <div className="truncate text-[13.5px]">{f.name}</div>}
        <div className={cx('truncate text-[12px]', compact ? 'text-ink-2' : 'text-faint')} title={f.path}>
          {compact && f.name ? f.path : f.dir}
        </div>
      </div>
      <span className="hidden w-24 shrink-0 text-right text-[12px] text-faint lg:block">{ago(f.modified)}</span>
      <button
        title="Show in Explorer"
        aria-label="Show in Explorer"
        onClick={(e) => {
          e.stopPropagation()
          api.sys.reveal(f.path)
        }}
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100"
      >
        <FolderOpen size={14} />
      </button>
      <span className="num flex w-20 shrink-0 justify-end text-right text-[13px] text-ink-2">{aside}</span>
    </div>
  )
}
