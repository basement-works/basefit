import { useCallback, useEffect, useState } from 'react'
import { Container, HardDrive } from 'lucide-react'
import type { DevDisk, DevSpace as Space } from '@shared/types'
import { api } from '@/lib/api'
import { useApp } from '@/lib/store'
import { bytes, cx } from '@/lib/format'
import { Button, Dialog, Section } from './ui'
import { Notice } from './Notice'

const WORTH = 100 * 1024 ** 2

/** Shown only on PCs that have WSL or Docker; everyone else never sees it. */
export function DevSpace({ className }: { className?: string }) {
  const [space, setSpace] = useState<Space | null>(null)
  const [ask, setAsk] = useState<DevDisk | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const load = useCallback(() => api.dev.space().then(setSpace), [])
  useEffect(() => void load(), [load])

  const finish = async (text: string) => {
    setNote(text)
    setBusy(null)
    await load()
    useApp.getState().refreshDrives()
    useApp.setState({ settings: await api.settings.get() })
  }
  const clear = async () => {
    setBusy('cache')
    const r = await api.dev.clearCache()
    await finish(r.ok ? `Docker build cache cleared, ${bytes(r.freed)} less inside Docker. Shrink its disk to get the space back in Windows.` : 'Docker didn’t answer. Open Docker and try again.')
  }
  const shrink = async (d: DevDisk) => {
    setAsk(null)
    setBusy(d.path)
    const r = await api.dev.shrink(d.path)
    await finish(
      r.state === 'declined'
        ? 'Nothing changed: Windows needs your permission for this.'
        : r.freed > 0
          ? `${d.name} gave back ${bytes(r.freed)}.`
          : r.state === 'done'
            ? `${d.name} is already as small as it gets.`
            : `${d.name} couldn’t be shrunk. Quit Docker and close WSL windows, then try again.`
    )
  }

  if (!space || (!space.disks.length && space.buildCache < WORTH)) return null
  const rows = [
    ...(space.buildCache >= WORTH ? [{ id: 'cache', icon: Container, name: 'Docker build cache', hint: 'Rebuilt the next time you build an image.', bytes: space.buildCache, cta: 'Clear', busy: 'Clearing…', act: clear }] : []),
    ...space.disks.map((d) => ({ id: d.path, icon: d.kind === 'docker' ? Container : HardDrive, name: d.name, hint: d.kind === 'docker' ? 'Images, containers and volumes, in one growing disk.' : 'Linux on this PC, in one growing disk.', bytes: d.bytes, cta: 'Shrink', busy: 'Shrinking…', act: () => setAsk(d) }))
  ]
  return (
    <Section label="Docker & WSL" className={className}>
      {note && <Notice onClose={() => setNote(null)}>{note}</Notice>}
      <div className="overflow-hidden rounded-xl border border-line bg-raised">
        {rows.map((r, i) => (
          <div key={r.id} className={cx('flex items-center gap-3.5 px-4 py-3', i > 0 && 'border-t border-line')}>
            <r.icon size={16} strokeWidth={1.7} className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{r.name}</div>
              <div className="truncate text-[12px] text-muted">{r.hint}</div>
            </div>
            <span className="num shrink-0 text-[13.5px] text-ink-2">{bytes(r.bytes)}</span>
            <Button size="sm" className="w-[92px]" disabled={!!busy} onClick={r.act}>
              {busy === r.id ? r.busy : r.cta}
            </Button>
          </div>
        ))}
      </div>
      <Dialog open={!!ask} onClose={() => setAsk(null)}>
        {ask && (
          <>
            <h3 className="font-display text-[18px] font-semibold">Shrink {ask.name}?</h3>
            <p className="mt-1.5 text-[13.5px] text-muted">Gives unused space back to Windows. Nothing inside is deleted. Docker and every open WSL window will close first, so save your work there.</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setAsk(null)}>
                Cancel
              </Button>
              <Button variant="primary" autoFocus onClick={() => shrink(ask)}>
                Close and shrink
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </Section>
  )
}
