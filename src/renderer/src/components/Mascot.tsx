/**
 * The Basefit mark, alive: the logo's three drive layers, reflecting storage health.
 * Happy — the short top layer glows ember (room to spare). Meh — it grows and turns amber.
 * Sad — it fills the whole width in red: the drive is nearly full.
 * Quiet by default (a slow shimmer on the lit layer); after a clean the layers hop in turn.
 * Kept under the old name so every caller stays the same.
 */
import { useId } from 'react'
import { cx } from '@/lib/format'
import { EMBER, LOGO } from './Logo'

export type Mood = 'happy' | 'meh' | 'sad'

export function moodFor(usedRatio: number): Mood {
  return usedRatio > 0.95 ? 'sad' : usedRatio > 0.85 ? 'meh' : 'happy'
}

const TOP: Record<Mood, { width: number; fill?: string }> = {
  happy: { width: 9.5 },
  meh: { width: 13, fill: '#f5a524' },
  sad: { width: 16, fill: '#ef4444' }
}

export function Mascot({ mood, size = 48, celebrate = false, className, title }: { mood: Mood; size?: number; celebrate?: boolean; className?: string; title?: string }) {
  const id = useId().replace(/:/g, '')
  const top = TOP[mood]
  return (
    <span className={cx('inline-block shrink-0', className)} title={title} role="img" aria-label={title ?? `Basefit, storage ${mood === 'happy' ? 'healthy' : mood === 'meh' ? 'getting full' : 'nearly full'}`}>
      <svg width={size} height={size} viewBox="0 0 32 32" className="block overflow-visible">
        <defs>
          <linearGradient id={`m-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={EMBER[0]} />
            <stop offset="0.55" stopColor={EMBER[1]} />
            <stop offset="1" stopColor={EMBER[2]} />
          </linearGradient>
          <linearGradient id={`s-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`c-${id}`}>
            <rect x={LOGO.bars[0][0]} y={LOGO.bars[0][1]} width={top.width} height="4" rx="2" />
          </clipPath>
        </defs>
        <rect width="32" height="32" rx={LOGO.radius} fill={LOGO.tile} />
        <rect x="0.5" y="0.5" width="31" height="31" rx={LOGO.radius - 0.5} fill="none" stroke="#fff" strokeOpacity="0.16" />
        {LOGO.bars.map(([x, y, w], i) => {
          const lit = i === 0
          return (
            <g key={i} className={cx(celebrate && 'mark-hop')} style={{ animationDelay: `${(2 - i) * 90}ms`, transformOrigin: `16px ${y + 2}px` }}>
              <rect
                x={x}
                y={y}
                width={lit ? top.width : w}
                height="4"
                rx="2"
                fill={lit ? (top.fill ?? `url(#m-${id})`) : '#fff'}
                className={cx(lit && 'mark-grow', mood === 'sad' && lit && 'mark-alarm')}
              />
            </g>
          )
        })}
        {/* A slow shimmer across the lit layer. */}
        <g clipPath={`url(#c-${id})`}>
          <rect className="mark-shimmer" x={2} y={LOGO.bars[0][1]} width="5" height="4" fill={`url(#s-${id})`} />
        </g>
      </svg>
    </span>
  )
}
