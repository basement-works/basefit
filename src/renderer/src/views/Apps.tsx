import { useEffect, useMemo, useRef, useState } from 'react'
import { Smartphone, Monitor, FolderOpen, Trash2, Eraser, RotateCcw, X, Package, Check, RefreshCw, ShieldAlert } from 'lucide-react'
import { CleaningOverlay } from '@/components/Results'
import type { AndroidDevice, AppDetail, AppFolder, InstalledApp } from '@shared/types'
import { api } from '@/lib/api'
import { Button, Checkbox, Dialog, Dot, Empty, Indeterminate, Page, Switch, Tag, matches, rankColor } from '@/components/ui'
import { ago, bytes, count, cx } from '@/lib/format'
import { load as load_, save } from '@/lib/cache'

type Source = { kind: 'pc' } | { kind: 'android'; serial: string; name: string }
type Sort = 'size' | 'name' | 'recent'

export default function Apps() {
  const [source, setSource] = useState<Source>({ kind: 'pc' })
  const [phones, setPhones] = useState<AndroidDevice[]>([])
  const [apps, setApps] = useState<InstalledApp[] | null>(null)
  const [icons, setIcons] = useState<Record<string, string | null>>(() => load_<Record<string, string | null>>('icons-hd') ?? {})
  const [phoneIcons, setPhoneIcons] = useState<Record<string, string | null>>({})
  const labels = useRef<Record<string, string>>(load_<Record<string, string>>('labels') ?? {})
  const [loadedAt, setLoadedAt] = useState(0)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('size')
  const [layout, setLayout] = useState<'grid' | 'list'>(() => load_<'grid' | 'list'>('apps-layout') ?? 'grid')
  const setLayoutPersist = (v: 'grid' | 'list') => {
    setLayout(v)
    save('apps-layout', v)
  }
  const [filter, setFilter] = useState<'all' | 'win32' | 'store'>('all')
  const [showSystem, setShowSystem] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    api.devices.snapshot().then((s) => setPhones(s.android.filter((a) => a.state === 'device'))).catch(() => {})
  }, [])

  const cacheKey = source.kind === 'pc' ? 'apps:pc' : `apps:${source.serial}:${showSystem}`
  const load = async (fresh = false) => {
    setSelected(null)
    // Show the last list instantly; replace it when the live one arrives.
    const cached = fresh ? null : load_<InstalledApp[]>(cacheKey)
    setApps(cached && source.kind === 'android' ? cached.map((a) => (labels.current[a.publisher] ? { ...a, name: labels.current[a.publisher] } : a)) : cached)
    const raw = source.kind === 'pc' ? await api.apps.list() : await api.apps.android(source.serial, showSystem)
    // Phone app names we already read from their APKs.
    const list = source.kind === 'android' ? raw.map((a) => (labels.current[a.publisher] ? { ...a, name: labels.current[a.publisher] } : a)) : raw
    setApps(list)
    save(cacheKey, list)
    setLoadedAt(Date.now())
  }
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source.kind === 'pc' ? 'pc' : source.serial, showSystem])

  // Icons trickle in a few at a time so the list appears instantly.
  useEffect(() => {
    if (!apps) return
    let alive = true
    const todo = apps.filter((a) => a.iconPath && !(a.id in icons))
    ;(async () => {
      // One batch per 24 apps: each batch is a single process returning sharp 96px icons.
      for (let i = 0; i < todo.length && alive; i += 24) {
        const batch = todo.slice(i, i + 24)
        const urls = await api.apps.icons(batch.map((a) => a.iconPath!))
        if (!alive) return
        setIcons((prev) => {
          const next = { ...prev }
          batch.forEach((a) => (next[a.id] = urls[a.iconPath!] ?? null))
          save('icons-hd', next)
          return next
        })
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apps])

  // Phone apps: read each app's real icon and name from its APK (cached on the PC per version).
  useEffect(() => {
    if (!apps || source.kind !== 'android') return
    let alive = true
    const serial = source.serial
    const todo = apps.filter((a) => !(a.id in phoneIcons))
    let i = 0
    const worker = async () => {
      while (alive && i < todo.length) {
        const a = todo[i++]
        const meta = await api.apps.androidMeta(serial, a.publisher, a.version).catch(() => ({ label: null, icon: null }))
        if (!alive) return
        setPhoneIcons((prev) => ({ ...prev, [a.id]: meta.icon }))
        if (meta.label && meta.label !== a.name) {
          labels.current[a.publisher] = meta.label
          setApps((prev) => prev?.map((x) => (x.id === a.id ? { ...x, name: meta.label! } : x)) ?? null)
        }
      }
    }
    Promise.all(Array.from({ length: 3 }, worker)).then(() => alive && save('labels', labels.current))
    return () => {
      alive = false
      save('labels', labels.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedAt])

  const shown = useMemo(() => {
    if (!apps) return []
    const list = apps.filter((a) => (filter === 'all' || a.source === filter || source.kind === 'android') && matches(q, a.name, a.publisher, a.version))
    return [...list].sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : sort === 'recent' ? (b.installedAt ?? 0) - (a.installedAt ?? 0) : b.size - a.size
    )
  }, [apps, q, sort, filter, source.kind])

  const totalSize = shown.reduce((s, a) => s + a.size, 0)
  const bySize = useMemo(() => [...(apps ?? [])].sort((a, b) => b.size - a.size), [apps])
  const maxSize = bySize[0]?.size || 1
  const sizeRank = useMemo(() => new Map(bySize.map((a, i) => [a.id, i])), [bySize])
  const sel = apps?.find((a) => a.id === selected) ?? null

  const removeApp = (id: string) => {
    setApps((prev) => prev?.filter((a) => a.id !== id) ?? null)
    setSelected(null)
  }
  const flash = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 4000)
  }

  return (
    <Page
      title="Apps"
      subtitle="On this PC and your connected phones."
      search={{ value: q, onChange: setQ, placeholder: 'Search apps' }}
      actions={
        <Button variant="ghost" onClick={() => load(true)} aria-label="Refresh list">
          <RefreshCw size={14} />
        </Button>
      }
    >
      <div className="max-w-[1080px]">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <SourcePill active={source.kind === 'pc'} onClick={() => setSource({ kind: 'pc' })} icon={<Monitor size={15} />} label="This PC" />
          {phones.map((p) => (
            <SourcePill
              key={p.serial}
              active={source.kind === 'android' && source.serial === p.serial}
              onClick={() => setSource({ kind: 'android', serial: p.serial, name: `${p.manufacturer} ${p.model}`.trim() })}
              icon={<Smartphone size={15} />}
              label={`${p.manufacturer} ${p.model}`.trim()}
            />
          ))}
          <div className="ml-auto flex items-center gap-3">
            {source.kind === 'pc' ? (
              <Segmented value={filter} onChange={setFilter} options={[['all', 'All'], ['win32', 'Desktop'], ['store', 'Store']]} />
            ) : (
              <label className="flex items-center gap-2 text-[13px] text-muted">
                <Switch on={showSystem} onChange={setShowSystem} label="Show system apps" /> System apps
              </label>
            )}
            <Segmented value={sort} onChange={setSort} options={source.kind === 'pc' ? [['size', 'Size'], ['name', 'Name'], ['recent', 'Newest']] : [['size', 'Size'], ['name', 'Name']]} />
          </div>
        </div>

        {!apps ? (
          <div className="py-10">
            <p className="text-[13.5px] text-muted">Reading installed apps…</p>
            <Indeterminate className="mt-4" />
          </div>
        ) : (
          <div className={cx('grid gap-5', sel ? 'grid-cols-[1fr_360px]' : 'grid-cols-1')}>
            <div className="min-w-0">
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="num text-[12.5px] text-muted">
                  {count(shown.length, 'app')} · {bytes(totalSize)}
                </p>
                <Segmented value={layout} onChange={setLayoutPersist} options={[['grid', 'Grid'], ['list', 'List']]} />
              </div>

              {!shown.length && (
                <div className="rounded-2xl border border-line bg-raised">
                  <Empty icon={<Package size={18} />} title={q ? `No apps match “${q}”` : 'No apps found'} />
                </div>
              )}

              {layout === 'grid' ? (
                <div className={cx('stagger grid gap-3', sel ? 'grid-cols-2' : 'grid-cols-[repeat(auto-fill,minmax(210px,1fr))]')}>
                  {shown.map((a, i) => {
                    // Bento: the two largest apps get wide feature cards when sorted by size.
                    const feature = sort === 'size' && !q && i < 2 && !sel
                    const share = a.size / maxSize
                    return (
                      <button
                        key={a.id}
                        onClick={() => setSelected(a.id === selected ? null : a.id)}
                        className={cx(
                          'group flex min-w-0 flex-col rounded-2xl border p-4 text-left transition-[background,border-color,box-shadow] duration-150',
                          feature && 'col-span-2',
                          a.id === selected ? 'border-accent-line bg-accent-soft/50' : 'border-line bg-raised hover:border-line-strong hover:shadow-soft'
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <AppIcon app={a} url={icons[a.id] ?? phoneIcons[a.id]} size={feature ? 44 : 36} />
                          <div className="min-w-0 flex-1">
                            <div className={cx('truncate font-medium text-ink', feature ? 'text-[15px]' : 'text-[13.5px]')}>{a.name}</div>
                            <div className="truncate text-[12px] text-muted">{a.publisher || '—'}</div>
                          </div>
                          {(a.source === 'store' || a.system) && <Tag>{a.system ? 'System' : 'Store'}</Tag>}
                        </div>
                        <div className="mt-auto pt-4">
                          <div className="flex items-baseline justify-between">
                            <span className={cx('num font-semibold tracking-[-0.02em] text-ink', feature ? 'text-[22px]' : 'text-[16px]')}>{a.size ? bytes(a.size) : '—'}</span>
                            <span className="num text-[11.5px] text-faint">
                              {a.source === 'android' ? (a.cacheBytes ? `${bytes(a.cacheBytes)} cache` : '') : a.installedAt ? ago(a.installedAt) : a.version ? `v${a.version}` : ''}
                            </span>
                          </div>
                          <div className="mt-2 h-1 overflow-hidden rounded-full bg-track">
                            {a.size > 0 && <div className="grow h-full rounded-full" style={{ width: `${Math.max(2, share * 100)}%`, background: rankColor(sizeRank.get(a.id) ?? 99) }} />}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="stagger overflow-hidden rounded-2xl border border-line bg-raised">
                  {shown.map((a, i) => (
                    <button
                      key={a.id}
                      onClick={() => setSelected(a.id === selected ? null : a.id)}
                      className={cx('flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors', i > 0 && 'border-t border-line', a.id === selected ? 'bg-accent-soft/50' : 'hover:bg-hover')}
                    >
                      <AppIcon app={a} url={icons[a.id] ?? phoneIcons[a.id]} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium">{a.name}</div>
                        <div className="truncate text-[12px] text-muted">{[a.publisher, a.version && `v${a.version}`].filter(Boolean).join(' · ') || '—'}</div>
                      </div>
                      <span className="w-28 shrink-0">
                        <span className="num block text-right text-[13px] font-medium text-ink">{a.size ? bytes(a.size) : '—'}</span>
                        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-track">
                          {a.size > 0 && <span className="grow block h-full rounded-full" style={{ width: `${Math.max(2, (a.size / maxSize) * 100)}%`, background: rankColor(sizeRank.get(a.id) ?? 99) }} />}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {sel && (
              <div className="sticky top-0 self-start">
                {sel.source === 'android' && source.kind === 'android' ? (
                  <AndroidDetail key={sel.id} app={sel} icon={phoneIcons[sel.id]} serial={source.serial} onClose={() => setSelected(null)} onRemoved={removeApp} onDone={flash} />
                ) : (
                  <PcDetail key={sel.id} app={sel} icon={icons[sel.id]} onClose={() => setSelected(null)} onRemoved={removeApp} onDone={flash} />
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {toast && (
        <div className="rise fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-[13px] text-bg shadow-soft">
          <Check size={15} /> {toast}
        </div>
      )}
    </Page>
  )
}

/* ---------- Bits ---------- */

function SourcePill({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={cx('flex h-9 items-center gap-2 rounded-lg border px-3.5 text-[13px] transition-colors', active ? 'border-accent-line bg-raised font-medium text-ink shadow-soft' : 'border-line bg-panel text-ink-2 hover:bg-raised')}
    >
      <span className={active ? 'text-accent' : 'text-muted'}>{icon}</span>
      {label}
    </button>
  )
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div role="radiogroup" className="inline-flex rounded-lg bg-sunken p-0.5">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)} className={cx('h-8 rounded-md px-3 text-[12.5px] transition-colors', v === value ? 'bg-raised font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]' : 'text-muted hover:text-ink')}>
          {l}
        </button>
      ))}
    </div>
  )
}

function AppIcon({ app, url, size = 32 }: { app: InstalledApp; url?: string | null; size?: number }) {
  if (url) return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-md" style={{ width: size, height: size }} />
  // Deterministic, quiet monogram tile when Windows has no icon to give us.
  const hue = [...app.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
  return (
    <span
      className="grid shrink-0 place-items-center rounded-md font-display font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `oklch(var(--mono-bg) 0.04 ${hue})`, color: `oklch(var(--mono-fg) 0.07 ${hue})` }}
    >
      {app.name.charAt(0).toUpperCase()}
    </span>
  )
}

function Panel({ app, icon, onClose, children }: { app: InstalledApp; icon?: string | null; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="rise rounded-2xl border border-line bg-raised p-5">
      <div className="flex items-start gap-3.5">
        <AppIcon app={app} url={icon} size={44} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-[17px] leading-snug font-semibold">{app.name}</div>
          <div className={cx('mt-0.5 text-[12.5px] break-all text-muted', app.source === 'android' && 'font-mono text-[11.5px]')}>{app.publisher || 'Unknown publisher'}</div>
          <div className="mt-0.5 text-[12px] text-faint">{[app.version && `Version ${app.version}`, app.installedAt && `Installed ${new Date(app.installedAt).toLocaleDateString()}`].filter(Boolean).join(' · ')}</div>
        </div>
        <button onClick={onClose} aria-label="Close" className="grid size-7 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink">
          <X size={15} />
        </button>
      </div>
      {children}
    </div>
  )
}

function Stat({ label, value, pending }: { label: string; value: number; pending?: boolean }) {
  return (
    <div className="rounded-xl bg-panel px-3 py-2.5">
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className={cx('num mt-0.5 text-[15px] font-semibold', pending && 'text-faint')}>{pending ? '…' : bytes(value)}</div>
    </div>
  )
}

/* ---------- PC app detail ---------- */

type UninstallState = { step: 'idle' } | { step: 'confirm' } | { step: 'forcing' } | { step: 'removing' } | { step: 'waiting'; since: number } | { step: 'leftovers'; items: AppFolder[]; picked: Set<string> } | { step: 'done'; freed: number }

function PcDetail({ app, icon, onClose, onRemoved, onDone }: { app: InstalledApp; icon?: string | null; onClose: () => void; onRemoved: (id: string) => void; onDone: (m: string) => void }) {
  const [detail, setDetail] = useState<AppDetail | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [u, setU] = useState<UninstallState>({ step: 'idle' })
  const [forceAsk, setForceAsk] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const poll = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadDetail = () => api.apps.detail(app.id).then(setDetail)
  useEffect(() => {
    loadDetail()
    return () => {
      if (poll.current) clearInterval(poll.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.id])

  const appSize = Math.max(app.size, detail?.folders.find((f) => f.kind === 'install')?.bytes ?? 0)

  const startUninstall = async () => {
    setError(null)
    const r = await api.apps.uninstall(app.id)
    if (!r.started) {
      setU({ step: 'idle' })
      setError(r.message ?? 'The uninstaller could not be started.')
      return
    }
    setU({ step: 'waiting', since: Date.now() })
    poll.current = setInterval(async () => {
      if (await api.apps.isGone(app.id)) {
        clearInterval(poll.current!)
        await afterGone()
      }
    }, 2500)
  }

  const afterGone = async () => {
    const items = await api.apps.leftovers(app.id)
    if (items.length) setU({ step: 'leftovers', items, picked: new Set(items.map((i) => i.path)) })
    else {
      onDone(`${app.name} was uninstalled`)
      onRemoved(app.id)
    }
  }

  const force = async () => {
    if (poll.current) clearInterval(poll.current)
    setForceAsk(false)
    setU({ step: 'forcing' })
    const r = await api.apps.force(app.id)
    if (!r.ok) {
      setU({ step: 'idle' })
      setError(r.message ?? 'Force remove failed.')
      return
    }
    await afterGone()
  }

  const forceDialog = (
    <Dialog open={forceAsk} onClose={() => setForceAsk(false)}>
      <h3 className="font-display text-[18px] font-semibold">Force remove {app.name}?</h3>
      <p className="mt-1.5 text-[13.5px] text-muted">
        For apps whose uninstaller is broken or refuses to run. With administrator rights, Basefit closes the app, deletes its program folder, its entry in Windows’ app list and its shortcuts. This is permanent.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setForceAsk(false)}>
          Cancel
        </Button>
        <Button variant="danger" autoFocus onClick={force}>
          Force remove
        </Button>
      </div>
    </Dialog>
  )

  if (u.step === 'forcing') return <CleaningOverlay label={`Force removing ${app.name}…`} />
  if (u.step === 'removing') return <CleaningOverlay label={`Removing ${app.name}’s leftovers…`} />

  if (u.step === 'waiting')
    return (
      <Panel app={app} icon={icon} onClose={onClose}>
        <div className="mt-6">
          <p className="font-medium">Waiting for the uninstaller</p>
          <p className="mt-1 text-[13px] text-muted">Finish the steps in {app.name}’s own uninstaller window. Basefit will look for leftovers as soon as it’s gone.</p>
          <Indeterminate className="mt-4" />
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant="ghost" className="text-red hover:bg-red-soft hover:text-red" onClick={() => setForceAsk(true)}>
              Uninstaller stuck? Force remove
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (poll.current) clearInterval(poll.current)
                setU({ step: 'idle' })
              }}
            >
              Stop waiting
            </Button>
          </div>
        </div>
        {forceDialog}
      </Panel>
    )

  if (u.step === 'leftovers') {
    const picked = u.items.filter((i) => u.picked.has(i.path))
    return (
      <Panel app={app} icon={icon} onClose={onClose}>
        <div className="mt-6">
          <p className="font-medium">Uninstalled. Some files stayed behind.</p>
          <p className="mt-1 text-[13px] text-muted">These folders belonged to {app.name}. They are deleted permanently.</p>
          <div className="mt-3 space-y-1.5">
            {u.items.map((f) => (
              <label key={f.path} className="flex items-center gap-3 rounded-lg bg-panel px-3 py-2">
                <Checkbox
                  state={u.picked.has(f.path)}
                  onChange={(on) => {
                    const next = new Set(u.picked)
                    on ? next.add(f.path) : next.delete(f.path)
                    setU({ ...u, picked: next })
                  }}
                />
                <span className="selectable min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-2" title={f.path}>
                  {f.path}
                </span>
                <span className="num text-[12px] text-muted">{bytes(f.bytes)}</span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Button
              variant="primary"
              disabled={!picked.length}
              onClick={async () => {
                const paths = picked.map((p) => p.path)
                setU({ step: 'removing' })
                const r = await api.apps.removeLeftovers(paths)
                onDone(`${app.name} removed · ${bytes(r.freed)} of leftovers cleared`)
                onRemoved(app.id)
              }}
            >
              Remove {bytes(picked.reduce((s, p) => s + p.bytes, 0))}
            </Button>
            <Button variant="ghost" onClick={() => onRemoved(app.id)}>
              Keep them
            </Button>
          </div>
        </div>
      </Panel>
    )
  }

  return (
    <Panel app={app} icon={icon} onClose={onClose}>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="App" value={appSize} pending={!detail && !app.size} />
        <Stat label="Data" value={detail?.dataBytes ?? 0} pending={!detail} />
        <Stat label="Cache" value={detail?.cacheBytes ?? 0} pending={!detail} />
      </div>

      {detail && detail.folders.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[12px] font-semibold text-muted">On disk</p>
          <ul className="max-h-48 space-y-0.5 overflow-auto">
            {detail.folders.map((f) => (
              <li key={f.path} className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-hover">
                <span className={cx('size-1.5 shrink-0 rounded-full', f.kind === 'cache' ? 'bg-amber' : f.kind === 'install' ? 'bg-accent' : 'bg-faint')} />
                <span className="selectable min-w-0 flex-1 truncate font-mono text-[11px] text-muted" title={f.path}>
                  {f.path.replace(/^C:\\Users\\[^\\]+/i, '~')}
                </span>
                <span className="num text-[11.5px] text-faint">{bytes(f.bytes)}</span>
                <button title="Show in Explorer" onClick={() => api.sys.reveal(f.path)} className="opacity-0 group-hover:opacity-100">
                  <FolderOpen size={13} className="text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!detail && (
        <p className="mt-4 flex items-center gap-2 text-[12.5px] text-muted">
          <Dot /> Looking for this app’s files…
        </p>
      )}

      {error && <p className="mt-4 rounded-lg bg-red-soft px-3 py-2 text-[12.5px] text-red">{error}</p>}

      <div className="mt-5 flex flex-col gap-2">
        <Button
          variant="secondary"
          disabled={!detail?.cacheBytes || !!busy}
          onClick={async () => {
            setBusy('cache')
            const r = await api.apps.clearCache(app.id)
            setBusy(null)
            onDone(`Cleared ${bytes(r.freed)} of ${app.name} cache${r.skipped ? ` · ${r.skipped} files in use` : ''}`)
            loadDetail()
          }}
        >
          <Eraser size={15} /> {busy === 'cache' ? 'Clearing…' : detail?.cacheBytes ? `Clear cache · ${bytes(detail.cacheBytes)}` : 'No cache to clear'}
        </Button>
        {app.source === 'store' && (
          <Button
            variant="secondary"
            disabled={!!busy}
            onClick={async () => {
              setBusy('reset')
              const r = await api.apps.reset(app.id)
              setBusy(null)
              r.ok ? onDone(`${app.name} was reset`) : setError(r.message)
              loadDetail()
            }}
          >
            <RotateCcw size={15} /> {busy === 'reset' ? 'Resetting…' : 'Reset app data'}
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" className="text-red hover:bg-red-soft hover:text-red" disabled={!app.canUninstall} onClick={() => setU({ step: 'confirm' })}>
            <Trash2 size={15} /> Uninstall
          </Button>
          {app.source === 'win32' && (
            <Button variant="ghost" className="text-red hover:bg-red-soft hover:text-red" onClick={() => setForceAsk(true)}>
              <ShieldAlert size={15} /> Force remove
            </Button>
          )}
        </div>
        <p className="text-center text-[11.5px] text-faint">Uninstalls run with administrator rights — Windows will ask once.</p>
      </div>
      {forceDialog}

      <Dialog open={u.step === 'confirm'} onClose={() => setU({ step: 'idle' })}>
        <h3 className="font-display text-[18px] font-semibold">Uninstall {app.name}?</h3>
        <p className="mt-1.5 text-[13.5px] text-muted">
          {app.source === 'store'
            ? 'The app and its data are removed from this PC.'
            : `Basefit opens ${app.name}’s own uninstaller. When it finishes, Basefit looks for leftover folders so you can remove those too.`}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setU({ step: 'idle' })}>
            Cancel
          </Button>
          <Button variant="danger" autoFocus onClick={startUninstall}>
            Uninstall
          </Button>
        </div>
      </Dialog>
    </Panel>
  )
}

/* ---------- Android app detail ---------- */

function AndroidDetail({ app, icon, serial, onClose, onRemoved, onDone }: { app: InstalledApp; icon?: string | null; serial: string; onClose: () => void; onRemoved: (id: string) => void; onDone: (m: string) => void }) {
  const [confirm, setConfirm] = useState<'data' | 'uninstall' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pkg = app.publisher

  const act = async (action: 'cache' | 'data' | 'uninstall') => {
    setConfirm(null)
    setBusy(action)
    setError(null)
    const r = await api.apps.androidAction(serial, pkg, action)
    setBusy(null)
    if (!r.ok) return setError(r.message || 'The phone refused the request.')
    if (action === 'uninstall') {
      onDone(`${app.name} was uninstalled`)
      onRemoved(app.id)
    } else onDone(action === 'cache' ? r.message : `${app.name} data cleared`)
  }

  return (
    <Panel app={app} icon={icon} onClose={onClose}>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="App" value={app.size - (app.dataBytes ?? 0)} />
        <Stat label="Data" value={app.dataBytes ?? 0} />
        <Stat label="Cache" value={app.cacheBytes ?? 0} />
      </div>
      <p className="mt-3 text-[12px] text-faint">Sizes come from Android’s storage stats, which refresh about once a day.</p>
      {error && <p className="mt-4 rounded-lg bg-red-soft px-3 py-2 text-[12.5px] text-red">{error}</p>}
      <div className="mt-5 flex flex-col gap-2">
        <Button variant="secondary" disabled={!!busy} onClick={() => act('cache')}>
          <Eraser size={15} /> {busy === 'cache' ? 'Clearing…' : 'Clear cache'}
        </Button>
        <Button variant="secondary" disabled={!!busy} onClick={() => setConfirm('data')}>
          <RotateCcw size={15} /> {busy === 'data' ? 'Clearing…' : 'Clear all data'}
        </Button>
        <Button variant="ghost" className="text-red hover:bg-red-soft hover:text-red" disabled={!!busy || !app.canUninstall} onClick={() => setConfirm('uninstall')}>
          <Trash2 size={15} /> {app.canUninstall ? (busy === 'uninstall' ? 'Uninstalling…' : 'Uninstall') : 'System app — can’t uninstall'}
        </Button>
      </div>
      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        <h3 className="font-display text-[18px] font-semibold">{confirm === 'data' ? `Clear all of ${app.name}’s data?` : `Uninstall ${app.name}?`}</h3>
        <p className="mt-1.5 text-[13.5px] text-muted">
          {confirm === 'data'
            ? 'The app goes back to how it was when first installed: you’ll be signed out and its settings and offline files are deleted. This can’t be undone.'
            : 'The app and its data are removed from the phone. You can reinstall it from the Play Store.'}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button variant="danger" autoFocus onClick={() => confirm && act(confirm)}>
            {confirm === 'data' ? 'Clear data' : 'Uninstall'}
          </Button>
        </div>
      </Dialog>
    </Panel>
  )
}
