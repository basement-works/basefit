import { useState } from 'react'
import { ArrowRight, HardDrive, Usb, Network } from 'lucide-react'
import { useApp, type View } from '@/lib/store'
import { BigBytes, Meter, Page, Ring, Section, Tag, matches } from '@/components/ui'
import { ago, bytes, count, cx } from '@/lib/format'
import type { Drive } from '@shared/types'
import { health } from './Storage'

export default function Overview() {
  const { drives, info, settings, go, phase, categories, deviceCount, lastScanAt } = useApp()
  const [q, setQ] = useState('')
  const fixed = drives.filter((d) => d.kind === 'fixed')
  const found = categories.reduce((s, c) => s + c.bytes, 0)

  const actions: { title: string; body: string; cta: string; view: View }[] = [
    { title: 'Storage', body: 'See what’s using each drive and why, part by part.', cta: 'Analyze', view: 'storage' },
    {
      title: 'Clean up',
      body:
        phase === 'scanning'
          ? 'Scanning now…'
          : phase === 'results' && found
            ? `${bytes(found)} ready to review from your scan ${ago(lastScanAt ?? 0)}.`
            : settings?.deepClean
              ? 'Deep clean is on: caches, leftovers and system areas.'
              : 'Find caches, logs and leftovers that are safe to remove.',
      cta: phase === 'results' ? 'Review' : 'Scan',
      view: 'clean'
    },
    { title: 'Apps', body: 'Uninstall what you don’t use and sweep up the files apps leave behind.', cta: 'Review', view: 'apps' },
    { title: 'Space Lens', body: 'Browse folders by size, then decide what to keep.', cta: 'Explore', view: 'lens' },
    { title: 'Projects', body: 'Reclaim node_modules, build folders and vendor directories from old projects.', cta: 'Find', view: 'projects' },
    {
      title: 'Devices',
      body: deviceCount ? `${count(deviceCount, 'device')} ready to clean.` : 'Clean a phone over USB or Wi-Fi, or a USB drive or SD card.',
      cta: 'Open',
      view: 'devices'
    }
  ]
  const shownActions = actions.filter((a) => matches(q, a.title, a.body))
  const shownDrives = drives.filter((d) => matches(q, d.label, d.letter, d.fileSystem))

  return (
    <Page title="Overview" subtitle={info ? `${info.host} · ${info.os}` : ' '} search={{ value: q, onChange: setQ, placeholder: 'Search' }}>
      <div className="max-w-[960px]">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
          {fixed.map((d) => (
            <DriveGauge key={d.letter} d={d} onOpen={() => go('storage')} />
          ))}
          <div className="flex flex-col rounded-2xl border border-line bg-raised p-6">
            <p className="text-[12.5px] font-semibold text-muted">Cleaned with Basefit</p>
            <BigBytes value={settings?.stats.totalFreed ?? 0} className="mt-3 block text-[40px] leading-none font-semibold" />
            <p className="mt-auto pt-5 text-[12.5px] text-muted">
              {settings?.stats.cleans ? `${count(settings.stats.cleans, 'basefit')} · last ${ago(settings.stats.lastCleanAt ?? 0)}` : 'Nothing cleaned yet'}
            </p>
          </div>
        </div>

        {shownActions.length > 0 && (
          <Section label="Next steps" className="mt-9">
            <div className="stagger overflow-hidden rounded-2xl border border-line bg-raised">
              {shownActions.map((a) => (
                <Action key={a.title} title={a.title} body={a.body} cta={a.cta} onClick={() => go(a.view)} />
              ))}
            </div>
          </Section>
        )}

        {shownDrives.length > 0 && (
          <Section label="Drives" className="mt-9">
            <div className="stagger overflow-hidden rounded-2xl border border-line bg-raised">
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
  const color = h.tone === 'red' ? 'var(--red)' : h.tone === 'amber' ? 'var(--amber)' : 'var(--accent)'
  return (
    <button onClick={onOpen} className="group flex items-center gap-5 rounded-2xl border border-line bg-raised p-5 text-left transition-shadow hover:shadow-soft">
      <Ring size={112} thickness={11} total={d.total} segments={[{ id: 'used', value: used, color }]}>
        <div>
          <div className="num font-display text-[20px] leading-none font-semibold">{d.total ? Math.round((used / d.total) * 100) : 0}%</div>
          <div className="mt-0.5 text-[11px] text-muted">used</div>
        </div>
      </Ring>
      <div className="min-w-0">
        <p className="truncate text-[12.5px] font-semibold text-muted">
          {d.label} ({d.letter})
        </p>
        <BigBytes value={d.free} className="mt-1 block text-[28px] leading-none font-semibold" />
        <p className="num mt-1 text-[12px] text-muted">free of {bytes(d.total)}</p>
        <span className="mt-2 inline-block">
          <Tag tone={h.tone}>{h.label}</Tag>
        </span>
      </div>
    </button>
  )
}

function Action({ title, body, cta, onClick }: { title: string; body: string; cta: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex w-full items-center gap-4 border-t border-line px-5 py-4 text-left first:border-t-0 hover:bg-panel">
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
    <button onClick={onOpen} className={cx('flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-panel', !first && 'border-t border-line')}>
      <Icon size={17} className="shrink-0 text-muted" strokeWidth={1.7} />
      <div className="w-44 min-w-0">
        <div className="truncate font-medium">
          {d.label} <span className="font-normal text-muted">({d.letter})</span>
        </div>
        <div className="text-[12px] text-faint">{d.fileSystem}</div>
      </div>
      <Meter value={ratio} className="flex-1" tone={ratio > 0.95 ? 'red' : ratio > 0.85 ? 'amber' : 'accent'} />
      <span className="num w-40 shrink-0 text-right text-[12.5px] text-muted">
        {bytes(d.free)} free of {bytes(d.total)}
      </span>
    </button>
  )
}
