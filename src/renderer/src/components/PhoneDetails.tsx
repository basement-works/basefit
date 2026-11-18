import { useEffect, useState, type ReactNode } from 'react'
import { BatteryCharging, BatteryFull, ChevronDown, Clock, Cpu, Gpu, HardDrive, MemoryStick, Monitor, RefreshCw, ShieldCheck, Smartphone, Usb, Wifi } from 'lucide-react'
import type { AndroidInfo } from '@shared/types'
import { api } from '@/lib/api'
import { bytes, cx } from '@/lib/format'
import { Dot } from './ui'

/** lucide has no SD card glyph; this one follows the same 24px, 2px-stroke grid. */
function SdCard({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 2h9a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7z" />
      <path d="M10 6v3M13 6v3M16 6v3" />
    </svg>
  )
}

/** Soft tinted square behind each icon; tones come from the app's ranked palette. */
function IconTile({ tone, children }: { tone: number; children: ReactNode }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-[10px]"
      style={{ color: `var(--r${tone})`, background: `color-mix(in oklab, var(--r${tone}) 14%, transparent)` }}
    >
      {children}
    </span>
  )
}

function MeterTile({ icon, tone, label, used, total, note }: { icon: ReactNode; tone: number; label: string; used: number; total: number; note?: string }) {
  const r = total ? used / total : 0
  const bar = r > 0.95 ? 'var(--red)' : r > 0.85 ? 'var(--amber)' : `var(--r${tone})`
  return (
    <div className="rounded-xl border border-line bg-raised p-4">
      <div className="flex items-center gap-3">
        <IconTile tone={tone}>{icon}</IconTile>
        <div className="min-w-0">
          <div className="text-[12px] text-muted">{label}</div>
          <div className="num truncate text-[15px] font-semibold">
            {bytes(total - used)} <span className="text-[12px] font-normal text-muted">free</span>
          </div>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-track">
        <div className="grow h-full rounded-full" style={{ width: `${Math.max(2, r * 100)}%`, background: bar }} />
      </div>
      <div className="num mt-1.5 flex justify-between text-[11.5px] text-faint">
        <span>{Math.round(r * 100)}% used</span>
        <span>{note ?? `of ${bytes(total)}`}</span>
      </div>
    </div>
  )
}

function Spec({ icon, tone, label, value, sub, warn }: { icon: ReactNode; tone: number; label: string; value: ReactNode; sub?: ReactNode; warn?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <IconTile tone={tone}>{icon}</IconTile>
      <div className="min-w-0 flex-1">
        <div className="text-[11.5px] tracking-[0.01em] text-muted">{label}</div>
        <div className="truncate text-[13.5px] font-medium text-ink">{value}</div>
        {sub && <div className={cx('truncate text-[12px]', warn ? 'text-amber' : 'text-faint')}>{sub}</div>}
      </div>
    </div>
  )
}

const ago = (date: string) => {
  const d = new Date(date)
  if (isNaN(+d)) return ''
  const months = Math.round((Date.now() - +d) / (30.4 * 864e5))
  return months < 1 ? 'this month' : months < 24 ? `${months} months old` : `over ${Math.floor(months / 12)} years old`
}

const uptime = (s: number) => {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return d ? `${d} day${d === 1 ? '' : 's'} ${h} h` : h ? `${h} h ${m} min` : `${m} min`
}

