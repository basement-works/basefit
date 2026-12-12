import { useEffect, useState } from 'react'
import { CleaningOverlay } from '@/components/CleaningOverlay'
import { LayoutGrid, Sparkles, PieChart, FolderGit2, Smartphone, Settings2, ShieldCheck, ShieldAlert, Gauge, Package, LifeBuoy } from 'lucide-react'
import { useApp, type View } from '@/lib/store'
import { cx } from '@/lib/format'
import Overview from '@/views/Overview'
import Clean from '@/views/Clean'
import SpaceLens from '@/views/SpaceLens'
import Projects from '@/views/Projects'
import Devices from '@/views/Devices'
import SettingsView from '@/views/Settings'
import Storage from '@/views/Storage'
import Apps from '@/views/Apps'
import Recovery from '@/views/Recovery'
import { Dot } from '@/components/ui'
import { Wordmark } from '@/components/Logo'
import Tour from '@/components/Tour'
import { UpdateCard } from '@/components/Update'
import { Mascot } from '@/components/Mascot'
import { api } from '@/lib/api'

const NAV: { id: View; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'storage', label: 'Storage', icon: Gauge },
  { id: 'clean', label: 'Clean up', icon: Sparkles },
  { id: 'apps', label: 'Apps', icon: Package },
  { id: 'lens', label: 'Space Lens', icon: PieChart },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'devices', label: 'Devices', icon: Smartphone },
  { id: 'recovery', label: 'Recovery', icon: LifeBuoy }
]

const PAGES: [View, () => React.JSX.Element | null][] = [
  ['overview', Overview],
  ['storage', Storage],
  ['clean', Clean],
  ['apps', Apps],
  ['lens', SpaceLens],
  ['projects', Projects],
  ['devices', Devices],
  ['recovery', Recovery],
  ['settings', SettingsView]
]

function useTheme() {
  const theme = useApp((s) => s.settings?.theme ?? 'system')
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function useHash() {
  const [h, setH] = useState(location.hash)
  useEffect(() => {
    const on = () => setH(location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return h
}

export default function App() {
  // Design preview of the cleaning overlay (no files are touched): open with #preview-cleaning
  const hash = useHash()
  const { view, go, load, info, phase, deviceCount, recoveryJobs } = useApp()
  // Every page stays mounted once opened (just hidden), so scans, repairs and results
  // keep going while you look at another page.
  const [visited, setVisited] = useState<Set<View>>(() => new Set([view]))
  useEffect(() => {
    setVisited((v) => (v.has(view) ? v : new Set(v).add(view)))
  }, [view])
  useTheme()
  useEffect(() => {
    load()
  }, [load])
  const preview =
    hash === '#preview-cleaning' ? (
      <CleaningOverlay progress={{ done: 3, total: 8, label: 'Cleaning Google Chrome · Profile 12', freed: 1.83e9 }} />
    ) : hash === '#preview-mascot' ? (
      <div className="fixed inset-0 z-[100] flex items-center justify-center gap-16 bg-bg text-ink">
        {(['happy', 'meh', 'sad'] as const).map((m) => (
          <div key={m} className="flex flex-col items-center gap-3 text-[12.5px] text-muted">
            <Mascot mood={m} size={120} />
            {m}
          </div>
        ))}
      </div>
    ) : null

  return (
    <div className="flex h-full">
      {preview}
      <Tour />
      <aside className="flex w-[240px] shrink-0 flex-col border-r border-line/70 bg-panel">
        <div className="drag flex h-[60px] items-center gap-2.5 px-5 pt-1">
          <Wordmark />
        </div>
        <nav className="flex flex-col gap-px px-3 pt-3">
          {NAV.map((n) => {
            const active = view === n.id
            const Icon = n.icon
            return (
              <button
                key={n.id}
                data-tour={n.id}
                onClick={() => go(n.id)}
                className={cx(
                  'press-sm relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px]',
                  active ? 'bg-active text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
                )}
              >
                {/* Ember tick marks the page you're on, like the lit layer of the mark. */}
                <span
                  aria-hidden
                  className={cx('absolute top-1.5 bottom-1.5 -left-3 w-[3px] rounded-r-full transition-[opacity,transform] duration-200', active ? 'opacity-100' : 'scale-y-50 opacity-0')}
                  style={{ background: 'linear-gradient(180deg, #ff8a3d, #ff4f6d 55%, #b14dff)' }}
                />
                <Icon size={16} strokeWidth={1.6} className={active ? 'text-ink' : 'text-muted'} />
                <span className="flex-1">{n.label}</span>
                {n.id === 'recovery' && recoveryJobs.length > 0 && <Dot />}
                {n.id === 'recovery' && <span className="rounded px-1 text-[10px] font-semibold tracking-wide text-amber uppercase ring-1 ring-amber/40">Beta</span>}
                {n.id === 'clean' && phase === 'scanning' && <Dot />}
                {n.id === 'clean' && phase === 'cleaning' && <Dot />}
                {n.id === 'devices' && deviceCount > 0 && (
                  <span className="num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent-soft px-1 text-[11px] font-semibold text-accent">{deviceCount}</span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto">
          <UpdateCard />
        </div>
        <div className="flex flex-col gap-0.5 px-3 pb-3">
          <button
            onClick={() => go('settings')}
            data-tour="settings"
            className={cx(
              'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors duration-150',
              view === 'settings' ? 'bg-active text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
            )}
          >
            <Settings2 size={16} strokeWidth={1.6} className={view === 'settings' ? 'text-ink' : 'text-muted'} />
            Settings
          </button>
          {info && (
            <div data-tour="admin" className="mt-2 flex items-center gap-2.5 border-t border-line px-3 pt-3 text-[12px] text-muted">
              {info.isAdmin ? <ShieldCheck size={14} className="text-accent" /> : <ShieldAlert size={14} className="text-faint" />}
              <span className="flex-1 truncate">{info.isAdmin ? 'Administrator' : 'Standard access'}</span>
              {!info.isAdmin && (
                <button className="text-[12px] font-medium text-accent hover:underline" onClick={() => api.sys.relaunchAdmin()} title="Restart Basefit with administrator rights to clean system folders">
                  Elevate
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
      {PAGES.map(([id, Page]) =>
        visited.has(id) || view === id ? (
          <main key={id} hidden={view !== id} className="page-in min-w-0 flex-1">
            <Page />
          </main>
        ) : null
      )}
    </div>
  )
}

