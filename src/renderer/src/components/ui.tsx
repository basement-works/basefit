import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Check, Minus, Search, X } from 'lucide-react'
import { bytesParts, cx } from '@/lib/format'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={cx(
        'press inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' && 'h-8 px-3 text-[13px]',
        size === 'md' && 'h-9 px-4 text-[13.5px]',
        size === 'lg' && 'h-10 px-5 text-[14px]',
        variant === 'primary' && 'bg-accent text-accent-ink hover:bg-accent-hover shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.12)]',
        variant === 'secondary' && 'border border-line bg-raised text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)] hover:border-line-strong hover:bg-hover',
        variant === 'ghost' && 'text-ink-2 hover:bg-hover hover:text-ink',
        variant === 'danger' && 'bg-red text-white hover:opacity-90',
        className
      )}
    >
      {children}
    </button>
  )
}

export function Checkbox({ state, onChange, label }: { state: boolean | 'mixed'; onChange: (next: boolean) => void; label?: string }) {
  const on = state === true || state === 'mixed'
  return (
    <button
      role="checkbox"
      aria-checked={state === 'mixed' ? 'mixed' : state}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        onChange(state !== true)
      }}
      className={cx(
        'grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-[background-color,border-color,scale] duration-150 ease-out active:scale-[0.9]',
        on ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong bg-raised hover:border-muted'
      )}
    >
      {/* The mark settles in from slightly smaller — a check never appears from nothing. */}
      {state === true && <Check key="c" size={12} strokeWidth={3} className="check-in" />}
      {state === 'mixed' && <Minus key="m" size={12} strokeWidth={3} className="check-in" />}
    </button>
  )
}

export function Meter({ value, className, tone = 'accent' }: { value: number; className?: string; tone?: 'accent' | 'amber' | 'red' | 'ink' }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-track', className)}>
      <div
        className={cx(
          'h-full rounded-full transition-[width] duration-500 ease-out',
          tone === 'accent' && 'bg-accent',
          tone === 'amber' && 'bg-amber',
          tone === 'red' && 'bg-red',
          tone === 'ink' && 'bg-ink-2'
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function Indeterminate({ className }: { className?: string }) {
  return (
    <div className={cx('relative h-1 overflow-hidden rounded-full bg-track', className)}>
      <div className="indeterminate absolute inset-y-0 w-2/5 rounded-full bg-accent" />
    </div>
  )
}

export function Dot({ className }: { className?: string }) {
  return <span aria-hidden className={cx('breathe inline-block size-2 shrink-0 self-center rounded-full bg-(image:--ember) align-middle', className)} />
}

export function Tag({ children, tone = 'neutral', title }: { children: ReactNode; tone?: 'neutral' | 'amber' | 'accent' | 'red' | 'ok'; title?: string }) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-sunken text-muted',
        tone === 'amber' && 'bg-amber-soft text-amber',
        tone === 'accent' && 'bg-accent-soft text-accent',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'red' && 'bg-red-soft text-red'
      )}
    >
      {children}
    </span>
  )
}

/** Animates a number towards its target; gives sizes a sense of weight without being showy. */
export function useTween(target: number, ms = 700) {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      const val = a + (target - a) * eased
      setV(val)
      from.current = val
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

export function BigBytes({ value, className, unitClass }: { value: number; className?: string; unitClass?: string }) {
  const v = useTween(value)
  const [n, u] = bytesParts(v)
  return (
    <span className={cx('num font-display tracking-[-0.02em]', className)}>
      {n}
      <span className={cx('ml-1.5 font-sans tracking-normal text-muted', unitClass ?? 'text-[0.45em] font-medium')}>{u}</span>
    </span>
  )
}

export interface SearchProps {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}

export function SearchField({ value, onChange, placeholder = 'Search' }: SearchProps) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        ref.current?.focus()
        ref.current?.select()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  return (
    <label className="group relative flex h-9 w-60 items-center">
      <Search size={15} className="pointer-events-none absolute left-3 text-faint group-focus-within:text-accent" />
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onChange('')}
        placeholder={placeholder}
        spellCheck={false}
        aria-label={placeholder}
        className="h-full w-full rounded-lg border border-line bg-raised pr-14 pl-9 text-[13px] text-ink outline-none placeholder:text-faint focus:border-accent"
      />
      {value ? (
        <button aria-label="Clear search" onClick={() => onChange('')} className="absolute right-2 grid size-6 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink">
          <X size={13} />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-2.5 rounded border border-line px-1.5 font-sans text-[10.5px] text-faint">Ctrl F</kbd>
      )}
    </label>
  )
}

