import { useState } from 'react'
import { ArrowRight, ChevronRight, HardDrive, Usb, Network } from 'lucide-react'
import { useApp, type View } from '@/lib/store'
import { HistoryDialog } from '@/components/History'
import { BigBytes, Button, Gauge, Meter, Page, Section, Tag, matches } from '@/components/ui'
import { ago, bytes, count, cx, usedOf } from '@/lib/format'
import type { Drive } from '@shared/types'
import { health } from './Storage'
import { Mascot, moodFor } from '@/components/Mascot'

export default function Overview() {
  const { drives, info, settings, go, phase, categories, deviceCount, lastScanAt, updateSettings } = useApp()
  const [q, setQ] = useState('')
  const [history, setHistory] = useState(false)
  const fixed = drives.filter((d) => d.kind === 'fixed')
  const found = categories.reduce((s, c) => s + c.bytes, 0)

  const actions: { title: string; body: string; cta: string; view: View }[] = [
    { title: 'Storage', body: 'What’s using each drive, and why.', cta: 'Analyze', view: 'storage' },
    {
      title: 'Clean up',
      body:
        phase === 'scanning'
          ? 'Scanning now…'
          : phase === 'results' && found
            ? `${bytes(found)} ready to review from your scan ${ago(lastScanAt ?? 0)}.`
            : settings?.deepClean
              ? 'Caches, leftovers and system areas.'
              : 'Caches, logs and leftovers.',
      cta: phase === 'results' ? 'Review' : 'Scan',
      view: 'clean'
    },
    { title: 'Apps', body: 'Uninstall cleanly, clear caches.', cta: 'Review', view: 'apps' },
    { title: 'Space Lens', body: 'Big folders, large files and duplicates.', cta: 'Explore', view: 'lens' },
    { title: 'Projects', body: 'Old node_modules, vendor and build folders.', cta: 'Find', view: 'projects' },
    {
      title: 'Devices',
      body: deviceCount ? `${count(deviceCount, 'device')} connected` : 'Phones, USB drives, SD cards.',
      cta: 'Open',
      view: 'devices'
    }
  ]
  const shownActions = actions.filter((a) => matches(q, a.title, a.body))
  const shownDrives = drives.filter((d) => matches(q, d.label, d.letter, d.fileSystem))
  // The mark reflects the fullest local drive.
  const fullest = fixed.reduce<{ r: number; letter: string } | null>((w, d) => { const r = d.total ? (d.total - d.free) / d.total : 0; return !w || r > w.r ? { r, letter: d.letter } : w }, null)
  const mood = { mood: moodFor(fullest?.r ?? 0), line: !fullest ? 'Hi!' : fullest.r > 0.95 ? `${fullest.letter} is almost full — a cleanup would help` : fullest.r > 0.85 ? `${fullest.letter} is getting full` : 'Plenty of room on every drive' }

  return (
    <Page title="Overview" subtitle={info ? `${info.host} · ${info.os}` : ' '} search={{ value: q, onChange: setQ, placeholder: 'Search' }}>
      <div className="max-w-[960px]">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
          {fixed.map((d) => (
            <DriveGauge key={d.letter} d={d} onOpen={() => go('storage')} />
          ))}
          <button onClick={() => setHistory(true)} className="press-sm group relative flex flex-col rounded-xl border border-line bg-raised p-6 text-left hover:shadow-soft">
            <Mascot mood={mood.mood} size={44} title={mood.line} className="absolute top-4 right-4 text-ink" />
            <p className="text-[12.5px] font-semibold text-muted">Cleaned with Basefit</p>
            <BigBytes value={settings?.stats.totalFreed ?? 0} className="mt-3 block text-[40px] leading-none font-semibold" />
            <p className="mt-auto flex items-center gap-1 pt-5 text-[12.5px] text-muted">
              {settings?.stats.cleans ? `${count(settings.stats.cleans, 'cleanup')} · last ${ago(settings.stats.lastCleanAt ?? 0)}` : 'Nothing cleaned yet'}
              <ChevronRight size={13} className="text-faint transition-transform group-hover:translate-x-0.5" />
              <span className="sr-only">Open history</span>
            </p>
          </button>
        </div>
        <HistoryDialog open={history} onClose={() => setHistory(false)} />

        {settings?.onboarded && !settings.watch && !settings.watchAsked && (
          <div className="rise mt-4 flex items-center gap-4 rounded-xl border border-line bg-raised px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">Want a heads-up before a drive fills up?</p>
              <p className="mt-0.5 text-[13px] text-muted">Basefit stays quietly in the tray and only speaks up when space runs low.</p>
            </div>
            <Button variant="ghost" onClick={() => updateSettings({ watchAsked: true })}>
              Not now
            </Button>
            <Button variant="primary" onClick={() => updateSettings({ watch: true, watchAsked: true })}>
              Turn on
            </Button>
          </div>
        )}

        {shownActions.length > 0 && (
          <Section label="Next steps" className="mt-9">
            <div className="stagger overflow-hidden rounded-xl border border-line bg-raised">
              {shownActions.map((a) => (
                <Action key={a.title} title={a.title} body={a.body} cta={a.cta} onClick={() => go(a.view)} />
              ))}
            </div>
          </Section>
        )}

        {shownDrives.length > 0 && (
          <Section label="Drives" className="mt-9">
            <div className="stagger overflow-hidden rounded-xl border border-line bg-raised">
              {shownDrives.map((d, i) => (
                <DriveRow key={d.letter} d={d} first={i === 0} onOpen={() => go('lens', d.letter + '\\')} />
              ))}
            </div>
          </Section>
        )}
        {!drives.length && <p className="mt-9 text-[13px] text-muted">Reading drives…</p>}
        {q && !shownActions.length && !shownDrives.length && <p className="mt-9 text-[13px] text-muted">Nothing matches “{q}”.</p>}
      </div>
    </Page>
  )
}

