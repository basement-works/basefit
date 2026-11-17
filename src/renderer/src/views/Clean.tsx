import { useState } from 'react'
import { Layers, Sparkles } from 'lucide-react'
import { useApp } from '@/lib/store'
import { BigBytes, Button, Indeterminate, Page, Switch, Tag, matches } from '@/components/ui'
import { CleanBar, Cleaning, Done, ResultsList } from '@/components/Results'
import { api } from '@/lib/api'
import { bytes, cx } from '@/lib/format'

const CHECKS: [string, string, boolean?][] = [
  ['System', 'Temp files, crash dumps, thumbnail and shader caches, update leftovers, emptying the Recycle Bin'],
  ['Browsers', 'Chrome, Edge, Brave, Firefox, Opera, Vivaldi, Arc — cache only, never history or passwords'],
  ['Apps', 'Discord, Slack, Teams, VS Code, Cursor, Spotify, Steam, Notion and more'],
  ['Developer tools', 'npm, Yarn, Bun, pip, Composer, NuGet, Go, Cargo, Gradle'],
  ['Worth a look', 'Old installers in Downloads and iPhone backups — off by default, you choose'],
  ['Deep: system', 'Windows component store (DISM), Prefetch, every Windows log, event logs, Windows.old', true],
  ['Deep: apps', 'Microsoft Store app caches, Windows web cache, Adobe media cache, Java and Unity caches', true],
  ['Deep: method', 'Closes apps that lock their caches, retries files that were in use, then flushes DNS', true]
]

export function DeepToggle({ compact }: { compact?: boolean }) {
  const { settings, updateSettings } = useApp()
  const on = !!settings?.deepClean
  return (
    <label className={cx('flex cursor-pointer items-center gap-3', compact ? 'text-[13px]' : 'rounded-2xl border border-line bg-raised p-5')}>
      {!compact && (
        <div className={cx('grid size-10 shrink-0 place-items-center rounded-xl transition-colors', on ? 'bg-accent-soft text-accent' : 'bg-sunken text-muted')}>
          <Layers size={18} />
        </div>
      )}
      <div className="flex-1">
        <p className={cx('font-medium', compact && 'text-ink-2')}>Deep clean</p>
        {!compact && <p className="text-[13px] text-muted">Looks in system areas too and works around locked files. Takes longer; some parts need administrator rights.</p>}
      </div>
      <Switch on={on} onChange={(v) => updateSettings({ deepClean: v })} label="Deep clean" />
    </label>
  )
}