/** Case-insensitive "all words appear somewhere" match. */
export function matches(q: string, ...fields: (string | undefined | null)[]): boolean {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = fields.filter(Boolean).join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('group relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-200', on ? 'bg-(--switch-on)' : 'bg-(--switch-off)')}
    >
      {/* The thumb stretches while pressed and keeps its far edge put — it feels like it's being pulled. */}
      <span
        className={cx(
          'absolute top-[3px] left-[3px] h-4 w-4 rounded-full shadow-[0_1px_2px_rgb(0_0_0/0.18)] transition-[translate,width,background-color] duration-200 ease-out group-active:w-5',
          on ? 'translate-x-4 bg-(--thumb-on) group-active:translate-x-3' : 'bg-(--thumb-off)'
        )}
      />
    </button>
  )
}

/**
 * Segmented control. The active pill is a second, clipped copy of the options: moving the
 * clip glides the pill and swaps both colours in one motion, with no crossfade seam.
 */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  size = 'md',
  label
}: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  label?: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [clip, setClip] = useState<string | null>(null)
  const index = Math.max(0, options.findIndex(([v]) => v === value))

  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => {
      const btn = el.querySelectorAll<HTMLElement>('[data-seg]')[index]
      if (!btn) return
      const left = btn.offsetLeft
      const right = el.clientWidth - left - btn.offsetWidth
      setClip(`inset(2px ${right}px 2px ${left}px round 6px)`)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [index, options.length])

  const pad = size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-8 px-3 text-[13px]'
  const move = (step: number) => {
    const next = options[(index + step + options.length) % options.length]
    onChange(next[0])
    requestAnimationFrame(() => wrap.current?.querySelectorAll<HTMLElement>('[data-seg]')[(index + step + options.length) % options.length]?.focus())
  }

  return (
    <div
      ref={wrap}
      role="radiogroup"
      aria-label={label}
      className="relative inline-flex rounded-lg bg-sunken p-0.5"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') (e.preventDefault(), move(1))
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') (e.preventDefault(), move(-1))
      }}
    >
      {options.map(([v, l], i) => (
        <button
          key={String(v)}
          data-seg
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          onClick={() => onChange(v)}
          className={cx('relative shrink-0 rounded-md font-medium whitespace-nowrap text-muted transition-colors duration-150 hover:text-ink', pad)}
        >
          {l}
        </button>
      ))}
      {/* The active layer: identical layout, clipped to the selected option. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 inline-flex p-0.5"
        style={{ clipPath: clip ?? 'inset(50%)', transition: clip ? 'clip-path 240ms var(--ease-out)' : undefined }}
      >
        <span className="absolute inset-0.5 rounded-md bg-raised shadow-[0_1px_2px_rgb(0_0_0/0.1)]" />
        {options.map(([v, l]) => (
          <span key={String(v)} className={cx('relative grid shrink-0 place-items-center font-medium whitespace-nowrap text-ink', pad)}>
            {l}
          </span>
        ))}
      </div>
    </div>
  )
}

export interface RingSegment {
  id: string
  value: number
  color: string
  label?: string
}

/** Segmented donut gauge. Segments animate as values stream in. */
export function Ring({
  segments,
  total,
  size = 220,
  thickness = 18,
  active,
  onHover,
  children
}: {
  segments: RingSegment[]
  total: number
  size?: number
  thickness?: number
  active?: string | null
  onHover?: (id: string | null) => void
  children?: ReactNode
}) {
  const r = (size - thickness) / 2
  // Start empty and sweep in on mount, like a gauge powering up.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)))
    return () => cancelAnimationFrame(id)
  }, [])
  const c = 2 * Math.PI * r
  const gap = segments.length > 1 ? Math.min(3, c * 0.004) : 0
  let offset = 0
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={thickness} />
        {total > 0 &&
          segments.map((s) => {
            const len = ready ? Math.max(0, (s.value / total) * c - gap) : 0
            const el = (
              <circle
                key={s.id}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === s.id ? thickness + 4 : thickness}
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                onMouseEnter={() => onHover?.(s.id)}
                onMouseLeave={() => onHover?.(null)}
                style={{ transition: 'stroke-dasharray 900ms cubic-bezier(.2,.7,.2,1), stroke-dashoffset 900ms cubic-bezier(.2,.7,.2,1), stroke 400ms, stroke-width 200ms, opacity 200ms', opacity: active && active !== s.id ? 0.35 : 1 }}
              >
                {s.label && <title>{s.label}</title>}
              </circle>
            )
            offset += ready ? (s.value / total) * c : 0
            return el
          })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

