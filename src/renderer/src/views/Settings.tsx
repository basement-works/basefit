import { createContext, useContext, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { Button, Page, Segmented, Switch, matches } from '@/components/ui'

const Query = createContext('')
import { cx } from '@/lib/format'
import { UpdateControls } from '@/components/Update'
import type { Settings } from '@shared/types'

export default function SettingsView() {
  const { settings, updateSettings, info, update } = useApp()
  const [adb, setAdb] = useState(settings?.adbPath ?? '')
  const [q, setQ] = useState('')
  if (!settings) return null

  return (
    <Page title="Settings" search={{ value: q, onChange: setQ, placeholder: 'Search settings' }}>
      <Query.Provider value={q}>
      <div className="max-w-[720px] divide-y divide-line border-y border-line">
        <Row label="Appearance" hint="Follows Windows unless you choose otherwise.">
          <Segmented<Settings['theme']>
            label="Appearance"
            value={settings.theme}
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark']
            ]}
            onChange={(theme) => updateSettings({ theme })}
          />
        </Row>
        <Row label="Watch my drives" hint="Stays in the tray, starts with Windows, and tells you when space runs low.">
          <Switch on={settings.watch} onChange={(watch) => updateSettings({ watch, watchAsked: true })} label="Watch my drives" />
        </Row>
        <Row
          label="Never touch"
          hint="Basefit removes nothing in these folders."
          below={
            settings.excluded.length > 0 && (
              <ul className="mt-3 space-y-1">
                {settings.excluded.map((p) => (
                  <li key={p} className="flex h-9 items-center gap-2 rounded-lg bg-panel pr-1.5 pl-3">
                    <span className="selectable min-w-0 flex-1 truncate text-[13px] text-ink-2" title={p}>
                      {p}
                    </span>
                    <button aria-label={`Remove ${p}`} className="grid size-6 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink" onClick={() => updateSettings({ excluded: settings.excluded.filter((x) => x !== p) })}>
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )
          }
        >
          <Button
            size="sm"
            onClick={async () => {
              const p = await api.sys.pickFolder()
              if (p && !settings.excluded.some((x) => x.toLowerCase() === p.toLowerCase())) updateSettings({ excluded: [...settings.excluded, p] })
            }}
          >
            <Plus size={14} /> Add folder
          </Button>
        </Row>
        <Row label="Deep clean" hint="Also scan system areas and work around locked files.">
          <Switch on={settings.deepClean} onChange={(deepClean) => updateSettings({ deepClean })} label="Deep clean" />
        </Row>
        <Row label="Old installers" hint="Suggest installers in Downloads older than this.">
          <Segmented<number>
            label="Old installers"
            value={settings.downloadsAgeDays}
            options={[
              [14, '2 weeks'],
              [30, '1 month'],
              [90, '3 months'],
              [180, '6 months']
            ]}
            onChange={(downloadsAgeDays) => updateSettings({ downloadsAgeDays })}
          />
        </Row>
        <Row label="adb location" hint="Leave empty to detect it automatically.">
          <div className="flex gap-2">
            <input
              value={adb}
              onChange={(e) => setAdb(e.target.value)}
              onBlur={() => adb !== settings.adbPath && updateSettings({ adbPath: adb.trim() })}
              placeholder="C:\platform-tools\adb.exe"
              spellCheck={false}
              className="h-9 w-72 rounded-lg border border-line-strong bg-panel px-3 font-mono text-[12.5px] outline-none placeholder:text-faint focus:border-accent"
            />
          </div>
        </Row>
        <Row label="Permissions" hint="Needed to clean system folders.">
          {info?.isAdmin ? (
            <span className="text-[13px] text-accent">Running as administrator</span>
          ) : (
            <Button size="sm" onClick={() => api.sys.relaunchAdmin()}>
              Restart as administrator
            </Button>
          )}
        </Row>
        <Row label="Tour" hint="A 30-second walk through each part of Basefit.">
          <Button size="sm" onClick={() => useApp.getState().setTour(true)}>
            Take the tour
          </Button>
        </Row>
        <Row label="Updates" hint="New versions install in place — your settings are kept.">
          <UpdateControls />
        </Row>
        <Row label="About" hint="Basefit by Basement Works. You always review before anything is removed.">
          <span className="num text-[13px] text-muted">Version {update?.current ?? "—"}</span>
        </Row>
      </div>
      </Query.Provider>
    </Page>
  )
}

function Row({ label, hint, below, children }: { label: string; hint?: string; below?: ReactNode; children: ReactNode }) {
  const q = useContext(Query)
  if (!matches(q, label, hint)) return null
  return (
    <div className="py-4">
    <div className="flex items-center justify-between gap-8">
      <div className="min-w-0">
        <div className="font-medium">{label}</div>
        {hint && <div className="mt-0.5 truncate text-[12.5px] text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
    {below}
    </div>
  )
}