export default function Clean() {
  const { phase, scanning, categories, selection, setSelection, scan, cancelScan, clean, progress, result, reset, info, settings } = useApp()
  const [q, setQ] = useState('')
  const found = categories.reduce((s, c) => s + c.bytes, 0)
  const deep = !!settings?.deepClean

  if (phase === 'cleaning')
    return (
      <Page title="Clean up">
        <Cleaning progress={progress} />
      </Page>
    )

  if (phase === 'done' && result)
    return (
      <Page title="Clean up">
        <Done
          result={result}
          onDone={reset}
          note={(result as typeof result & { closedApps?: string[] }).closedApps?.length ? `Closed ${(result as typeof result & { closedApps: string[] }).closedApps.map((e) => e.replace(/\.exe$/i, '')).join(', ')} to clean their caches — open them again whenever you like.` : undefined}
        />
      </Page>
    )

  if (phase === 'scanning')
    return (
      <Page
        title="Clean up"
        subtitle={deep ? 'Deep scan: looking through caches, leftovers and system areas. Nothing is removed until you say so.' : 'Looking through caches and leftovers. Nothing is removed until you say so.'}
        actions={
          <Button variant="ghost" onClick={cancelScan}>
            Stop
          </Button>
        }
      >
        <div className="max-w-[860px]">
          <BigBytes value={found} className="text-[52px] leading-none font-semibold" />
          <p className="mt-2 h-5 truncate text-[13.5px] text-muted">{scanning.length ? `Checking ${scanning.map((s) => s.name).join(', ')}` : categories.length ? 'Finishing up…' : 'Getting ready…'}</p>
          <Indeterminate className="mt-6 mb-8" />
          <ul className="space-y-1">
            {[...categories]
              .sort((a, b) => b.bytes - a.bytes)
              .map((c) => (
                <li key={c.id} className="rise flex justify-between border-b border-line py-2 text-[13.5px]">
                  <span className="text-ink-2">{c.name}</span>
                  <span className="num text-muted">{bytes(c.bytes)}</span>
                </li>
              ))}
          </ul>
        </div>
      </Page>
    )

  if (phase === 'results')
    return (
      <Page
        title="Clean up"
        subtitle={
          <span className="flex items-center gap-2">
            Review what Basefit found. Everything here can be rebuilt by the app that made it.
            {deep && <Tag tone="accent">Deep</Tag>}
          </span>
        }
        search={{ value: q, onChange: setQ, placeholder: 'Search results' }}
        actions={
          <Button variant="ghost" onClick={scan}>
            Scan again
          </Button>
        }
      >
        <div className="max-w-[860px]">
          {categories.length ? (
            <>
              <CleanBar key={String(deep)} categories={categories} selection={selection} onChange={setSelection} onClean={clean} deep={deep} />
              <ResultsList categories={categories} selection={selection} onChange={setSelection} onAdmin={() => api.sys.relaunchAdmin()} query={q} />
              {q && !categories.some((c) => matches(q, c.name, c.description) || c.items.some((i) => matches(q, i.label, i.detail, i.path))) && (
                <p className="py-8 text-center text-[13px] text-muted">Nothing matches “{q}”.</p>
              )}
            </>
          ) : (
            <div className="py-16 text-center">
              <p className="font-display text-[22px] font-semibold">All clean.</p>
              <p className="mt-1 text-muted">Nothing worth cleaning right now.</p>
            </div>
          )}
        </div>
      </Page>
    )

  const checks = CHECKS.filter(([k, v, isDeep]) => (deep || !isDeep) && matches(q, k, v))
  return (
    <Page
      title="Clean up"
      subtitle="Find caches, logs and leftovers that are safe to remove. You review everything before anything is deleted."
      search={{ value: q, onChange: setQ, placeholder: 'Search what gets checked' }}
    >
      <div className="max-w-[860px] space-y-3">
        <div className="flex items-center gap-5 rounded-2xl border border-line bg-raised p-6">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <Sparkles size={20} />
          </div>
          <div className="flex-1">
            <p className="font-medium">{deep ? 'Deep scan this PC' : 'Scan this PC'}</p>
            <p className="text-[13px] text-muted">
              {deep ? 'Includes system areas; can take a few minutes.' : 'Usually takes a minute or two.'} Your documents, photos and settings are never part of a scan.
            </p>
          </div>
          <Button variant="primary" size="lg" onClick={scan}>
            Start scan
          </Button>
        </div>
        <DeepToggle />

        <h2 className="mt-9 mb-2 pt-6 text-[12.5px] font-semibold text-muted">What gets checked</h2>
        <dl className="divide-y divide-line border-y border-line">
          {checks.map(([k, v, isDeep]) => (
            <div key={k} className="grid grid-cols-[160px_1fr] gap-4 py-3 text-[13.5px]">
              <dt className={cx('font-medium', isDeep && 'text-accent')}>{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
          {!checks.length && <p className="py-3 text-[13px] text-muted">Nothing matches “{q}”.</p>}
        </dl>
        {info && !info.isAdmin && (
          <p className="mt-4 text-[12.5px] text-faint">
            Some system folders need administrator rights. They show up in the results with a lock, and you can elevate from there.
          </p>
        )}
      </div>
    </Page>
  )
}