function DriveGauge({ d, onOpen }: { d: Drive; onOpen: () => void }) {
  const used = d.total - d.free
  const h = health(used, d.total)
  const color = h.tone === 'red' ? 'var(--red)' : h.tone === 'amber' ? 'var(--amber)' : 'var(--ok)'
  return (
    <button onClick={onOpen} className="press-sm group flex items-center gap-5 rounded-xl border border-line bg-raised p-5 text-left hover:shadow-soft">
      <Gauge value={d.total ? used / d.total : 0} color={color} size={100} thickness={6}>
        <div className="leading-none">
          <div className="num text-[19px] font-semibold tracking-[-0.02em]">
            {d.total ? Math.round((used / d.total) * 100) : 0}
            <span className="ml-px text-[12px] font-medium text-muted">%</span>
          </div>
          <div className="mt-1 text-[10.5px] text-faint">used</div>
        </div>
      </Gauge>
      <div className="min-w-0">
        <p className="flex gap-1.5 text-[12.5px] font-semibold text-muted">
          <span className="truncate">{d.label}</span>
          <span className="shrink-0 font-normal text-faint">{d.letter}</span>
        </p>
        <BigBytes value={d.free} className="mt-1 block text-[28px] leading-none font-semibold" />
        <p className="num mt-1 text-[12px] text-muted">{usedOf(d.total - d.free, d.total)} used</p>
        <span className="mt-2 inline-block">
          <Tag tone={h.tone}>{h.label}</Tag>
        </span>
      </div>
    </button>
  )
}

function Action({ title, body, cta, onClick }: { title: string; body: string; cta: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex w-full items-center gap-4 border-t border-line px-5 py-4 text-left first:border-t-0 hover:bg-hover">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        <div className="mt-0.5 truncate text-[13px] text-muted">{body}</div>
      </div>
      <span className="flex items-center gap-1 text-[13px] font-medium text-accent opacity-80 transition-opacity group-hover:opacity-100">
        {cta}
        <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  )
}

export function DriveRow({ d, first, onOpen }: { d: Drive; first?: boolean; onOpen?: () => void }) {
  const used = d.total - d.free
  const ratio = d.total ? used / d.total : 0
  const Icon = d.kind === 'removable' || d.kind === 'usb' ? Usb : d.kind === 'network' ? Network : HardDrive
  return (
    <button onClick={onOpen} className={cx('flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-hover', !first && 'border-t border-line')}>
      <Icon size={17} className="shrink-0 text-muted" strokeWidth={1.7} />
      <div className="w-44 min-w-0">
        <div className="truncate font-medium">
          {d.label} <span className="font-normal text-muted">({d.letter})</span>
        </div>
        <div className="text-[12px] text-faint">{d.fileSystem}</div>
      </div>
      <Meter value={ratio} className="flex-1" tone={ratio > 0.95 ? 'red' : ratio > 0.85 ? 'amber' : 'accent'} />
      <span className="num w-40 shrink-0 text-right text-[12.5px] text-muted">
        {usedOf(d.total - d.free, d.total)}
      </span>
    </button>
  )
}
