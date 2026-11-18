/**
 * "Bit", Basefit's tiny mascot: a round drive with a face. Its mood follows storage health —
 * happy with room to spare, flat when filling up, worried (with a sweat drop) when nearly full.
 * Purely decorative, small, and quiet: a gentle bob and an occasional blink.
 */
import { useEffect, useRef, useState } from 'react'
import { cx } from '@/lib/format'

export type Mood = 'happy' | 'meh' | 'sad'

export function moodFor(usedRatio: number): Mood {
  return usedRatio > 0.95 ? 'sad' : usedRatio > 0.85 ? 'meh' : 'happy'
}

const INK = '#3a2219'

/** Pupils drift toward the pointer, a little more the farther it is, capped so they stay in the face. */
function useLook(ref: React.RefObject<HTMLSpanElement | null>) {
  const [look, setLook] = useState({ x: 0, y: 0 })
  useEffect(() => {
    let raf = 0
    let last: { x: number; y: number } | null = null
    const apply = () => {
      raf = 0
      const r = ref.current?.getBoundingClientRect()
      if (!r || !last) return
      const dx = last.x - (r.left + r.width / 2)
      const dy = last.y - (r.top + r.height * 0.47)
      const d = Math.hypot(dx, dy) || 1
      const k = Math.min(1, d / 140)
      setLook({ x: (dx / d) * k * 2.3, y: (dy / d) * k * 1.9 })
    }
    const move = (e: MouseEvent) => {
      last = { x: e.clientX, y: e.clientY }
      if (!raf) raf = requestAnimationFrame(apply)
    }
    const away = () => setLook({ x: 0, y: 0 })
    window.addEventListener('mousemove', move)
    document.documentElement.addEventListener('mouseleave', away)
    window.addEventListener('blur', away)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('mousemove', move)
      document.documentElement.removeEventListener('mouseleave', away)
      window.removeEventListener('blur', away)
    }
  }, [ref])
  return look
}

export function Mascot({ mood, size = 48, celebrate = false, className, title }: { mood: Mood; size?: number; celebrate?: boolean; className?: string; title?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const look = useLook(ref)
  return (
    <span ref={ref} className={cx('inline-block shrink-0', className)} title={title} role="img" aria-label={title ?? `Basefit mascot, ${mood}`}>
      <svg width={size} height={size} viewBox="0 0 64 64" overflow="visible" className="block">
        <defs>
          <linearGradient id="bit-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e48a6a" />
            <stop offset="1" stopColor="#c8603e" />
          </linearGradient>
        </defs>
        {/* Ground shadow breathes with the bob */}
        <ellipse cx="32" cy="60" rx="15" ry="2.6" fill="currentColor" opacity="0.14" className={cx('bit-shadow', mood === 'sad' && 'bit-slow')} />
        <g className={cx(celebrate ? 'bit-hop' : 'bit-bob', mood === 'sad' && 'bit-slow')} style={{ transformOrigin: '32px 56px' }}>
          <g transform={mood === 'sad' ? 'rotate(-4 32 34)' : undefined}>
            <circle cx="32" cy="32" r="24" fill="url(#bit-body)" />
            {/* The platter ring from the logo, faint */}
            <circle cx="32" cy="32" r="18.5" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="1.6" />
            <ellipse cx="25" cy="17.5" rx="7" ry="3.2" fill="#fff" opacity="0.18" transform="rotate(-20 25 17.5)" />

            {/* Cheeks */}
            <circle cx="19.5" cy="37" r="3.4" fill="#ffb4a0" opacity={mood === 'sad' ? 0.25 : 0.5} />
            <circle cx="44.5" cy="37" r="3.4" fill="#ffb4a0" opacity={mood === 'sad' ? 0.25 : 0.5} />

            {/* Eyes: closed and happy while celebrating, otherwise open and following the cursor */}
            {celebrate ? (
              <g fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round">
                <path d="M21.5 31 q3 -3.6 6 0" />
                <path d="M36.5 31 q3 -3.6 6 0" />
              </g>
            ) : (
              <g className="bit-blink" style={{ transformOrigin: '32px 30px' }}>
                <g style={{ transform: `translate(${look.x}px, ${look.y}px)`, transition: 'transform 140ms cubic-bezier(.2,.7,.2,1)' }} fill={INK}>
                  <ellipse cx="24.5" cy="30" rx="2.4" ry={mood === 'happy' ? 3.1 : 2.9} />
                  <ellipse cx="39.5" cy="30" rx="2.4" ry={mood === 'happy' ? 3.1 : 2.9} />
                  <circle cx="25.3" cy="28.9" r="0.85" fill="#fff" />
                  <circle cx="40.3" cy="28.9" r="0.85" fill="#fff" />
                </g>
              </g>
            )}

            {/* Brows, only when worried */}
            {mood === 'sad' && (
              <g fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round">
                <path d="M20.5 24.5 L27 22.2" />
                <path d="M43.5 24.5 L37 22.2" />
              </g>
            )}

            {/* Mouth */}
            <g fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round">
              {mood === 'happy' && <path d="M26.5 38 q5.5 5.2 11 0" />}
              {mood === 'meh' && <path d="M28 40 h8" />}
              {mood === 'sad' && <path d="M27 42.5 q5 -4.4 10 0" />}
            </g>
          </g>

          {/* Sweat drop when the disk is nearly full */}
          {mood === 'sad' && <path className="bit-drop" d="M50 14 q3 4.6 0 7.2 q-3 -2.6 0 -7.2z" fill="#9fd0f0" />}
        </g>
      </svg>
    </span>
  )
}
