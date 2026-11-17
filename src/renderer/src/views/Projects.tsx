import { useEffect, useMemo, useState } from 'react'
import { FolderGit2, Plus, X } from 'lucide-react'
import type { CleanProgress, CleanResult, ProjectArtifact } from '@shared/types'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { BigBytes, Button, Checkbox, Dialog, Empty, Indeterminate, Page, Tag, matches } from '@/components/ui'
import { Cleaning, Done } from '@/components/Results'
import { ago, bytes, count, cx } from '@/lib/format'

const RECENT_MS = 7 * 864e5

export default function Projects() {
  const { settings, updateSettings } = useApp()
  const roots = settings?.projectRoots ?? []
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'results' | 'cleaning' | 'done'>('idle')
  const [found, setFound] = useState<ProjectArtifact[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<CleanProgress | null>(null)
  const [result, setResult] = useState<CleanResult | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [q, setQ] = useState('')

  useEffect(() => () => void api.projects.cancel(), [])

  const scan = async () => {
    setPhase('scanning')
    setFound([])
    const off = api.projects.onFound((a) => setFound((f) => [...f, a]))
    try {
      const all = await api.projects.scan(roots)
      setFound(all)
      // Projects you touched this week stay unchecked, like a careful colleague would.
      setSelected(new Set(all.filter((a) => Date.now() - a.lastTouched > RECENT_MS).map((a) => a.id)))
      setPhase('results')
    } finally {
      off()
    }
  }

  const projects = useMemo(() => {
    const m = new Map<string, { name: string; path: string; lastTouched: number; items: ProjectArtifact[]; bytes: number }>()
    for (const a of found) {
      const p = m.get(a.projectPath) ?? { name: a.project, path: a.projectPath, lastTouched: a.lastTouched, items: [], bytes: 0 }
      p.items.push(a)
      p.bytes += a.bytes
      m.set(a.projectPath, p)
    }
    return [...m.values()].filter((p) => matches(q, p.name, p.path, ...p.items.map((i) => i.kind))).sort((a, b) => b.bytes - a.bytes)
  }, [found, q])

  const total = found.reduce((s, a) => s + a.bytes, 0)
  const selBytes = found.filter((a) => selected.has(a.id)).reduce((s, a) => s + a.bytes, 0)

  const purge = async () => {
    setConfirm(false)
    setPhase('cleaning')
    const off = api.onCleanProgress(setProgress)
    const started = Date.now()
    try {
      const r = await api.projects.purge([...selected])
      setResult({ freed: r.freed, removed: r.removed, skipped: r.skipped, skippedSamples: [], durationMs: Date.now() - started })
      setPhase('done')
      useApp.getState().refreshDrives()
    } finally {
      off()
    }
  }

  const rootsEditor = (
    <div className="flex flex-wrap items-center gap-2">
      {roots.map((r) => (
        <span key={r} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised pr-1 pl-3 font-mono text-[12px] text-ink-2">
          {r}
          <button aria-label={`Remove ${r}`} className="grid size-6 place-items-center rounded-md text-faint hover:bg-sunken hover:text-ink" onClick={() => updateSettings({ projectRoots: roots.filter((x) => x !== r) })}>
            <X size={13} />
          </button>
        </span>
      ))}
      <Button
        size="sm"
        variant="ghost"
        onClick={async () => {
          const p = await api.sys.pickFolder()
          if (p && !roots.includes(p)) updateSettings({ projectRoots: [...roots, p] })
        }}
      >
        <Plus size={14} /> Add folder
      </Button>
    </div>
  )

  if (phase === 'cleaning') return <Page title="Projects"><Cleaning progress={progress} approx={selBytes} /></Page>
  if (phase === 'done' && result) return <Page title="Projects"><Done result={result} onDone={() => setPhase('idle')} note="Run your package manager's install command when you pick a project back up." /></Page>

  return (
    <Page
      title="Projects"
      search={phase === 'results' ? { value: q, onChange: setQ, placeholder: 'Search projects' } : undefined}
      subtitle="Dependency and build folders can be recreated with one install command. Projects you touched in the last week stay unchecked."
      actions={
        phase === 'results' ? (
          <Button variant="ghost" onClick={scan}>
            Scan again
          </Button>
        ) : phase === 'scanning' ? (
          <Button variant="ghost" onClick={() => api.projects.cancel()}>
            Stop
          </Button>
        ) : null
      }
    >
      <div className="max-w-[860px]">
        {phase === 'idle' && (
          <>
            <h2 className="mb-2.5 text-[12.5px] font-semibold text-muted">Look in</h2>
            {rootsEditor}
            <div className="mt-6">
              <Button variant="primary" size="lg" disabled={!roots.length} onClick={scan}>
                Find project artifacts
              </Button>
            </div>
            <p className="mt-4 text-[12.5px] text-faint">Looks for node_modules, vendor, target, .next, .nuxt, build, __pycache__, .gradle and .NET bin/obj — only next to the manifest that can rebuild them.</p>
          </>
        )}

        {phase === 'scanning' && (
          <>
            <BigBytes value={total} className="text-[52px] leading-none font-semibold" />
            <p className="mt-2 text-[13.5px] text-muted">{count(projects.length, 'project')} so far</p>
            <Indeterminate className="mt-6" />
          </>
        )}

        {phase === 'results' && (
          <>
            {projects.length === 0 ? (
              <Empty icon={<FolderGit2 size={18} />} title={q ? `No projects match “${q}”` : "No build artifacts found"}>
                Add another folder, or your projects are already lean.
              </Empty>
            ) : (
              <>
                <div className="flex items-end justify-between gap-6 pb-7">
                  <div>
                    <BigBytes value={total} className="text-[52px] leading-none font-semibold" />
                    <p className="mt-2 text-[13.5px] text-muted">
                      in {count(projects.length, 'project')} · <span className="num text-ink-2">{bytes(selBytes)}</span> selected
                    </p>
                  </div>
                  <Button variant="primary" size="lg" disabled={!selected.size} onClick={() => setConfirm(true)}>
                    Remove {bytes(selBytes)}
                  </Button>
                </div>
                <div className="overflow-hidden rounded-xl border border-line bg-raised">
                  {projects.map((p, i) => {
                    const ids = p.items.map((x) => x.id)
                    const on = ids.filter((id) => selected.has(id)).length
                    const recent = Date.now() - p.lastTouched < RECENT_MS
                    return (
                      <div key={p.path} className={cx('flex items-center gap-3.5 px-4 py-3', i > 0 && 'border-t border-line')}>
                        <Checkbox
                          state={on === 0 ? false : on === ids.length ? true : 'mixed'}
                          label={p.name}
                          onChange={(v) => {
                            const next = new Set(selected)
                            ids.forEach((id) => (v ? next.add(id) : next.delete(id)))
                            setSelected(next)
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium">{p.name}</span>
                            {recent && <Tag tone="amber">Active this week</Tag>}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted">
                            <span className="selectable truncate font-mono text-faint" title={p.path}>{p.path}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {p.items.map((a) => (
                              <Tag key={a.id} tone={selected.has(a.id) ? 'accent' : 'neutral'}>
                                {a.kind} · {bytes(a.bytes)}
                              </Tag>
                            ))}
                          </div>
                        </div>
                        <span className="hidden w-28 shrink-0 text-right text-[12px] text-faint lg:block">{ago(p.lastTouched)}</span>
                        <span className="num w-20 shrink-0 text-right text-[13.5px] text-ink-2">{bytes(p.bytes)}</span>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
            <div className="mt-8">
              <h2 className="mb-2.5 text-[12.5px] font-semibold text-muted">Looking in</h2>
              {rootsEditor}
            </div>
          </>
        )}
      </div>

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <h3 className="font-display text-[18px] font-semibold">Remove {bytes(selBytes)} of build artifacts?</h3>
        <p className="mt-1.5 text-[13.5px] text-muted">
          {count(selected.size, 'folder')} will be deleted permanently — they skip the Recycle Bin. Your source code is not touched; reinstall dependencies to get them back.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button variant="primary" autoFocus onClick={purge}>
            Remove
          </Button>
        </div>
      </Dialog>
    </Page>
  )
}
