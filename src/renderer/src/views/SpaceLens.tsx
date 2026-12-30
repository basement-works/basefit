import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, File, Lock, Folder, FolderOpen, Trash2, ArrowUp } from 'lucide-react'
import type { LensEntry, RemoveReason } from '@shared/types'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { BigBytes, Button, Dialog, Dot, Page, Segmented, matches, rankColor } from '@/components/ui'
import { Finder } from '@/components/Finder'
import { Notice, REASON } from '@/components/Notice'
import { DriveRow } from './Overview'
import { ago, bytes, count, cx } from '@/lib/format'
import { load, save } from '@/lib/cache'
import { compact } from '@/lib/segments'

type Mode = 'folders' | 'large' | 'duplicates'

export default function SpaceLens() {
  const { drives, lensStart, lensReq, go } = useApp()
  const [mode, setMode] = useState<Mode>('folders')
  const [note, setNote] = useState<{ text: string; restore?: boolean } | null>(null)
  /** The Recycle Bin couldn't take it, so only a permanent delete is left. */
  const [noBin, setNoBin] = useState(false)
  const [dir, setDir] = useState<string | null>(lensStart)
  const [entries, setEntries] = useState<LensEntry[]>([])
  const [confirm, setConfirm] = useState<LensEntry | null>(null)
  const [q, setQ] = useState('')
  const token = useRef(0)

  // Last-known sizes for this folder, so revisits render instantly and then refine.
  const known = useRef<Record<string, number>>({})
  const current = useRef<string | null>(null)

  const open = useCallback(async (p: string) => {
    setDir(p)
    setQ('')
    setNote(null)
    current.current = p
    known.current = load<Record<string, number>>(`lens:${p.toLowerCase()}`) ?? {}
    const prior = Object.entries(known.current)
    setEntries(
      prior.map(([path, bytes]) => ({ name: path.split('\\').pop() || path, path, isDir: true, bytes, files: 0, modified: 0, pending: true }))
    )
    const r = await api.lens.open(p)
    if (current.current !== p) return
    token.current = r.token
    setEntries(r.entries.map((e) => (e.pending ? { ...e, bytes: Math.max(e.bytes, known.current[e.path] ?? 0) } : e)))
  }, [])

  useEffect(() => {
    if (!lensStart) return
    setMode('folders')
    open(lensStart)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lensReq, open])

  useEffect(() => {
    const off = api.lens.onUpdate((u) => {
      if (u.token !== token.current) return
      const e = u.entry.pending ? { ...u.entry, bytes: Math.max(u.entry.bytes, known.current[u.entry.path] ?? 0) } : u.entry
      setEntries((prev) => {
        const next = prev.map((x) => (x.path === e.path ? e : x))
        if (!e.pending && current.current && next.every((x) => !x.pending)) {
          save(`lens:${current.current.toLowerCase()}`, Object.fromEntries(next.map((x) => [x.path, x.bytes])))
        }
        return next
      })
    })
    return () => {
      off()
      api.lens.cancel()
    }
  }, [])

  const sorted = useMemo(() => [...entries].sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name)), [entries])
  const visible = useMemo(() => sorted.filter((e) => matches(q, e.name)), [sorted, q])
  const rank = useMemo(() => new Map(sorted.map((e, i) => [e.path, i])), [sorted])
  const total = entries.reduce((s, e) => s + e.bytes, 0)
  const pending = entries.filter((e) => e.pending).length
  const max = sorted[0]?.bytes || 1

  const ask = (e: LensEntry) => {
    setNoBin(false)
    setConfirm(e)
  }
  const remove = async (target: LensEntry, forever: boolean) => {
    const r = await (forever ? api.lens.remove(target.path) : api.lens.trash(target.path))
    if (!r.ok && r.reason === 'no-bin') return setNoBin(true)
    setConfirm(null)
    if (r.ok) setEntries((prev) => prev.filter((x) => x.path !== target.path))
    setNote(
      r.ok
        ? forever
          ? { text: `${target.name} deleted, ${bytes(r.bytes)} freed.` }
          : { text: `${target.name} moved to the Recycle Bin. The space comes back when you empty it.`, restore: true }
        : { text: `${target.name} is still there. ${REASON[r.reason as RemoveReason]}` }
    )
    useApp.getState().refreshDrives()
    useApp.setState({ settings: await api.settings.get() })
  }

  const crumbs = useMemo(() => {
    if (!dir) return []
    const parts = dir.replace(/\\$/, '').split('\\')
    return parts.map((p, i) => ({ name: i === 0 ? p : p, path: parts.slice(0, i + 1).join('\\') + (i === 0 ? '\\' : '') }))
  }, [dir])

  const trail = crumbs.length > 4 ? [crumbs[0], { name: '…', path: crumbs[crumbs.length - 3].path }, ...crumbs.slice(-2)] : crumbs

  const up = () => {
    if (crumbs.length > 1) open(crumbs[crumbs.length - 2].path)
    else setDir(null)
  }

  if (!dir)
    return (
      <Page search={{ value: q, onChange: setQ, placeholder: 'Search drives' }} title="Space Lens" subtitle="Pick a drive.">
        <div className="max-w-[860px] overflow-hidden rounded-xl border border-line bg-raised">
          {drives.filter((d) => matches(q, d.label, d.letter))
            .filter((d) => d.kind !== 'network')
            .map((d, i) => (
              <DriveRow key={d.letter} d={d} first={i === 0} onOpen={() => open(d.letter + '\\')} />
            ))}
        </div>
        <Button className="mt-4" variant="ghost" onClick={async () => {
          const p = await api.sys.pickFolder()
          if (p) open(p)
        }}>
          <FolderOpen size={15} /> Choose a folder…
        </Button>
      </Page>
    )

  return (
    <Page
      title="Space Lens"
      search={{ value: q, onChange: setQ, placeholder: mode === 'folders' ? 'Search this folder' : 'Search these files' }}
      subtitle={
        <span className="mt-0.5 flex items-center gap-0.5 text-[13px]">
          <button
            onClick={up}
            title="Up one folder"
            aria-label="Up one folder"
            className="mr-1.5 grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-raised text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
          >
            <ArrowUp size={14} />
          </button>
          <button onClick={() => setDir(null)} className="rounded px-1 hover:bg-hover hover:text-ink">
            Drives
          </button>
          {/* A deep path folds in the middle, so the folder you're in is always in view. */}
          {trail.map((c, i) => (
            <span key={c.path} className="flex items-center gap-0.5">
              <ChevronRight size={13} className="text-faint" />
              <button onClick={() => open(c.path)} className={cx('max-w-[180px] truncate rounded px-1 hover:bg-hover hover:text-ink', i === trail.length - 1 && 'font-medium text-ink')}>
                {c.name}
              </button>
            </span>
          ))}
        </span>
      }
    >
      <div className="max-w-[860px]">
        <div className="mb-6">
          <Segmented<Mode>
            label="Show"
            value={mode}
            options={[
              ['folders', 'Folders'],
              ['large', 'Large files'],
              ['duplicates', 'Duplicates']
            ]}
            onChange={(m) => {
              setMode(m)
              setQ('')
            }}
          />
        </div>
        {mode !== 'folders' ? (
          <Finder key={`${mode}:${dir}`} dir={dir} mode={mode} query={q} />
        ) : (
        <>
        {note && (
          <Notice onClose={() => setNote(null)} action={note.restore ? ['Restore', () => go('recovery')] : undefined}>
            {note.text}
          </Notice>
        )}
        <div className="flex items-end justify-between pb-5">
          <div>
            <BigBytes value={total} className="text-[44px] leading-none font-semibold" />
            <p className="mt-2 flex items-center gap-2 text-[13px] text-muted">
              {count(entries.length, 'item')}
              {pending > 0 && (
                <>
                  <Dot /> measuring {pending}
                </>
              )}
            </p>
          </div>
        </div>

        {/* Composition strip: the ten largest children at a glance */}
        <div className="grow flex h-3.5 gap-[2px] overflow-hidden rounded-full bg-track">
          {total > 0 &&
            (() => {
              const c = compact(sorted.map((e) => ({ ...e, id: e.path })), total)
              return (
                <>
                  {c.keep.map((e, i) => (
                    <div
                      key={e.path}
                      title={`${e.name} · ${bytes(e.bytes)}`}
                      className="h-full transition-[width,background] duration-700 ease-out"
                      style={{ width: `${(e.bytes / total) * 100}%`, background: rankColor(i) }}
                    />
                  ))}
                  {c.rest > 0 && (
                    <div className="h-full transition-[width] duration-700" style={{ width: `${(c.rest / total) * 100}%`, background: 'var(--rest)' }} title={`${c.restCount} more · ${bytes(c.rest)}`} />
                  )}
                </>
              )
            })()}
        </div>
        <div className="mt-3 mb-6 flex flex-wrap gap-x-4 gap-y-1.5">
          {total > 0 &&
            sorted
              .slice(0, 6)
              .filter((e) => e.bytes > 0)
              .map((e, i) => (
                <span key={e.path} className="flex items-center gap-1.5 text-[12px] text-muted">
                  <span className="size-2 rounded-full" style={{ background: rankColor(i) }} />
                  <span className="max-w-[160px] truncate text-ink-2">{e.name}</span>
                  <span className="num">{((e.bytes / total) * 100).toFixed(0)}%</span>
                </span>
              ))}
        </div>

        <div className="stagger overflow-hidden rounded-xl border border-line bg-raised">
          {visible.map((e, i) => (
            <div
              key={e.path}
              onClick={() => e.isDir && open(e.path)}
              className={cx('group flex items-center gap-3.5 px-4 py-2.5', i > 0 && 'border-t border-line', e.isDir && 'cursor-pointer hover:bg-hover')}
            >
              {e.isDir ? <Folder size={16} className="shrink-0" style={{ color: rankColor(rank.get(e.path) ?? 99) }} strokeWidth={1.8} /> : <File size={16} className="shrink-0" style={{ color: rankColor(rank.get(e.path) ?? 99) }} strokeWidth={1.8} />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px]">{e.name}</div>
                <div className="mt-1 h-1 max-w-[320px] overflow-hidden rounded-full bg-track">
                  <div className={cx('grow h-full rounded-full transition-[width,background] duration-500', e.pending && 'opacity-60')} style={{ width: `${(e.bytes / max) * 100}%`, background: rankColor(rank.get(e.path) ?? 99) }} />
                </div>
              </div>
              <span className="hidden w-28 shrink-0 text-right text-[12px] text-faint lg:block">{e.modified ? ago(e.modified) : ''}</span>
              <div className="flex w-[64px] shrink-0 justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                <IconBtn title="Show in Explorer" onClick={() => api.sys.reveal(e.path)}>
                  <FolderOpen size={14} />
                </IconBtn>
                {e.locked ? (
                  <span title="Protected. Basefit leaves this alone." className="grid size-7 place-items-center text-faint">
                    <Lock size={13} />
                  </span>
                ) : (
                  <IconBtn title="Remove…" onClick={() => ask(e)}>
                    <Trash2 size={14} />
                  </IconBtn>
                )}
              </div>
              <span className={cx('num w-20 shrink-0 text-right text-[13px]', e.pending ? 'text-faint' : 'text-ink-2')}>{bytes(e.bytes)}</span>
            </div>
          ))}
          {!entries.length && <div className="px-4 py-6 text-center text-[13px] text-muted">Empty or not accessible.</div>}
          {entries.length > 0 && !visible.length && <div className="px-4 py-6 text-center text-[13px] text-muted">Nothing here matches “{q}”.</div>}
        </div>
        </>
        )}
      </div>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        {confirm && (
          <>
            <h3 className="font-display text-[18px] font-semibold">{noBin ? 'Delete permanently?' : 'Move to Recycle Bin?'}</h3>
            <p className="mt-1.5 text-[13.5px] text-muted">
              <span className="font-medium text-ink">{confirm.name}</span> · {bytes(confirm.bytes)}. {noBin ? 'This can’t be undone.' : 'You can restore it until you empty the bin.'}
            </p>
            <p className="selectable mt-3 truncate rounded-lg bg-panel px-3 py-2 font-mono text-[11.5px] text-muted">{confirm.path}</p>
            <div className="mt-6 flex items-center gap-2">
              {!noBin && (
                <button className="mr-auto rounded-md py-1 text-[12.5px] text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => setNoBin(true)}>
                  Delete permanently…
                </button>
              )}
              <Button variant="ghost" className={noBin ? 'ml-auto' : undefined} onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button key={String(noBin)} variant="primary" autoFocus={!noBin} onClick={() => remove(confirm, noBin)}>
                {noBin ? 'Delete permanently' : 'Move to Recycle Bin'}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </Page>
  )
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className="grid size-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
    >
      {children}
    </button>
  )
}
