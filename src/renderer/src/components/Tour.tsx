import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { useApp, type View } from '@/lib/store'
import { Button } from './ui'
import { LogoMark } from './Logo'
import { cx } from '@/lib/format'

interface Step {
  target?: string
  view?: View
  title: string
  body: string
}

// One idea per step, one or two short sentences. The spotlight does the pointing.
const STEPS: Step[] = [
  { title: 'Welcome to Basefit', body: 'A quick look at what each part does. It takes about 30 seconds.' },
  { target: 'overview', view: 'overview', title: 'Overview', body: 'How full each drive is, and whether it needs attention.' },
  { target: 'storage', view: 'storage', title: 'Storage', body: 'What’s taking space on a drive, and why. Each row links straight to the fix.' },
  { target: 'clean', view: 'clean', title: 'Clean up', body: 'Finds caches, logs and leftovers. You review the list first — what you confirm is deleted permanently.' },
  { target: 'apps', view: 'apps', title: 'Apps', body: 'Every app on this PC or your phone. Clear caches, or uninstall with leftovers.' },
  { target: 'lens', view: 'lens', title: 'Space Lens', body: 'See what’s big: folders, large files, and files you have twice.' },
  { target: 'projects', view: 'projects', title: 'Projects', body: 'Frees node_modules, vendor and build folders from projects you’re not working on.' },
  { target: 'devices', view: 'devices', title: 'Devices', body: 'Clean an Android phone over USB or Wi‑Fi, or a USB drive and SD card.' },
  { target: 'recovery', view: 'recovery', title: 'Recovery (beta)', body: 'Bring back deleted files, repair damaged photos and documents, and fix drives with errors or hidden files.' },
  { target: 'admin', title: 'Administrator access', body: 'Some system folders need it. Elevate restarts Basefit with those rights when you need them.' },
  { title: 'You’re all set', body: 'A scan is the easiest place to start. Nothing is removed until you confirm.' }
]

const PAD = 6

export default function Tour() {
  const { settings, updateSettings, tour, setTour, go, info } = useApp()
  const steps = STEPS.filter((s) => s.target !== 'admin' || (info && !info.isAdmin))
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const open = tour || (!!settings && !settings.onboarded)
  const step = steps[Math.min(i, steps.length - 1)]
  const last = i === steps.length - 1

  const close = useCallback(
    (then?: View) => {
      setTour(false)
      setI(0)
      if (!settings?.onboarded) updateSettings({ onboarded: true })
      if (then) go(then)
    },
    [settings?.onboarded, setTour, updateSettings, go]
  )

  // Follow the step: switch to its page and measure the highlighted element.
  useLayoutEffect(() => {
    if (!open) return
    if (step.view) go(step.view)
    // Track the target every frame: survives page swaps, window resizes and late layout shifts.
    let raf = 0
    let last = ''
    const measure = () => {
      const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null
      const r = el ? el.getBoundingClientRect() : null
      const key = r ? `${r.top}|${r.left}|${r.width}|${r.height}|${window.innerHeight}` : 'none'
      if (key !== last) {
        last = key
        setRect(r)
      }
      raf = requestAnimationFrame(measure)
    }
    measure()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i])

  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') last ? close('clean') : setI((n) => n + 1)
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, last, close])

  if (!open) return null

  const centered = !rect
  const cardW = 320
  const top = rect ? Math.min(Math.max(16, rect.top + rect.height / 2 - 80), window.innerHeight - 220) : 0
  const left = rect ? rect.right + 18 : 0

  return createPortal(
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal aria-label="Basefit tour">
      {/* Dim everything; the spotlight is a transparent box with a huge shadow around it. */}
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-lg"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 1.5px var(--accent), 0 0 0 9999px rgb(10 10 9 / 0.55)'
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-[rgb(10_10_9/0.55)] backdrop-blur-[2px]" />
      )}
      <div className="absolute inset-0" onClick={() => undefined} />

      <div
        key={i}
        className={cx('rise absolute rounded-xl border border-line bg-raised p-5 shadow-soft', centered && 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2')}
        style={centered ? { width: 380 } : { top, left, width: cardW }}
      >
        {centered && (
          <div className="mb-4">
            <LogoMark size={40} />
          </div>
        )}
        <div className="flex items-start justify-between gap-4">
          <h3 className={cx('font-display leading-snug font-medium tracking-[-0.01em]', centered ? 'text-[24px]' : 'text-[18px]')}>{step.title}</h3>
          {!last && (
            <button onClick={() => close()} aria-label="Skip tour" className="-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink">
              <X size={15} />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{step.body}</p>

        <div className="mt-5 flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            {steps.map((_, n) => (
              <span key={n} className={cx('h-1.5 rounded-full transition-[width,background-color] duration-300 ease-out', n === i ? 'w-4 bg-accent' : 'w-1.5 bg-line-strong')} />
            ))}
          </div>
          <div className="flex gap-1.5">
            {i === 0 ? (
              <Button size="sm" variant="ghost" onClick={() => close()}>
                Skip
              </Button>
            ) : (
              !last && (
                <Button size="sm" variant="ghost" onClick={() => setI(i - 1)}>
                  Back
                </Button>
              )
            )}
            {last ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => close('overview')}>
                  Look around
                </Button>
                <Button size="sm" variant="primary" onClick={() => close('clean')}>
                  Start a scan
                </Button>
              </>
            ) : (
              <Button size="sm" variant="primary" onClick={() => setI(i + 1)} autoFocus>
                {i === 0 ? 'Start tour' : 'Next'} <ArrowRight size={13} />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
