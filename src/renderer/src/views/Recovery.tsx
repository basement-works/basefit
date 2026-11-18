import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, ArchiveRestore, ArrowLeft, ArrowRight, Bug, Check, Clock, ShieldCheck, Stethoscope, Usb, Wifi, Wrench, CheckCircle2, FileWarning, FolderOpen, HardDrive, History, LifeBuoy, MonitorCog, ScanSearch, ShieldAlert, Trash2 } from 'lucide-react'
import type { BinItem, DamagedFile, DamageScanProgress, Drive, HiddenItem, LostFile, RecoveryResult, RepairOutcome, ShadowCopy } from '@shared/types'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { ago, bytes, count, cx } from '@/lib/format'
import { Button, Checkbox, Dialog, Dot, Empty, Indeterminate, Meter, Page, Section, Tag, matches } from '@/components/ui'
import { Mascot } from '@/components/Mascot'

type Tab = 'bin' | 'versions' | 'damaged' | 'drives' | 'windows' | 'undelete'

interface Tool {
  id: Tab
  label: string
  icon: typeof LifeBuoy
  /** One of the ranked palette colours, used for the tool's tile. */
  color: string
  blurb: string
  about: string
}

const tint = (color: string, pct = 16) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

const GET_BACK: Tool[] = [
  { id: 'bin', label: 'Recycle Bin', icon: Trash2, color: 'var(--r6)', blurb: 'Put deleted files back where they were.', about: 'Files you deleted normally wait here until the bin is emptied — and Clean up empties it, so rescue what you need first.' },
  { id: 'versions', label: 'Previous versions', icon: History, color: 'var(--r8)', blurb: 'Pull lost files out of Windows snapshots.', about: 'Compares a folder with the snapshots Windows keeps. Even Shift+Deleted files can come back.' },
  { id: 'undelete', label: 'Deep undelete', icon: ScanSearch, color: 'var(--r5)', blurb: 'Dig deleted files out of the drive itself.', about: 'For emptied bins, Shift+Delete and quick formats. Powered by Microsoft’s free Windows File Recovery.' }
]

const FIX: Tool[] = [
  { id: 'damaged', label: 'Damaged files', icon: FileWarning, color: 'var(--r1)', blurb: 'Find broken photos, videos and documents.', about: 'Spots empty, cut-off and mislabelled files, and repairs what it can as a separate copy.' },
  { id: 'drives', label: 'Drive repair', icon: HardDrive, color: 'var(--r2)', blurb: 'Fix drive errors and the shortcut virus.', about: 'For drives that show errors, ask to be formatted, or suddenly look empty.' },
  { id: 'windows', label: 'Windows repair', icon: MonitorCog, color: 'var(--r7)', blurb: 'Replace damaged Windows system files.', about: 'When Windows crashes or updates won’t install. Your own files aren’t touched.' }
]

const TOOLS = [...GET_BACK, ...FIX]

function Tile({ icon: Icon, color, size = 44 }: { icon: typeof LifeBuoy; color: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, background: tint(color), color }}>
      <Icon size={Math.round(size * 0.44)} strokeWidth={1.8} />
    </span>
  )
}

export default function Recovery() {
  const [tab, setTab] = useState<Tab | null>(null)
  // Tools stay mounted once opened, so a long repair keeps running while you look elsewhere.
  const [seen, setSeen] = useState<Set<Tab>>(new Set())
  const [q, setQ] = useState('')
  const open = (t: Tab | null) => {
    setTab(t)
    setQ('')
    if (t) setSeen((s) => new Set(s).add(t))
  }
  const tool = TOOLS.find((t) => t.id === tab)
  const searchable = tab === 'bin' || tab === 'versions' || tab === 'damaged'

  return (
    <Page
      title={tool ? tool.label : 'Recovery'}
      subtitle={
        tool ? (
          <button onClick={() => open(null)} className="no-drag inline-flex items-center gap-1 text-muted transition-colors hover:text-ink">
            <ArrowLeft size={14} /> All recovery tools
          </button>
        ) : (
          'Get lost files back. Fix broken ones.'
        )
      }
      search={searchable ? { value: q, onChange: setQ, placeholder: 'Search files' } : undefined}
    >
      <div className="max-w-[920px]">
        {!tool && <Hub onOpen={open} />}
        {tool && (
          <div key={tool.id} className="rise mb-9 flex items-center gap-4">
            <Tile icon={tool.icon} color={tool.color} size={48} />
            <p className="max-w-[60ch] text-[14px] leading-relaxed text-ink-2">{tool.about}</p>
          </div>
        )}
        {TOOLS.map((t) =>
          seen.has(t.id) ? (
            <div key={t.id} hidden={t.id !== tab}>
              {t.id === 'bin' && <BinPanel q={q} />}
              {t.id === 'versions' && <VersionsPanel q={q} />}
              {t.id === 'damaged' && <DamagedPanel q={q} />}
              {t.id === 'drives' && <DrivesPanel />}
              {t.id === 'windows' && <WindowsPanel />}
              {t.id === 'undelete' && <UndeletePanel />}
            </div>
          ) : null
        )}
      </div>
    </Page>
  )
}