export default function PhoneDetails({ serial, wireless, onInfo }: { serial: string; wireless: boolean; onInfo?: (i: AndroidInfo) => void }) {
  const [info, setInfo] = useState<AndroidInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem('basefit:phone-details') !== 'closed'
    } catch {
      return true
    }
  })

  const load = async () => {
    setLoading(true)
    const i = await api.devices.androidInfo(serial).catch(() => null)
    setInfo(i)
    if (i) onInfo?.(i)
    setLoading(false)
  }
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serial])

  const toggle = () => {
    setOpen(!open)
    try {
      localStorage.setItem('basefit:phone-details', open ? 'closed' : 'open')
    } catch {}
  }

  const b = info?.battery
  const charging = b?.status === 'Charging' || b?.status === 'Full'
  const patchAge = info?.android.patch ? (Date.now() - +new Date(info.android.patch)) / (30.4 * 864e5) : 0
  const maxGHz = info ? Math.max(...info.cpu.clustersGHz, 0) : 0

  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between px-1">
        <button onClick={toggle} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-ink" aria-expanded={open}>
          <ChevronDown size={14} className={cx('transition-transform', !open && '-rotate-90')} />
          Phone details
          {loading && <Dot className="ml-1" />}
        </button>
        {open && info && (
          <button onClick={load} className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-muted hover:bg-hover hover:text-ink" aria-label="Refresh phone details">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        )}
      </div>

      {open && !info && !loading && <p className="px-1 text-[13px] text-muted">Couldn’t read details from this phone.</p>}

      {open && info && (
        <div className="rise space-y-3">
          <div className={cx('grid gap-3', info.sd ? 'grid-cols-3' : 'grid-cols-2')}>
            <MeterTile icon={<MemoryStick size={17} />} tone={7} label="Memory (RAM)" used={info.ram.total - info.ram.available} total={info.ram.total} />
            <MeterTile icon={<HardDrive size={17} />} tone={4} label="Internal storage" used={info.storage.used} total={info.storage.total} />
            {info.sd && <MeterTile icon={<SdCard size={17} />} tone={2} label="SD card" used={info.sd.used} total={info.sd.total} />}
          </div>

          <div className="stagger grid grid-cols-2 divide-line overflow-hidden rounded-xl border border-line bg-raised [&>*]:border-line [&>*:nth-child(n+3)]:border-t [&>*:nth-child(odd)]:border-r">
            <Spec
              icon={<Cpu size={17} />}
              tone={0}
              label="Processor"
              value={info.cpu.name}
              sub={[info.cpu.cores && `${info.cpu.cores} cores`, maxGHz && `up to ${maxGHz.toFixed(1)} GHz`, info.cpu.code].filter(Boolean).join(' · ')}
            />
            <Spec icon={<Gpu size={17} />} tone={8} label="Graphics" value={info.gpu ?? 'Unknown'} sub={info.gpuApi} />
            <Spec
              icon={<Smartphone size={17} />}
              tone={6}
              label="System"
              value={[`Android ${info.android.version}`, info.android.skin].filter(Boolean).join(' · ')}
              sub={[`API ${info.android.sdk}`, info.android.build].filter(Boolean).join(' · ')}
            />
            <Spec
              icon={<ShieldCheck size={17} />}
              tone={5}
              label="Security patch"
              value={info.android.patch ? new Date(info.android.patch).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : 'Unknown'}
              sub={info.android.patch ? ago(info.android.patch) : undefined}
              warn={patchAge > 6}
            />
            <Spec
              icon={charging ? <BatteryCharging size={17} /> : <BatteryFull size={17} />}
              tone={3}
              label="Battery"
              value={[b?.level != null && `${b.level}%`, b?.status].filter(Boolean).join(' · ')}
              sub={[b?.capacityMah && `≈ ${b.capacityMah.toLocaleString()} mAh`, b?.tempC != null && `${b.tempC.toFixed(1)} °C`, b?.health && `health ${b.health.toLowerCase()}`].filter(Boolean).join(' · ')}
              warn={!!b && (b.health !== 'Good' && b.health !== 'Unknown' || (b.tempC ?? 0) > 42)}
            />
            {info.display && (
              <Spec
                icon={<Monitor size={17} />}
                tone={1}
                label="Display"
                value={`${info.display.width} × ${info.display.height}`}
                sub={[info.display.dpi && `${info.display.dpi} dpi`, info.display.fps && `${Math.round(info.display.fps)} Hz`].filter(Boolean).join(' · ')}
              />
            )}
            <Spec icon={wireless ? <Wifi size={17} /> : <Usb size={17} />} tone={9} label="Connection" value={wireless ? 'Wireless debugging' : 'USB debugging'} sub={serial} />
            <Spec icon={<Clock size={17} />} tone={6} label="Uptime" value={uptime(info.uptimeSec)} sub={info.kernel && `Kernel ${info.kernel}`} />
          </div>
        </div>
      )}
    </section>
  )
}
