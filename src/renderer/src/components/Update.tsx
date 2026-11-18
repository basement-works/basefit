import { useState } from 'react'
import { Check, RefreshCw } from 'lucide-react'
import type { UpdateState } from '@shared/types'
import { useApp } from '@/lib/store'
import { api } from '@/lib/api'
import { cx } from '@/lib/format'
import { Button, Dialog } from './ui'

/* One line of text, one action, one thin bar. Everything else is quiet. */

const mb = (n: number) => Math.round(n / 1024 / 1024)

function timeLeft(p?: UpdateState['progress']): string {
  if (!p?.bytesPerSecond || !p.total) return ''
  const s = Math.max(1, Math.round((p.total - p.transferred) / p.bytesPerSecond))
  return s < 60 ? `${s}s left` : `${Math.ceil(s / 60)} min left`
}

function Progress({ u }: { u: UpdateState }) {
  const p = u.progress
  const pct = Math.max(0, Math.min(100, p?.percent ?? 0))
  return (
    <div>
      <div className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-ink">Updating to {u.version}</span>
        <span className="num font-medium text-ink">{pct.toFixed(0)}%</span>
      </div>
      <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--ink)_10%,transparent)]">
        <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
      <div className="num mt-1.5 flex justify-between text-[11px] text-faint">
        <span>{p?.total ? `${mb(p.transferred)} / ${mb(p.total)} MB` : 'Starting…'}</span>
        <span>{timeLeft(p)}</span>
      </div>
    </div>
  )
}

function Notes({ u, open, onClose }: { u: UpdateState; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose}>
      <h3 className="font-display text-[22px] font-medium">Basefit {u.version}</h3>
      {u.releaseDate && <p className="text-[12.5px] text-muted">{new Date(u.releaseDate).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
      <div className="mt-4 text-[13.5px] leading-relaxed whitespace-pre-line text-ink-2">{u.notes || 'Improvements and fixes.'}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Later
        </Button>
        <Button
          variant="primary"
          autoFocus
          onClick={() => {
            onClose()
            api.update.download()
          }}
        >
          Update now
        </Button>
      </div>
    </Dialog>
  )
}

/** Inline text action: quieter than a button, still obvious. */
function Act({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="shrink-0 rounded-md px-2 py-1 text-[12.5px] font-medium text-accent hover:bg-accent-soft">
      {children}
    </button>
  )
}

/* ---------- Sidebar ---------- */

export function UpdateCard() {
  const u = useApp((s) => s.update)
  const [notes, setNotes] = useState(false)
  if (!u || (!['available', 'downloading', 'downloaded'].includes(u.status) && !(u.status === 'error' && u.version))) return null

  return (
    <div className="rise mx-3 mb-2 rounded-lg border border-line px-3 py-2.5">
      {u.status === 'downloading' ? (
        <Progress u={u} />
      ) : (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className={cx('truncate text-[12.5px]', u.status === 'error' ? 'text-red' : 'text-ink')}>
              {u.status === 'available' && `Basefit ${u.version} is out`}
              {u.status === 'downloaded' && `${u.version} is ready`}
              {u.status === 'error' && 'Update didn’t finish'}
            </div>
            {u.status === 'available' && (
              <button onClick={() => setNotes(true)} className="text-[11.5px] text-muted hover:text-ink">
                What’s new
              </button>
            )}
            {u.status === 'downloaded' && <div className="text-[11.5px] text-muted">Takes a few seconds</div>}
            {u.status === 'error' && <div className="truncate text-[11.5px] text-muted" title={u.error}>{u.error}</div>}
          </div>
          {u.status === 'available' && <Act onClick={() => api.update.download()}>Update</Act>}
          {u.status === 'downloaded' && <Act onClick={() => api.update.install()}>Restart</Act>}
          {u.status === 'error' && <Act onClick={() => api.update.download()}>Retry</Act>}
        </div>
      )}
      <Notes u={u} open={notes} onClose={() => setNotes(false)} />
    </div>
  )
}

/* ---------- Settings ---------- */

export function UpdateControls() {
  const u = useApp((s) => s.update)
  const [notes, setNotes] = useState(false)
  if (!u) return null

  if (u.status === 'downloading')
    return (
      <div className="w-[260px]">
        <Progress u={u} />
      </div>
    )

  const line: Record<UpdateState['status'], string> = {
    unsupported: 'Updates work in the installed app',
    idle: 'Checks automatically',
    checking: 'Checking…',
    available: `Basefit ${u.version} is available`,
    'not-available': 'Up to date',
    downloading: '',
    downloaded: `${u.version} is ready to install`,
    error: u.error ?? 'Couldn’t check'
  }

  return (
    <div className="flex items-center gap-3">
      <span className={cx('flex items-center gap-1.5 text-[12.5px]', u.status === 'error' ? 'text-red' : 'text-muted')}>
        {u.status === 'not-available' && <Check size={13} className="text-ok" />}
        {line[u.status]}
        {u.status === 'available' && (
          <button onClick={() => setNotes(true)} className="text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink">
            What’s new
          </button>
        )}
      </span>
      {u.status === 'available' && (
        <Button size="sm" variant="primary" onClick={() => api.update.download()}>
          Update now
        </Button>
      )}
      {u.status === 'downloaded' && (
        <Button size="sm" variant="primary" onClick={() => api.update.install()}>
          Restart to update
        </Button>
      )}
      {['idle', 'not-available', 'error', 'checking'].includes(u.status) && (
        <Button size="sm" variant="ghost" disabled={u.status === 'checking'} onClick={() => api.update.check()} aria-label="Check for updates">
          <RefreshCw size={13} className={cx(u.status === 'checking' && 'animate-spin')} /> Check
        </Button>
      )}
      <Notes u={u} open={notes} onClose={() => setNotes(false)} />
    </div>
  )
}