export function Page({
  title,
  subtitle,
  actions,
  search,
  children
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  search?: SearchProps
  children: ReactNode
}) {
  return (
    <div className="flex h-full flex-col">
      <header className="drag flex min-h-[92px] items-end justify-between gap-6 px-10 pt-11 pb-5">
        <div className="min-w-0">
          <h1 className="font-display text-[27px] leading-[1.2] font-semibold tracking-[-0.025em]">{title}</h1>
          {subtitle && <div className="mt-1 max-w-[72ch] truncate text-[13.5px] text-muted">{subtitle}</div>}
        </div>
        {(actions || search) && (
          <div className="no-drag flex shrink-0 items-center gap-2">
            {actions}
            {search && <SearchField {...search} />}
          </div>
        )}
      </header>
      <div className="scroll min-h-0 flex-1 px-10 pb-10">{children}</div>
    </div>
  )
}

export function Dialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  // Stay mounted through a short exit; show the last content so it doesn't blank mid-fade.
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const last = useRef(children)
  if (open) last.current = children
  // Remember who opened the dialog before an autoFocus inside it steals focus, and hand it back on close.
  const returnFocus = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current && typeof document !== 'undefined') returnFocus.current = document.activeElement as HTMLElement | null
  wasOpen.current = open

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      return
    }
    if (!mounted) return
    setClosing(true)
    const t = setTimeout(() => {
      setMounted(false)
      setClosing(false)
      returnFocus.current?.focus?.()
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])

  if (!mounted && !open) return null
  return (
    <div
      className="dialog-backdrop fixed inset-0 z-50 grid place-items-center bg-[rgb(20_20_18/0.28)] p-6 backdrop-blur-[2px]"
      data-closing={closing || undefined}
      onMouseDown={closing ? undefined : onClose}
    >
      <div role="dialog" aria-modal className="dialog-panel w-full max-w-[440px] rounded-xl border border-line bg-raised p-6 shadow-soft" onMouseDown={(e) => e.stopPropagation()}>
        {open ? children : last.current}
      </div>
    </div>
  )
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 grid size-11 place-items-center rounded-xl border border-line bg-raised text-muted">{icon}</div>
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 max-w-[46ch] text-[13px] text-muted">{children}</div>}
    </div>
  )
}

export function Section({ label, aside, children, className }: { label: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="text-[12.5px] font-semibold text-muted">{label}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Ranked colour: index 0 (the biggest) is red, then orange, amber, lime, green, teal, blue… */
export const rankColor = (i: number) => (i >= 0 && i < 10 ? `var(--r${i})` : 'var(--rest)')

/**
 * Single-value gauge: thin stroke, rounded ends, quiet track. Sweeps in on mount and
 * eases between values, so it reads as an instrument rather than a pie slice.
 */
export function Gauge({ value, color, size = 104, thickness = 7, children }: { value: number; color: string; size?: number; thickness?: number; children?: ReactNode }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(Math.max(0, Math.min(1, value)))))
    return () => cancelAnimationFrame(id)
  }, [value])
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  const len = Math.max(0.0001, shown * c)
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="color-mix(in oklab, var(--ink) 9%, transparent)" strokeWidth={thickness} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${len} ${c}`}
          style={{ transition: 'stroke-dasharray 1100ms cubic-bezier(.2,.75,.2,1), stroke 400ms' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}
