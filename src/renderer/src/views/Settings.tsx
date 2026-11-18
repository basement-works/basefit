import { createContext, useContext, useState, type ReactNode } from 'react'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { Button, Page, Switch, matches } from '@/components/ui'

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
            value={settings.theme}
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark']
            ]}
            onChange={(theme) => updateSettings({ theme })}
          />
        </Row>
        <Row label="Deep clean" hint="Also scan system areas and work around locked files.">
          <Switch on={settings.deepClean} onChange={(deepClean) => updateSettings({ deepClean })} label="Deep clean" />
        </Row>
        <Row label="Old installers" hint="Suggest installers in Downloads older than this.">
          <Segmented<number>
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
              className="h-9 w-72 rounded-lg border border-line-strong bg-panel px-3 font-mono text-[12.5px] outline-none placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent-soft"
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
        <Row label="About" hint="Basefit by Basement Works. Deletes permanently — you always review first.">
          <span className="num text-[13px] text-muted">Version {update?.current ?? "—"}</span>
        </Row>
      </div>
      </Query.Provider>
    </Page>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const q = useContext(Query)
  if (!matches(q, label, hint)) return null
  return (
    <div className="flex items-center justify-between gap-8 py-4">
      <div className="min-w-0">
        <div className="font-medium">{label}</div>
        {hint && <div className="mt-0.5 truncate text-[12.5px] text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" className="inline-flex rounded-lg bg-sunken p-0.5">
      {options.map(([v, l]) => (
        <button
          key={String(v)}
          role="radio"
          aria-checked={v === value}
          onClick={() => onChange(v)}
          className={cx('h-8 rounded-md px-3 text-[13px] transition-colors', v === value ? 'bg-raised font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]' : 'text-muted hover:text-ink')}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
