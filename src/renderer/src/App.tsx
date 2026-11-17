import { useEffect, useState } from 'react'
import { CleaningOverlay } from '@/components/CleaningOverlay'
import { LayoutGrid, Sparkles, PieChart, FolderGit2, Smartphone, Settings2, ShieldCheck, ShieldAlert, Gauge, Package } from 'lucide-react'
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
import { Dot } from '@/components/ui'
import { api } from '@/lib/api'

const NAV: { id: View; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'storage', label: 'Storage', icon: Gauge },
  { id: 'clean', label: 'Clean up', icon: Sparkles },
  { id: 'apps', label: 'Apps', icon: Package },
  { id: 'lens', label: 'Space Lens', icon: PieChart },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'devices', label: 'Devices', icon: Smartphone }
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
  const { view, go, load, info, phase, deviceCount } = useApp()
  useTheme()
  useEffect(() => {
    load()
  }, [load])
  const preview = hash === '#preview-cleaning' ? <CleaningOverlay progress={{ done: 3, total: 8, label: 'Cleaning Google Chrome · Profile 12', freed: 1.83e9 }} /> : null

  return (
    <div className="flex h-full">
      {preview}
      <aside className="flex w-[228px] shrink-0 flex-col border-r border-line bg-panel">
        <div className="drag flex h-[60px] items-center gap-2.5 px-5 pt-1">
          <Logo />
          <span className="font-display text-[15px] font-semibold tracking-[-0.01em]">Basefit</span>
        </div>
        <nav className="flex flex-col gap-0.5 px-3 pt-2">
          {NAV.map((n) => {
            const active = view === n.id
            const Icon = n.icon
            return (
              <button
                key={n.id}
                onClick={() => go(n.id)}
                className={cx(
                  'relative flex h-9 items-center gap-3 rounded-lg px-3 text-left text-[13.5px] transition-colors',
                  active ? 'bg-raised font-medium text-ink shadow-[0_0_0_1px_var(--line)]' : 'text-ink-2 hover:bg-sunken/70 hover:text-ink'
                )}
              >
                <Icon size={16} strokeWidth={active ? 2.1 : 1.8} className={active ? 'text-accent' : 'text-muted'} />
                <span className="flex-1">{n.label}</span>
                {n.id === 'clean' && phase === 'scanning' && <Dot />}
                {n.id === 'clean' && phase === 'cleaning' && <Dot />}
                {n.id === 'devices' && deviceCount > 0 && (
                  <span className="num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent-soft px-1 text-[11px] font-semibold text-accent">{deviceCount}</span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-0.5 px-3 pb-3">
          <button
            onClick={() => go('settings')}
            className={cx(
              'flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] transition-colors',
              view === 'settings' ? 'bg-raised font-medium text-ink shadow-[0_0_0_1px_var(--line)]' : 'text-ink-2 hover:bg-sunken/70'
            )}
          >
            <Settings2 size={16} strokeWidth={1.8} className={view === 'settings' ? 'text-accent' : 'text-muted'} />
            Settings
          </button>
          {info && (
            <div className="mt-2 flex items-center gap-2.5 border-t border-line px-3 pt-3 text-[12px] text-muted">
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
      <main key={view} className="page-in min-w-0 flex-1">
        {view === 'overview' && <Overview />}
        {view === 'storage' && <Storage />}
        {view === 'clean' && <Clean />}
        {view === 'apps' && <Apps />}
        {view === 'lens' && <SpaceLens />}
        {view === 'projects' && <Projects />}
        {view === 'devices' && <Devices />}
        {view === 'settings' && <SettingsView />}
      </main>
    </div>
  )
}

function Logo() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
      <rect x="1" y="1" width="18" height="18" rx="5.5" fill="var(--accent)" />
      <path d="M6 13.5h8M7.5 10h5M9 6.5h2" stroke="var(--accent-ink)" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