function Hub({ onOpen }: { onOpen: (t: Tab) => void }) {
  const jobs = useApp((s) => s.recoveryJobs)
  const isAdmin = useApp((s) => !!s.info?.isAdmin)
  const [bin, setBin] = useState<BinItem[] | null>(null)
  const [shadows, setShadows] = useState<number | null>(null)
  useEffect(() => {
    api.recovery.bin().then(setBin)
    api.recovery.shadows().then((r) => setShadows(r.admin ? r.shadows.length : null))
  }, [])

  const status = (id: Tab): ReactNode => {
    if (jobs.includes(id))
      return (
        <span className="flex items-center gap-2 text-accent">
          <Dot /> Working on it…
        </span>
      )
    if (id === 'bin' && bin) return bin.length ? `${count(bin.length, 'item')} · ${bytes(bin.reduce((a, b) => a + b.bytes, 0))}` : 'Empty'
    if (id === 'versions') return !isAdmin ? 'Needs administrator' : shadows === null ? null : shadows ? count(shadows, 'snapshot') : 'No snapshots yet'
    return null
  }

  const grid = (tools: Tool[]) => (
    <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
      {tools.map((t) => {
        const st = status(t.id)
        return (
          <button
            key={t.id}
            onClick={() => onOpen(t.id)}
            className="group flex min-h-[172px] flex-col rounded-2xl border border-line bg-raised p-5 text-left transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-soft"
          >
            <div className="flex items-start justify-between">
              <Tile icon={t.icon} color={t.color} />
              <ArrowRight size={16} className="text-faint opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" />
            </div>
            <p className="mt-4 text-[15px] font-semibold tracking-[-0.01em]">{t.label}</p>
            <p className="mt-1 text-[13px] leading-snug text-muted">{t.blurb}</p>
            {st && <div className="mt-auto pt-4 text-[12px] font-medium text-faint">{st}</div>}
          </button>
        )
      })}
    </div>
  )

  return (
    <>
      <div
        className="rise mb-10 flex items-center gap-5 rounded-2xl border border-line p-6"
        style={{ background: `linear-gradient(115deg, ${tint('var(--accent)', 14)}, transparent 75%)` }}
      >
        <Mascot mood="happy" size={56} className="text-ink" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <p className="font-display text-[19px] font-semibold tracking-[-0.015em]">Lost something? Let’s look.</p>
            <Tag tone="amber">Beta</Tag>
          </div>
          <p className="mt-1 max-w-[58ch] text-[13.5px] text-muted">Your originals are never overwritten — restores and repairs are always written as new files.</p>
        </div>
      </div>
      <Section label="Get files back">{grid(GET_BACK)}</Section>
      <Section label="Fix what’s broken" className="mt-10">
        {grid(FIX)}
      </Section>
    </>
  )
}

/* ------------------------------------------------------------------ shared */

function Notice({ tone, children, action }: { tone: 'ok' | 'amber' | 'red' | 'neutral'; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'neutral' ? LifeBuoy : AlertTriangle
  return (
    <div
      className={cx(
        'rise mb-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-[13.5px]',
        tone === 'ok' && 'border-ok/30 bg-ok-soft text-ink',
        tone === 'amber' && 'border-amber/30 bg-amber-soft text-ink',
        tone === 'red' && 'border-red/30 bg-red-soft text-ink',
        tone === 'neutral' && 'border-line bg-raised text-ink-2'
      )}
    >
      <Icon size={16} className={cx('mt-0.5 shrink-0', tone === 'ok' && 'text-ok', tone === 'amber' && 'text-amber', tone === 'red' && 'text-red', tone === 'neutral' && 'text-muted')} />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

function ResultNotice({ result, verb, onClose }: { result: RecoveryResult; verb: string; onClose: () => void }) {
  const first = result.written?.[0]
  return (
    <Notice
      tone={result.failed.length ? (result.done ? 'amber' : 'red') : 'ok'}
      action={
        <div className="flex shrink-0 gap-1">
          {first && (
            <Button size="sm" variant="ghost" onClick={() => api.sys.reveal(first)}>
              Show
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onClose}>
            Dismiss
          </Button>
        </div>
      }
    >
      <p className="font-medium">
        {verb} {count(result.done, 'item')}
        {result.failed.length ? ` · ${result.failed.length} couldn’t be` : ''}
      </p>
      {result.failed.slice(0, 4).map((f) => (
        <p key={f.path} className="mt-0.5 truncate font-mono text-[12px] text-muted" title={f.path}>
          {f.reason} — {f.path}
        </p>
      ))}
    </Notice>
  )
}

function OutcomeNotice({ outcome }: { outcome: RepairOutcome }) {
  const tone = outcome.state === 'clean' || outcome.state === 'fixed' || outcome.state === 'scheduled' ? 'ok' : outcome.state === 'problems' ? 'amber' : 'red'
  return (
    <Notice tone={tone}>
      <p className="font-medium">{outcome.summary}</p>
      {outcome.output && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[12.5px] text-muted hover:text-ink">Details</summary>
          <pre className="selectable mt-2 max-h-64 overflow-auto rounded-lg bg-sunken p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-2">{outcome.output}</pre>
        </details>
      )}
    </Notice>
  )
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-xl border border-line bg-raised">{children}</div>
}

function Row({ first, children, onClick }: { first: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('flex items-center gap-3.5 px-4 py-3', !first && 'border-t border-line', onClick && 'cursor-pointer hover:bg-hover/50')}>
      {children}
    </div>
  )
}

function useSelection<T>(items: T[], key: (t: T) => string, selectable: (t: T) => boolean = () => true) {
  const [sel, setSel] = useState<Set<string>>(new Set())
  const pickable = items.filter(selectable)
  const all = pickable.length > 0 && pickable.every((i) => sel.has(key(i)))
  const some = pickable.some((i) => sel.has(key(i)))
  return {
    sel,
    has: (t: T) => sel.has(key(t)),
    toggle: (t: T, v: boolean) =>
      setSel((s) => {
        const n = new Set(s)
        v ? n.add(key(t)) : n.delete(key(t))
        return n
      }),
    allState: (all ? true : some ? 'mixed' : false) as boolean | 'mixed',
    setAll: (v: boolean) => setSel(v ? new Set(pickable.map(key)) : new Set()),
    picked: items.filter((i) => sel.has(key(i))),
    clear: () => setSel(new Set())
  }
}

/** Marks a long-running job so the sidebar shows a dot while you're on another page. */
function useJob(id: string, active: boolean) {
  useEffect(() => {
    useApp.getState().setRecoveryJob(id, active)
    return () => useApp.getState().setRecoveryJob(id, false)
  }, [id, active])
}

function useProgress(active: boolean) {
  const [p, setP] = useState<DamageScanProgress | null>(null)
  useEffect(() => {
    if (!active) return
    setP(null)
    return api.recovery.onProgress(setP)
  }, [active])
  return p
}

function FolderPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <button
      onClick={async () => {
        const p = await api.sys.pickFolder()
        if (p) onChange(p)
      }}
      className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line-strong bg-panel px-3 text-left text-[13px] hover:border-muted"
    >
      <FolderOpen size={15} className="shrink-0 text-muted" />
      <span className={cx('truncate font-mono text-[12.5px]', value ? 'text-ink' : 'text-faint')}>{value || 'Choose a folder…'}</span>
    </button>
  )
}

