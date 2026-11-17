import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { CleanProgress } from '@shared/types'
import { BigBytes } from './ui'
import { bytes } from '@/lib/format'

const SIZE = 320
const C = SIZE / 2
const GRID = 8
const CELL = 17
const GAP = 5

/** Deterministic "which blocks are junk" pattern so the illustration is stable between renders. */
const junk = (i: number) => ((i * 2654435761) >>> 0) % 7 < 3

/**
 * Full-window, input-blocking overlay shown while anything is being deleted.
 * The illustration is pure line work: a sector map being swept, with a live progress arc.
 */
export function CleaningOverlay({ progress, label, approx }: { progress?: CleanProgress | null; label?: string; approx?: number }) {
  // Block the app underneath (keyboard and mouse) while this is up.
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    const block = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', block)
    return () => {
      root?.removeAttribute('inert')
      window.removeEventListener('beforeunload', block)
    }
  }, [])

  const ratio = progress && progress.total ? Math.min(1, progress.done / progress.total) : null
  const r = 132
  const circ = 2 * Math.PI * r
  const ticks = useMemo(() => Array.from({ length: 90 }, (_, i) => i), [])
  const span = GRID * CELL + (GRID - 1) * GAP
  const x0 = C - span / 2
  const text = label ?? progress?.label ?? 'Preparing…'

  return createPortal(
    <div className="overlay-in fixed inset-0 z-[100] grid place-items-center bg-[color-mix(in_oklab,var(--bg)_80%,transparent)] backdrop-blur-xl" role="alertdialog" aria-busy="true" aria-label="Cleaning in progress">
      <div className="flex flex-col items-center text-center">
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="sweep-art" aria-hidden>
          <defs>
            <linearGradient id="scan" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
              <stop offset="0.85" stopColor="var(--accent)" stopOpacity="0.18" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0.9" />
            </linearGradient>
            <clipPath id="core">
              <circle cx={C} cy={C} r={100} />
            </clipPath>
          </defs>

          {/* Outer tick ring, slowly turning */}
          <g className="spin-slow" style={{ transformOrigin: `${C}px ${C}px` }}>
            {ticks.map((i) => {
              const a = (i / ticks.length) * Math.PI * 2
              const long = i % 15 === 0
              const r1 = long ? 146 : 150
              return (
                <line
                  key={i}
                  x1={C + Math.cos(a) * r1}
                  y1={C + Math.sin(a) * r1}
                  x2={C + Math.cos(a) * 156}
                  y2={C + Math.sin(a) * 156}
                  stroke={long ? 'var(--ink-2)' : 'var(--line-strong)'}
                  strokeWidth={long ? 1.4 : 1}
                  strokeLinecap="round"
                />
              )
            })}
          </g>

          {/* Progress arc */}
          <circle cx={C} cy={C} r={r} fill="none" stroke="var(--line)" strokeWidth={2} />
          <circle
            cx={C}
            cy={C}
            r={r}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={ratio === null ? `${circ * 0.18} ${circ}` : `${circ} ${circ}`}
            strokeDashoffset={ratio === null ? 0 : circ * (1 - Math.max(0.02, ratio))}
            className={ratio === null ? 'spin-fast' : ''}
            style={{ transformOrigin: `${C}px ${C}px`, transform: 'rotate(-90deg)', transition: 'stroke-dashoffset 700ms cubic-bezier(.2,.7,.2,1)' }}
          />

          {/* Counter-rotating dashed ring */}
          <circle cx={C} cy={C} r={114} fill="none" stroke="var(--faint)" strokeWidth={1} strokeDasharray="1.5 7" className="spin-rev" style={{ transformOrigin: `${C}px ${C}px` }} />

          {/* Data flowing out along radial channels */}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2 + Math.PI / 12
            return (
              <line
                key={i}
                x1={C + Math.cos(a) * 102}
                y1={C + Math.sin(a) * 102}
                x2={C + Math.cos(a) * 126}
                y2={C + Math.sin(a) * 126}
                stroke="var(--accent)"
                strokeWidth={1.2}
                strokeLinecap="round"
                strokeDasharray="3 9"
                className="flow"
                style={{ animationDelay: `${(i % 4) * -0.25}s` }}
              />
            )
          })}

          {/* Sector map being swept */}
          <g clipPath="url(#core)">
            {Array.from({ length: GRID * GRID }, (_, i) => {
              const row = Math.floor(i / GRID)
              const col = i % GRID
              const isJunk = junk(i)
              return (
                <rect
                  key={i}
                  x={x0 + col * (CELL + GAP)}
                  y={x0 + row * (CELL + GAP)}
                  width={CELL}
                  height={CELL}
                  rx={3}
                  fill={isJunk ? 'var(--accent)' : 'none'}
                  fillOpacity={isJunk ? 0.5 : 0}
                  stroke={isJunk ? 'var(--accent)' : 'var(--line-strong)'}
                  strokeWidth={1}
                  className={isJunk ? 'cell' : undefined}
                  style={isJunk ? { animationDelay: `${((14 + row * (CELL + GAP)) / 236) * 2.4 - 2.4}s` } : undefined}
                />
              )
            })}
            <g className="scanline">
              <rect x={C - 100} y={C - 100 - 36} width={200} height={36} fill="url(#scan)" />
              <line x1={C - 100} x2={C + 100} y1={C - 100} y2={C - 100} stroke="var(--accent)" strokeWidth={1.5} />
            </g>
          </g>
          <circle cx={C} cy={C} r={100} fill="none" stroke="var(--line-strong)" strokeWidth={1} />

          {/* Corner brackets for a technical frame */}
          {[
            [1, 1],
            [-1, 1],
            [1, -1],
            [-1, -1]
          ].map(([sx, sy], i) => {
            const x = C + sx * 152
            const y = C + sy * 152
            return <path key={i} d={`M ${x} ${y - sy * 14} L ${x} ${y} L ${x - sx * 14} ${y}`} fill="none" stroke="var(--faint)" strokeWidth={1.2} />
          })}
          <text x={C} y={18} textAnchor="middle" className="fill-[var(--faint)] font-mono text-[9px] tracking-[0.2em]">
            SWEEP
          </text>
          <text x={C} y={SIZE - 10} textAnchor="middle" className="num fill-[var(--faint)] font-mono text-[9px] tracking-[0.2em]">
            {ratio === null ? '— —' : `${String(Math.round(ratio * 100)).padStart(3, '0')} %`}
          </text>
        </svg>

        {progress && progress.freed > 0 ? (
          <BigBytes value={progress.freed} className="mt-6 text-[44px] leading-none font-semibold" />
        ) : (
          <p className="mt-6 font-display text-[22px] font-semibold tracking-[-0.01em]">Cleaning</p>
        )}
        <p key={text} className="fade-swap mt-2 h-5 max-w-[420px] truncate text-[13.5px] text-muted">
          {text}
        </p>
        {approx ? <p className="num mt-1 text-[12px] text-faint">of about {bytes(approx)}</p> : null}
        <p className="mt-6 text-[12px] text-faint">Keep Basefit open — files are being deleted permanently.</p>
      </div>
    </div>,
    document.body
  )
}
