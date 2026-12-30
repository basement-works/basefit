import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { RemoveReason } from '@shared/types'

/** Why something is still there, in plain words. */
export const REASON: Record<RemoveReason, string> = {
  protected: 'Windows or your account needs it, so Basefit leaves it alone.',
  excluded: 'It’s on your “Never touch” list in Settings.',
  'no-bin': 'This drive can’t keep it in the Recycle Bin.',
  gone: 'It’s already gone.',
  failed: 'Windows wouldn’t let go of it. Close the app using it and try again.',
  changed: 'It changed since the scan. Scan again to be sure.',
  'last-copy': 'It’s the last copy, so it was kept.'
}

export function Notice({ children, action, onClose }: { children: ReactNode; action?: [string, () => void]; onClose: () => void }) {
  return (
    <div role="status" className="rise mb-5 flex items-center gap-3 rounded-xl border border-line bg-raised py-2.5 pr-2 pl-4 text-[13px] text-ink-2">
      <span className="min-w-0 flex-1">{children}</span>
      {action && (
        <button onClick={action[1]} className="shrink-0 rounded-md px-2 py-1 font-medium text-accent hover:bg-accent-soft">
          {action[0]}
        </button>
      )}
      <button aria-label="Dismiss" onClick={onClose} className="grid size-7 shrink-0 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink">
        <X size={14} />
      </button>
    </div>
  )
}