function DrivePicker({ drives, value, onChange }: { drives: Drive[]; value: string; onChange: (l: string) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
      {drives.map((d) => {
        const on = value === d.letter
        const external = d.kind !== 'fixed'
        const ratio = d.total ? (d.total - d.free) / d.total : 0
        return (
          <button
            key={d.letter}
            onClick={() => onChange(d.letter)}
            aria-pressed={on}
            className={cx(
              'flex flex-col gap-3.5 rounded-2xl border p-4 text-left transition-[border-color,box-shadow,background] duration-200',
              on ? 'border-accent bg-accent-soft shadow-[0_0_0_1px_var(--accent)]' : 'border-line bg-raised hover:border-line-strong hover:shadow-soft'
            )}
          >
            <div className="flex items-center gap-3">
              <Tile icon={external ? Usb : HardDrive} color={on ? 'var(--accent)' : 'var(--muted)'} size={38} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-[17px] leading-none font-semibold tracking-[-0.01em]">{d.letter}</p>
                <p className="mt-1 truncate text-[12.5px] text-muted">{d.label}</p>
              </div>
              <CheckCircle2 size={17} className={cx('shrink-0 text-accent transition-opacity', on ? 'opacity-100' : 'opacity-0')} />
            </div>
            <Meter value={ratio} tone={on ? 'accent' : 'ink'} />
            <div className="flex justify-between gap-2 text-[11.5px] text-faint">
              <span className="num truncate">{bytes(d.free)} free</span>
              <span className="shrink-0">
                {external ? 'External' : 'Internal'} · {d.fileSystem || '—'}
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

/** A roomy action card: coloured tile, what it does, a few reassurances, then its buttons. */
function ToolCard({
  icon,
  color,
  title,
  body,
  points,
  meta,
  actions,
  busy,
  busyNote,
  children
}: {
  icon: typeof LifeBuoy
  color: string
  title: string
  body: ReactNode
  points?: string[]
  meta?: ReactNode
  actions?: ReactNode
  busy?: boolean
  busyNote?: string
  children?: ReactNode
}) {
  return (
    <section className={cx('flex flex-col rounded-2xl border bg-raised p-6 transition-[border-color,box-shadow] duration-200', busy ? 'border-accent-line shadow-soft' : 'border-line')}>
      <div className="flex gap-4">
        <Tile icon={icon} color={color} size={42} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
          <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-muted">{body}</p>
        </div>
      </div>
      {points && (
        <ul className="mt-4 space-y-2 pl-[58px]">
          {points.map((p) => (
            <li key={p} className="flex items-center gap-2 text-[12.5px] text-ink-2">
              <Check size={13} strokeWidth={2.4} style={{ color }} className="shrink-0" />
              {p}
            </li>
          ))}
        </ul>
      )}
      {meta && <div className="mt-4 flex flex-wrap gap-1.5 pl-[58px]">{meta}</div>}
      <div className="flex-1" />
      {actions && <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">{actions}</div>}
      {busy && (
        <div className="mt-5">
          <Indeterminate />
          {busyNote && <p className="mt-2.5 text-[12px] text-muted">{busyNote}</p>}
        </div>
      )}
      {children}
    </section>
  )
}

function Chip({ icon: Icon, children }: { icon: typeof LifeBuoy; children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-sunken px-2.5 text-[11.5px] font-medium text-muted">
      <Icon size={12} />
      {children}
    </span>
  )
}

const isSystemDrive = (letter: string) => letter.toUpperCase() === 'C:'

/* ------------------------------------------------------------- Recycle Bin */

function BinPanel({ q }: { q: string }) {
  const [items, setItems] = useState<BinItem[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<RecoveryResult | null>(null)
  const load = () => api.recovery.bin().then(setItems)
  useEffect(() => {
    load()
  }, [])
  useJob('bin', busy)
  const shown = useMemo(() => (items ?? []).filter((i) => matches(q, i.name, i.original)), [items, q])
  const s = useSelection(shown, (i) => i.id)
  const selBytes = s.picked.reduce((a, b) => a + b.bytes, 0)

  const restore = async () => {
    setBusy(true)
    try {
      setResult(await api.recovery.restoreBin(s.picked.map((i) => i.id)))
      s.clear()
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {result && <ResultNotice result={result} verb="Restored" onClose={() => setResult(null)} />}
      {items === null ? (
        <Indeterminate />
      ) : shown.length === 0 ? (
        <Empty icon={<Trash2 size={18} />} title={q ? `Nothing matches “${q}”` : 'The Recycle Bin is empty'}>
          Files deleted with Shift+Delete, or after the bin was emptied, skip it. Try Previous versions or Deep undelete.
        </Empty>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-3">
            <Checkbox state={s.allState} onChange={s.setAll} label="Select all" />
            <span className="flex-1 text-[13px] text-muted">
              {count(shown.length, 'item')} · {s.sel.size ? `${s.picked.length} selected · ${bytes(selBytes)}` : bytes(shown.reduce((a, b) => a + b.bytes, 0))}
            </span>
            <Button variant="primary" disabled={!s.picked.length || busy} onClick={restore}>
              <ArchiveRestore size={15} /> {busy ? 'Restoring…' : `Restore${s.picked.length ? ` ${s.picked.length}` : ''}`}
            </Button>
          </div>
          <Rows>
            {shown.map((i, n) => (
              <Row key={i.id} first={n === 0} onClick={() => s.toggle(i, !s.has(i))}>
                <Checkbox state={s.has(i)} onChange={(v) => s.toggle(i, v)} label={i.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{i.name}</span>
                    {i.isDir && <Tag>Folder</Tag>}
                  </div>
                  <div className="selectable mt-0.5 truncate font-mono text-[12px] text-faint" title={i.original}>
                    {i.original}
                  </div>
                </div>
                <span className="hidden w-28 shrink-0 text-right text-[12px] text-faint lg:block">{ago(i.deletedAt)}</span>
                <span className="num w-20 shrink-0 text-right text-[13.5px] text-ink-2">{bytes(i.bytes)}</span>
              </Row>
            ))}
          </Rows>
        </>
      )}
    </>
  )
}

/* ------------------------------------------------------- Previous versions */

function NeedsAdmin({ what }: { what: string }) {
  return (
    <Empty icon={<ShieldAlert size={18} />} title="Needs administrator access">
      <p>Windows only lets administrators {what}.</p>
      <Button className="mt-4" size="sm" onClick={() => api.sys.relaunchAdmin()}>
        Restart as administrator
      </Button>
    </Empty>
  )
}

function VersionsPanel({ q }: { q: string }) {
  const [state, setState] = useState<{ admin: boolean; shadows: ShadowCopy[] } | null>(null)
  const [folder, setFolder] = useState('')
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'results'>('idle')
  const [files, setFiles] = useState<LostFile[]>([])
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<RecoveryResult | null>(null)
  useJob('versions', phase === 'scanning' || busy)
  const progress = useProgress(phase === 'scanning')
  useEffect(() => {
    api.recovery.shadows().then(setState)
  }, [])
  const shown = useMemo(() => files.filter((f) => matches(q, f.rel)), [files, q])
  const s = useSelection(shown, (f) => f.device + f.rel)

  if (!state) return <Indeterminate />
  if (!state.admin) return <NeedsAdmin what="read the snapshots (shadow copies) it keeps of your drives" />
  if (!state.shadows.length)
    return (
      <Empty icon={<History size={18} />} title="Windows hasn’t kept any snapshots">
        Snapshots come from System Protection and restore points. Turn it on for your drives (search Start for “Create a restore point”) so files can be brought back next time.
      </Empty>
    )

  const drives = [...new Set(state.shadows.map((x) => x.drive))]
  const folderDrive = folder.slice(0, 2).toUpperCase()
  const covered = !folder || drives.includes(folderDrive)

  const scan = async () => {
    setPhase('scanning')
    setResult(null)
    s.clear()
    try {
      setFiles(await api.recovery.findLost(folder))
    } finally {
      setPhase('results')
    }
  }
  const restore = async (toFolder: string | null) => {
    setBusy(true)
    try {
      setResult(await api.recovery.restoreLost(s.picked.map((f) => ({ device: f.device, rel: f.rel })), toFolder))
      s.clear()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-1.5">
        {drives.map((d) => {
          const list = state.shadows.filter((x) => x.drive === d)
          return (
            <Tag key={d} tone="accent">
              {d} · {count(list.length, 'snapshot')} · newest {ago(list[0].createdAt)}
            </Tag>
          )
        })}
      </div>
      <div className="mb-2 flex gap-2">
        <FolderPick value={folder} onChange={setFolder} />
        {phase === 'scanning' ? (
          <Button variant="ghost" onClick={() => api.recovery.cancelLost()}>
            Stop
          </Button>
        ) : (
          <Button variant="primary" disabled={!folder || !covered} onClick={scan}>
            Find lost files
          </Button>
        )}
      </div>
      {!covered && <p className="mb-4 text-[12.5px] text-amber">There are no snapshots of {folderDrive}.</p>}
      {result && <div className="mt-5"><ResultNotice result={result} verb="Restored" onClose={() => setResult(null)} /></div>}
      {phase === 'scanning' && (
        <div className="mt-6">
          <Indeterminate />
          <p className="mt-3 truncate text-[12.5px] text-muted">
            {progress ? `${progress.scanned.toLocaleString()} files compared · ${progress.found} lost · ${progress.current}` : 'Opening snapshots…'}
          </p>
        </div>
      )}
      {phase === 'results' &&
        (shown.length === 0 ? (
          <Empty icon={<CheckCircle2 size={18} />} title={q ? `Nothing matches “${q}”` : 'Nothing lost in this folder'}>
            Every file in the snapshots is still here. Try a parent folder, or Deep undelete for files older than the snapshots.
          </Empty>
        ) : (
          <div className="mt-6">
            <div className="mb-3 flex items-center gap-3">
              <Checkbox state={s.allState} onChange={s.setAll} label="Select all" />
              <span className="flex-1 text-[13px] text-muted">
                {count(shown.length, 'file')} found{s.picked.length ? ` · ${s.picked.length} selected` : ''}
              </span>
              <Button
                variant="ghost"
                disabled={!s.picked.length || busy}
                onClick={async () => {
                  const p = await api.sys.pickFolder()
                  if (p) restore(p)
                }}
              >
                Restore to…
              </Button>
              <Button variant="primary" disabled={!s.picked.length || busy} onClick={() => restore(null)}>
                <ArchiveRestore size={15} /> {busy ? 'Restoring…' : 'Restore'}
              </Button>
            </div>
            <Rows>
              {shown.slice(0, 2000).map((f, n) => (
                <Row key={f.device + f.rel} first={n === 0} onClick={() => s.toggle(f, !s.has(f))}>
                  <Checkbox state={s.has(f)} onChange={(v) => s.toggle(f, v)} label={f.rel} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{f.rel.split('\\').pop()}</span>
                      <Tag tone={f.state === 'missing' ? 'amber' : 'red'}>{f.state === 'missing' ? 'Deleted' : 'Emptied'}</Tag>
                    </div>
                    <div className="selectable mt-0.5 truncate font-mono text-[12px] text-faint" title={f.original}>
                      {f.original}
                    </div>
                  </div>
                  <span className="hidden w-36 shrink-0 text-right text-[12px] text-faint lg:block" title={new Date(f.snapshotAt).toLocaleString()}>
                    snapshot {ago(f.snapshotAt)}
                  </span>
                  <span className="num w-20 shrink-0 text-right text-[13.5px] text-ink-2">{bytes(f.bytes)}</span>
                </Row>
              ))}
            </Rows>
          </div>
        ))}
    </>
  )
}

/* ----------------------------------------------------------- Damaged files */

const PROBLEM: Record<DamagedFile['problem'], [string, 'red' | 'amber' | 'neutral']> = {
  empty: ['Empty', 'red'],
  zeroed: ['Blank data', 'red'],
  unreadable: ['Unreadable', 'red'],
  truncated: ['Cut off', 'amber'],
  mismatch: ['Wrong extension', 'amber'],
  unknown: ['Damaged header', 'red']
}

function DamagedPanel({ q }: { q: string }) {
  const [folder, setFolder] = useState('')
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'results'>('idle')
  const [files, setFiles] = useState<DamagedFile[]>([])
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<RecoveryResult | null>(null)
  const progress = useProgress(phase === 'scanning')
  useJob('damaged', phase === 'scanning' || busy)
  const shown = useMemo(() => files.filter((f) => matches(q, f.name, f.path, PROBLEM[f.problem][0])), [files, q])
  const s = useSelection(shown, (f) => f.path, (f) => !!f.fix)
  const fixable = shown.filter((f) => f.fix).length

  const scan = async () => {
    setPhase('scanning')
    setResult(null)
    s.clear()
    try {
      setFiles(await api.recovery.scanDamaged(folder))
    } finally {
      setPhase('results')
    }
  }
  const repair = async () => {
    setBusy(true)
    try {
      setResult(await api.recovery.repairDamaged(s.picked.map((f) => ({ path: f.path, fix: f.fix!, realExt: f.realExt }))))
      s.clear()
      setFiles(await api.recovery.scanDamaged(folder))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-2 flex gap-2">
        <FolderPick value={folder} onChange={setFolder} />
        {phase === 'scanning' ? (
          <Button variant="ghost" onClick={() => api.recovery.cancelDamaged()}>
            Stop
          </Button>
        ) : (
          <Button variant="primary" disabled={!folder} onClick={scan}>
            Check files
          </Button>
        )}
      </div>
      {result && <div className="mt-5"><ResultNotice result={result} verb="Repaired" onClose={() => setResult(null)} /></div>}
      {phase === 'scanning' && (
        <div className="mt-6">
          <Indeterminate />
          <p className="mt-3 truncate text-[12.5px] text-muted">{progress ? `${progress.scanned.toLocaleString()} files checked · ${progress.found} damaged · ${progress.current}` : 'Starting…'}</p>
        </div>
      )}
      {phase === 'results' &&
        (shown.length === 0 ? (
          <Empty icon={<CheckCircle2 size={18} />} title={q ? `Nothing matches “${q}”` : 'No damaged files found'}>
            Every supported file opened cleanly.
          </Empty>
        ) : (
          <div className="mt-6">
            <div className="mb-3 flex items-center gap-3">
              <Checkbox state={s.allState} onChange={s.setAll} label="Select all repairable" />
              <span className="flex-1 text-[13px] text-muted">
                {count(shown.length, 'damaged file')} · {fixable} repairable
              </span>
              <Button variant="primary" disabled={!s.picked.length || busy} onClick={repair}>
                {busy ? 'Repairing…' : `Repair${s.picked.length ? ` ${s.picked.length}` : ''}`}
              </Button>
            </div>
            <Rows>
              {shown.slice(0, 2000).map((f, n) => {
                const [label, tone] = PROBLEM[f.problem]
                return (
                  <Row key={f.path} first={n === 0} onClick={f.fix ? () => s.toggle(f, !s.has(f)) : undefined}>
                    {f.fix ? <Checkbox state={s.has(f)} onChange={(v) => s.toggle(f, v)} label={f.name} /> : <span className="size-[18px] shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{f.name}</span>
                        <Tag tone={tone}>{label}</Tag>
                        {f.fix && <Tag tone="ok">{f.fix === 'rename' ? `Rename to .${f.realExt}` : 'Repaired copy'}</Tag>}
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-muted">{f.detail}</div>
                      <div className="selectable mt-0.5 truncate font-mono text-[11.5px] text-faint" title={f.path}>
                        {f.path}
                      </div>
                    </div>
                    <span className="num w-20 shrink-0 text-right text-[13.5px] text-ink-2">{bytes(f.bytes)}</span>
                  </Row>
                )
              })}
            </Rows>
            {shown.some((f) => !f.fix) && (
              <p className="mt-4 text-[12.5px] text-faint">Files without a fix have lost their data. If they were fine before, look for them in Previous versions.</p>
            )}
          </div>
        ))}
    </>
  )
}

/* ------------------------------------------------------------ Drive repair */

function DrivesPanel() {
  const all = useApp((s) => s.drives)
  const drives = all.filter((d) => d.kind !== 'network')
  const [letter, setLetter] = useState(drives.find((d) => d.kind !== 'fixed')?.letter ?? drives[0]?.letter ?? '')
  const [running, setRunning] = useState<'scan' | 'repair' | null>(null)
  const [outcome, setOutcome] = useState<RepairOutcome | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [hidden, setHidden] = useState<HiddenItem[] | null>(null)
  const [hiddenBusy, setHiddenBusy] = useState(false)
  const [hiddenResult, setHiddenResult] = useState<RecoveryResult | null>(null)
  const s = useSelection(hidden ?? [], (h) => h.path)
  useJob('drives', !!running || hiddenBusy)
  const system = isSystemDrive(letter)

  useEffect(() => {
    setOutcome(null)
    setHidden(null)
    setHiddenResult(null)
  }, [letter])

  const chk = async (mode: 'scan' | 'repair') => {
    setConfirm(false)
    setRunning(mode)
    setOutcome(null)
    try {
      setOutcome(await api.recovery.checkDrive(letter, mode))
    } finally {
      setRunning(null)
      useApp.getState().refreshDrives()
    }
  }
  const scanHidden = async () => {
    setHiddenBusy(true)
    setHiddenResult(null)
    try {
      const list = await api.recovery.scanHidden(letter)
      setHidden(list)
      s.setAll(false)
    } finally {
      setHiddenBusy(false)
    }
  }
  const fixHidden = async () => {
    setHiddenBusy(true)
    try {
      setHiddenResult(await api.recovery.fixHidden(letter, s.picked.map((h) => ({ path: h.path, action: h.action }))))
      setHidden(await api.recovery.scanHidden(letter))
      s.clear()
    } finally {
      setHiddenBusy(false)
    }
  }

  if (!drives.length) return <Empty icon={<HardDrive size={18} />} title="No drives found" />

  return (
    <>
      <Section label="Choose a drive">
        <DrivePicker drives={drives} value={letter} onChange={setLetter} />
      </Section>

      <div className="mt-10 space-y-4">
        <ToolCard
          icon={Stethoscope}
          color="var(--r2)"
          title="File system errors"
          body={
            system
              ? `Checks ${letter} for errors. Windows repairs its own drive the next time you restart.`
              : `Checks ${letter} for errors and fixes them. Repair briefly disconnects the drive, so close anything open on it first.`
          }
          meta={
            <>
              <Chip icon={ShieldCheck}>Asks for admin</Chip>
              <Chip icon={Clock}>A few minutes</Chip>
            </>
          }
          busy={!!running}
          busyNote={running === 'repair' ? `Repairing ${letter}…` : `Checking ${letter}…`}
          actions={
            <>
              <Button disabled={!!running} onClick={() => chk('scan')}>
                {running === 'scan' ? 'Checking…' : 'Check'}
              </Button>
              <Button variant="primary" disabled={!!running} onClick={() => setConfirm(true)}>
                <Wrench size={14} /> {running === 'repair' ? 'Repairing…' : system ? 'Repair on restart' : 'Repair'}
              </Button>
            </>
          }
        >
          {outcome && (
            <div className="mt-5 [&>div]:mb-0">
              <OutcomeNotice outcome={outcome} />
            </div>
          )}
        </ToolCard>

        {!system && (
          <ToolCard
            icon={Bug}
            color="var(--r0)"
            title="Hidden files & shortcut virus"
            body="Files suddenly gone and only shortcuts left? A virus hid them. Basefit unhides your files and removes the fake shortcuts and scripts."
            points={['Your files are unhidden, never deleted', 'You pick what gets fixed']}
            busy={hiddenBusy && !hidden}
            busyNote={`Looking around ${letter}…`}
            actions={
              <Button disabled={hiddenBusy} onClick={scanHidden}>
                <ScanSearch size={14} /> {hidden ? 'Look again' : 'Look for hidden files'}
              </Button>
            }
          >
            {hiddenResult && (
              <div className="mt-5 [&>div]:mb-0">
                <ResultNotice result={hiddenResult} verb="Fixed" onClose={() => setHiddenResult(null)} />
              </div>
            )}
            {hidden &&
              (hidden.length === 0 ? (
                <p className="mt-5 flex items-center gap-2 text-[13px] text-ok">
                  <CheckCircle2 size={15} /> Nothing hidden or suspicious on {letter}.
                </p>
              ) : (
                <div className="mt-5">
                  <div className="mb-3 flex items-center gap-3">
                    <Checkbox state={s.allState} onChange={s.setAll} label="Select all" />
                    <span className="flex-1 text-[13px] text-muted">{count(hidden.length, 'item')} found</span>
                    <Button variant="primary" size="sm" disabled={!s.picked.length || hiddenBusy} onClick={fixHidden}>
                      Fix {s.picked.length || ''}
                    </Button>
                  </div>
                  <Rows>
                    {hidden.map((h, n) => (
                      <Row key={h.path} first={n === 0} onClick={() => s.toggle(h, !s.has(h))}>
                        <Checkbox state={s.has(h)} onChange={(v) => s.toggle(h, v)} label={h.name} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium">{h.name}</span>
                            <Tag tone={h.action === 'delete' ? 'red' : 'ok'}>{h.action === 'delete' ? 'Remove' : 'Unhide'}</Tag>
                          </div>
                          <div className="mt-0.5 text-[12.5px] text-muted">{h.detail}</div>
                        </div>
                      </Row>
                    ))}
                  </Rows>
                </div>
              ))}
          </ToolCard>
        )}
      </div>

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <h3 className="font-display text-[18px] font-semibold">Repair {letter}?</h3>
        <p className="mt-1.5 text-[13.5px] text-muted">
          {system
            ? 'Windows will check and fix the drive the next time you restart. The restart takes longer than usual.'
            : 'The drive is disconnected while chkdsk fixes it. Close anything open on it. Damaged pieces chkdsk can’t place end up in a FOUND.000 folder.'}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button variant="primary" autoFocus onClick={() => chk('repair')}>
            {system ? 'Schedule repair' : 'Repair'}
          </Button>
        </div>
      </Dialog>
    </>
  )
}

/* ---------------------------------------------------------- Windows repair */

function WindowsPanel() {
  const [running, setRunning] = useState<'scan' | 'repair' | null>(null)
  const [outcome, setOutcome] = useState<RepairOutcome | null>(null)
  useJob('windows', !!running)
  const go = async (mode: 'scan' | 'repair') => {
    setRunning(mode)
    setOutcome(null)
    try {
      setOutcome(await api.recovery.repairWindows(mode))
    } finally {
      setRunning(null)
    }
  }
  const note = 'Running in the background — you can leave this page. Keep Basefit open.'
  return (
    <>
      {outcome && <OutcomeNotice outcome={outcome} />}
      <div className="grid gap-4 md:grid-cols-2">
        <ToolCard
          icon={Stethoscope}
          color="var(--r6)"
          title="Check"
          body="Looks for damaged system files without changing anything."
          points={['Read-only, safe to run anytime', 'Tells you if a repair is needed']}
          meta={<Chip icon={Clock}>5–10 min</Chip>}
          busy={running === 'scan'}
          busyNote={note}
          actions={
            <Button disabled={!!running} onClick={() => go('scan')}>
              {running === 'scan' ? 'Checking…' : 'Check Windows'}
            </Button>
          }
        />
        <ToolCard
          icon={Wrench}
          color="var(--r7)"
          title="Repair"
          body="Downloads clean copies from Windows Update and swaps out the damaged ones."
          points={['Only system files are replaced', 'Your apps and files stay as they are']}
          meta={
            <>
              <Chip icon={Clock}>15–40 min</Chip>
              <Chip icon={Wifi}>Needs internet</Chip>
            </>
          }
          busy={running === 'repair'}
          busyNote={note}
          actions={
            <Button variant="primary" disabled={!!running} onClick={() => go('repair')}>
              {running === 'repair' ? 'Repairing…' : 'Repair Windows'}
            </Button>
          }
        />
      </div>
    </>
  )
}

/* ----------------------------------------------------------- Deep undelete */

const PRESETS: { id: string; label: string; filters: string[] }[] = [
  { id: 'photos', label: 'Photos', filters: ['*.jpg', '*.jpeg', '*.png', '*.heic', '*.gif', '*.webp'] },
  { id: 'videos', label: 'Videos', filters: ['*.mp4', '*.mov', '*.mkv', '*.avi'] },
  { id: 'docs', label: 'Documents', filters: ['*.docx', '*.xlsx', '*.pptx', '*.pdf', '*.doc', '*.xls', '*.txt'] },
  { id: 'audio', label: 'Music', filters: ['*.mp3', '*.m4a', '*.wav', '*.flac'] },
  { id: 'archives', label: 'Archives', filters: ['*.zip', '*.rar', '*.7z'] }
]

function UndeletePanel() {
  const all = useApp((s) => s.drives)
  const drives = all.filter((d) => d.kind !== 'network')
  const [installed, setInstalled] = useState<boolean | null>(null)
  const [source, setSource] = useState(drives[0]?.letter ?? '')
  const [dest, setDest] = useState('')
  const [mode, setMode] = useState<'regular' | 'extensive'>('regular')
  const [presets, setPresets] = useState<Set<string>>(new Set(['photos', 'docs']))
  const [custom, setCustom] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null)
  const check = () => api.recovery.winfrInstalled().then(setInstalled)
  useEffect(() => {
    check()
  }, [])
  const ntfs = /ntfs/i.test(drives.find((d) => d.letter === source)?.fileSystem ?? '')
  useEffect(() => {
    if (!ntfs) setMode('extensive')
  }, [ntfs])
  const sameDrive = !!dest && dest.slice(0, 2).toUpperCase() === source.toUpperCase()
  const filters = [...PRESETS.filter((p) => presets.has(p.id)).flatMap((p) => p.filters), ...custom.split(/[,;]+/).map((x) => x.trim()).filter(Boolean)]

  return (
    <>
      <Notice tone="amber">
        <p className="font-medium">Deleted something permanently? Stop using that drive.</p>
        <p className="mt-0.5 text-muted">Every new file written to it can overwrite what you’re trying to get back. Don’t install anything to it, and save recovered files to a different drive.</p>
      </Notice>
      {installed === null ? (
        <Indeterminate />
      ) : !installed ? (
        <div className="rounded-xl border border-line bg-raised p-5">
          <h3 className="font-medium">Windows File Recovery isn’t installed</h3>
          <p className="mt-1 text-[13px] text-muted">It’s a free app from Microsoft (Windows 10 2004 or later). Install it, then come back here.</p>
          <div className="mt-4 flex gap-2">
            <Button variant="primary" onClick={() => api.sys.open('https://apps.microsoft.com/detail/9N26S50LN705')}>
              Get it from Microsoft Store
            </Button>
            <Button variant="ghost" onClick={check}>
              I’ve installed it
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <h2 className="mb-2.5 text-[12.5px] font-semibold text-muted">Recover from</h2>
            <DrivePicker drives={drives} value={source} onChange={setSource} />
          </div>
          <div>
            <h2 className="mb-2.5 text-[12.5px] font-semibold text-muted">Save recovered files to</h2>
            <FolderPick value={dest} onChange={setDest} />
            {sameDrive && <p className="mt-2 text-[12.5px] text-red">Pick a folder on another drive — saving to {source} could overwrite the files you’re recovering.</p>}
          </div>
          <div>
            <h2 className="mb-2.5 text-[12.5px] font-semibold text-muted">How hard to look</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['regular', 'Regular', 'Recently deleted files on NTFS drives. Fast.'],
                  ['extensive', 'Extensive', 'Older deletions, formatted or damaged drives, USB sticks and SD cards (FAT/exFAT). Slower.']
                ] as const
              ).map(([id, label, hint]) => (
                <button
                  key={id}
                  disabled={id === 'regular' && !ntfs}
                  onClick={() => setMode(id)}
                  className={cx(
                    'rounded-xl border p-3.5 text-left transition-colors disabled:opacity-45',
                    mode === id ? 'border-accent bg-accent-soft' : 'border-line bg-raised hover:border-line-strong'
                  )}
                >
                  <span className="block text-[13.5px] font-medium">{label}</span>
                  <span className="mt-0.5 block text-[12.5px] text-muted">{id === 'regular' && !ntfs ? 'Only for NTFS drives.' : hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-2.5 text-[12.5px] font-semibold text-muted">What to look for</h2>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const on = presets.has(p.id)
                return (
                  <button
                    key={p.id}
                    onClick={() =>
                      setPresets((s) => {
                        const n = new Set(s)
                        on ? n.delete(p.id) : n.add(p.id)
                        return n
                      })
                    }
                    className={cx('h-8 rounded-lg border px-3 text-[13px] transition-colors', on ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-line bg-raised text-ink-2 hover:border-line-strong')}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Or a name or folder, e.g. *report*, \Users\me\Documents\"
              spellCheck={false}
              className="mt-2.5 h-9 w-full rounded-lg border border-line-strong bg-panel px-3 font-mono text-[12.5px] outline-none placeholder:text-faint focus:border-accent"
            />
          </div>
          {msg && <Notice tone={msg.ok ? 'ok' : 'red'}>{msg.message}</Notice>}
          <Button
            variant="primary"
            size="lg"
            disabled={!source || !dest || sameDrive || !filters.length}
            onClick={async () => setMsg(await api.recovery.launchWinfr(source, dest, mode, filters))}
          >
            <ScanSearch size={16} /> Start deep undelete
          </Button>
        </div>
      )}
    </>
  )
}
