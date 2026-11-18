import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Smartphone, Usb, Bluetooth, Wifi, Camera, Headphones, Keyboard, Plus, BatteryMedium, ExternalLink, Apple, Link2Off, Radio } from 'lucide-react'
import type { AndroidDevice, BluetoothDevice, CleanProgress, CleanResult, DeviceSnapshot, Drive, PortableDevice, ScanCategory } from '@shared/types'
import { api } from '@/lib/api'
import { useApp } from '@/lib/store'
import { Button, Dot, Empty, Indeterminate, Meter, Page, matches } from '@/components/ui'
import { CleanBar, Cleaning, Done, ResultsList, defaultSelection, type Selection } from '@/components/Results'
import { bytes, cx } from '@/lib/format'
import { DeepToggle } from './Clean'
import PhoneDetails from '@/components/PhoneDetails'

type Sel =
  | { kind: 'android'; id: string }
  | { kind: 'drive'; id: string }
  | { kind: 'mtp'; id: string }
  | { kind: 'bt'; id: string }
  | { kind: 'wireless' }

const PLATFORM_TOOLS = 'https://developer.android.com/tools/releases/platform-tools'

export default function Devices() {
  const [snap, setSnap] = useState<DeviceSnapshot | null>(null)
  const [sel, setSel] = useState<Sel | null>(null)
  const [q, setQ] = useState('')
  const busy = useRef(false)
  const setDeviceCount = useApp((s) => s.setDeviceCount)

  useEffect(() => {
    let alive = true
    let last = 0
    const tick = async () => {
      if (busy.current) return
      // The page stays mounted when hidden: poll gently then, just enough for the sidebar badge.
      if (useApp.getState().view !== 'devices' && Date.now() - last < 20_000) return
      last = Date.now()
      const s = await api.devices.snapshot().catch(() => null)
      if (!alive || !s) return
      setSnap(s)
      setDeviceCount(s.android.filter((a) => a.state === 'device').length + s.removable.length)
    }
    tick()
    const t = setInterval(tick, 4000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [setDeviceCount])

  // Pick something sensible to show first, and drop selections that unplugged.
  useEffect(() => {
    if (!snap) return
    const stillThere =
      sel &&
      (sel.kind === 'wireless' ||
        (sel.kind === 'android' && snap.android.some((a) => a.serial === sel.id)) ||
        (sel.kind === 'drive' && snap.removable.some((d) => d.letter === sel.id)) ||
        (sel.kind === 'mtp' && snap.portable.some((d) => d.id === sel.id)) ||
        (sel.kind === 'bt' && snap.bluetooth.some((d) => d.id === sel.id)))
    if (stillThere) return
    if (snap.android[0]) setSel({ kind: 'android', id: snap.android[0].serial })
    else if (snap.removable[0]) setSel({ kind: 'drive', id: snap.removable[0].letter })
    else if (snap.portable[0]) setSel({ kind: 'mtp', id: snap.portable[0].id })
    else setSel(null)
  }, [snap, sel])

  const isSel = (k: Sel['kind'], id?: string) => sel?.kind === k && (!id || ('id' in sel && sel.id === id))
  const nothing = snap && !snap.android.length && !snap.removable.length && !snap.portable.length

  return (
    <Page search={{ value: q, onChange: setQ, placeholder: 'Search devices' }} title="Devices" subtitle="Phones, USB drives and memory cards.">
      <div className="grid max-w-[1040px] grid-cols-[260px_1fr] gap-6">
        <div className="space-y-6">
          <ListGroup label="Connected">
            {!snap && <Row icon={<Dot />} title="Looking for devices…" />}
            {snap?.android.filter((a) => matches(q, a.model, a.manufacturer, a.serial)).map((a) => (
              <Row
                key={a.serial}
                active={isSel('android', a.serial)}
                onClick={() => setSel({ kind: 'android', id: a.serial })}
                icon={a.wireless ? <Wifi size={16} /> : <Smartphone size={16} />}
                title={`${a.manufacturer} ${a.model}`.trim()}
                meta={a.state === 'device' ? `${a.wireless ? 'Wi-Fi' : 'USB'} · Android ${a.android}` : a.state === 'unauthorized' ? 'Waiting for permission' : 'Offline'}
                tone={a.state === 'device' ? undefined : 'amber'}
              />
            ))}
            {snap?.removable.filter((d) => matches(q, d.label, d.letter)).map((d) => (
              <Row key={d.letter} active={isSel('drive', d.letter)} onClick={() => setSel({ kind: 'drive', id: d.letter })} icon={<Usb size={16} />} title={d.label} meta={`${d.letter} · ${bytes(d.free)} free`} />
            ))}
            {snap?.portable.filter((p) => matches(q, p.name, p.manufacturer)).map((p) => (
              <Row
                key={p.id}
                active={isSel('mtp', p.id)}
                onClick={() => setSel({ kind: 'mtp', id: p.id })}
                icon={p.kind === 'iphone' ? <Apple size={16} /> : p.kind === 'camera' ? <Camera size={16} /> : <Smartphone size={16} />}
                title={p.name}
                meta={p.kind === 'iphone' ? 'Media access only' : 'File transfer mode'}
                tone="muted"
              />
            ))}
            {nothing && <p className="px-3 py-2 text-[12.5px] text-faint">Nothing plugged in.</p>}
          </ListGroup>

          {snap && snap.bluetooth.length > 0 && (
            <ListGroup label="Bluetooth">
              {snap.bluetooth.filter((b) => matches(q, b.name)).map((b) => (
                <Row
                  key={b.id}
                  active={isSel('bt', b.id)}
                  onClick={() => setSel({ kind: 'bt', id: b.id })}
                  icon={b.kind === 'audio' ? <Headphones size={16} /> : b.kind === 'input' ? <Keyboard size={16} /> : b.kind === 'phone' ? <Smartphone size={16} /> : <Bluetooth size={16} />}
                  title={b.name}
                  meta={b.connected === true ? 'Connected' : b.connected === false ? 'Paired' : 'Paired'}
                  tone={b.connected ? undefined : 'muted'}
                />
              ))}
            </ListGroup>
          )}

          <button
            onClick={() => setSel({ kind: 'wireless' })}
            className={cx('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-accent hover:bg-hover', isSel('wireless') && 'bg-active')}
          >
            <Plus size={15} /> Connect a phone over Wi-Fi
          </button>
        </div>

        <div className="min-w-0">
          {snap && !snap.adbAvailable && (sel?.kind === 'android' || sel?.kind === 'mtp' || sel?.kind === 'wireless' || !sel) && <NoAdb />}
          {sel?.kind === 'android' && snap && <AndroidPane key={sel.id} device={snap.android.find((a) => a.serial === sel.id)!} busy={busy} />}
          {sel?.kind === 'drive' && snap && <DrivePane key={sel.id} drive={snap.removable.find((d) => d.letter === sel.id)!} busy={busy} />}
          {sel?.kind === 'mtp' && snap && <MtpPane device={snap.portable.find((d) => d.id === sel.id)!} />}
          {sel?.kind === 'bt' && snap && <BluetoothPane device={snap.bluetooth.find((d) => d.id === sel.id)!} onWireless={() => setSel({ kind: 'wireless' })} />}
          {sel?.kind === 'wireless' && <WirelessPane adb={!!snap?.adbAvailable} onConnected={(serial) => setSel({ kind: 'android', id: serial })} />}
          {!sel && snap && (
            <Empty icon={<Usb size={18} />} title="Plug in a phone, USB drive or memory card">
              Android phones need USB debugging turned on. You can also connect one wirelessly.
            </Empty>
          )}
        </div>
      </div>
    </Page>
  )
}

/* ---------- Sidebar list ---------- */

function ListGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-1.5 px-3 text-[12.5px] font-semibold text-muted">{label}</h2>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

function Row({ icon, title, meta, active, onClick, tone }: { icon: ReactNode; title: string; meta?: string; active?: boolean; onClick?: () => void; tone?: 'amber' | 'muted' }) {
  return (
    <button
      onClick={onClick}
      className={cx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors', active ? 'bg-active' : 'hover:bg-hover')}
    >
      <span className={cx('grid size-4 shrink-0 place-items-center', active ? 'text-accent' : 'text-muted')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium">{title}</span>
        {meta && <span className={cx('block truncate text-[12px]', tone === 'amber' ? 'text-amber' : 'text-muted')}>{meta}</span>}
      </span>
    </button>
  )
}

/* ---------- Shared clean flow for a device ---------- */

function useDeviceFlow(busy: React.MutableRefObject<boolean>, scanFn: () => Promise<ScanCategory[]>, cleanFn: (s: Selection) => Promise<CleanResult>) {
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'results' | 'cleaning' | 'done'>('idle')
  const [cats, setCats] = useState<ScanCategory[]>([])
  const [selection, setSelection] = useState<Selection>({})
  const [progress, setProgress] = useState<CleanProgress | null>(null)
  const [result, setResult] = useState<CleanResult | null>(null)
  const scan = async () => {
    busy.current = true
    setPhase('scanning')
    try {
      const c = await scanFn()
      setCats(c)
      setSelection(defaultSelection(c))
      setPhase('results')
    } finally {
      busy.current = false
    }
  }
  const clean = async () => {
    busy.current = true
    setPhase('cleaning')
    const off = api.onCleanProgress(setProgress)
    try {
      setResult(await cleanFn(selection))
      setPhase('done')
    } finally {
      off()
      busy.current = false
    }
  }
  return { phase, setPhase, cats, setCats, selection, setSelection, progress, result, scan, clean }
}

function FlowBody({ flow, empty, groupLabels, note }: { flow: ReturnType<typeof useDeviceFlow>; empty: string; groupLabels?: Record<string, string>; note?: string }) {
  if (flow.phase === 'scanning')
    return (
      <div className="py-10">
        <p className="text-[13.5px] text-muted">Looking for junk on the device…</p>
        <Indeterminate className="mt-4" />
      </div>
    )
  if (flow.phase === 'cleaning') return <Cleaning progress={flow.progress} />
  if (flow.phase === 'done' && flow.result) return <Done result={flow.result} onDone={() => flow.setPhase('idle')} note={note} />
  if (flow.phase === 'results')
    return flow.cats.length ? (
      <div className="pt-2">
        <CleanBar categories={flow.cats} selection={flow.selection} onChange={flow.setSelection} onClean={flow.clean} />
        <ResultsList categories={flow.cats} selection={flow.selection} onChange={flow.setSelection} groupLabels={groupLabels} />
      </div>
    ) : (
      <div className="py-12 text-center">
        <p className="font-display text-[20px] font-semibold">All clean.</p>
        <p className="mt-1 text-[13.5px] text-muted">{empty}</p>
        <Button className="mt-5" variant="ghost" onClick={flow.scan}>
          Scan again
        </Button>
      </div>
    )
  return null
}

function DeviceHeader({ icon, title, meta, used, total, children }: { icon: ReactNode; title: string; meta: ReactNode; used?: number; total?: number; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-raised p-5">
      <div className="flex items-center gap-4">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-sunken text-ink-2">{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-[17px] font-semibold">{title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted">{meta}</div>
        </div>
        {children}
      </div>
      {total ? (
        <div className="mt-4">
          <Meter value={(used ?? 0) / total} tone={(used ?? 0) / total > 0.9 ? 'amber' : 'accent'} />
          <p className="num mt-1.5 text-[12px] text-muted">
            {bytes(total - (used ?? 0))} free of {bytes(total)}
          </p>
        </div>
      ) : null}
    </div>
  )
}

/* ---------- Android over ADB ---------- */

function AndroidPane({ device, busy }: { device: AndroidDevice; busy: React.MutableRefObject<boolean> }) {
  const deep = !!useApp((s) => s.settings?.deepClean)
  const [phoneName, setPhoneName] = useState<string | null>(null)
  const flow = useDeviceFlow(
    busy,
    () => api.devices.scanAndroid(device.serial),
    (s) => api.devices.cleanAndroid(device.serial, s)
  )
  // App rows arrive with names/icons only for apps already read; fill the rest in quietly.
  useEffect(() => {
    if (flow.phase !== 'results') return
    let alive = true
    const todo = flow.cats.filter((c) => c.id === 'app-cache' || c.id === 'ext-cache').flatMap((c) => c.items.filter((i) => !i.icon && i.detail && /^[\w.]+$/.test(i.detail)).map((i) => ({ cat: c.id, id: i.id, pkg: i.detail! })))
    let k = 0
    const worker = async () => {
      while (alive && k < todo.length) {
        const t = todo[k++]
        const meta = await api.apps.androidMeta(device.serial, t.pkg, '').catch(() => null)
        if (!alive || !meta || (!meta.icon && !meta.label)) continue
        flow.setCats((prev) => prev.map((c) => (c.id !== t.cat ? c : { ...c, items: c.items.map((i) => (i.id === t.id ? { ...i, icon: meta.icon ?? i.icon, label: meta.label ?? i.label } : i)) })))
      }
    }
    Promise.all([worker(), worker(), worker()])
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow.phase])
  if (!device) return null

  if (device.state === 'unauthorized')
    return (
      <Notice icon={<Smartphone size={18} />} title="Check your phone">
        Unlock it and tap <b>Allow</b> on the “Allow USB debugging?” prompt. Tick “Always allow from this computer” so you only do this once.
      </Notice>
    )
  if (device.state !== 'device')
    return (
      <Notice icon={<Smartphone size={18} />} title="The phone is offline">
        Unplug and reconnect the cable, or toggle USB debugging off and on again.
      </Notice>
    )

  return (
    <div className="space-y-5">
      <DeviceHeader
        icon={device.wireless ? <Wifi size={19} /> : <Smartphone size={19} />}
        title={phoneName ?? `${device.manufacturer} ${device.model}`.trim()}
        meta={
          <>
            <span>Android {device.android}</span>
            <span>{device.wireless ? 'Wireless debugging' : 'USB'}</span>
            {device.battery !== undefined && (
              <span className="inline-flex items-center gap-1">
                <BatteryMedium size={13} /> {device.battery}%
              </span>
            )}
          </>
        }
        used={device.storage?.used}
        total={device.storage?.total}
      >
        {device.wireless && (
          <Button size="sm" variant="ghost" onClick={() => api.devices.disconnect(device.serial)}>
            <Link2Off size={14} /> Disconnect
          </Button>
        )}
        {(flow.phase === 'idle' || flow.phase === 'results') && (
          <Button variant={flow.phase === 'idle' ? 'primary' : 'ghost'} onClick={flow.scan}>
            {flow.phase === 'idle' ? 'Scan phone' : 'Scan again'}
          </Button>
        )}
      </DeviceHeader>
      <PhoneDetails serial={device.serial} wireless={device.wireless} onInfo={(i) => setPhoneName(i.name)} />
      {flow.phase === 'idle' && <DeepToggle compact />}
      {flow.phase === 'idle' && (
        <ul className="divide-y divide-line border-y border-line text-[13.5px]">
          {[
            ['App caches', 'Every installed app, cleared the same way Android does when storage runs low'],
            ['Thumbnails & fragments', 'Gallery previews and LOST.DIR pieces'],
            ['Messaging leftovers', 'Viewed WhatsApp statuses'],
            ['Worth a look', 'Old APK installers and photos sitting in the gallery trash'],
            ...(deep ? [['Deep: per-app caches', 'Each app’s cache folder on shared storage, removed file by file']] : [])
          ].map(([k, v]) => (
            <li key={k} className="grid grid-cols-[180px_1fr] gap-4 py-3">
              <span className="font-medium">{k}</span>
              <span className="text-muted">{v}</span>
            </li>
          ))}
        </ul>
      )}
      <FlowBody flow={flow} empty="No junk worth removing on this phone." groupLabels={{ system: 'Apps', apps: 'Files', review: 'Worth a look' }} note="Freed space is measured on the phone itself." />
    </div>
  )
}

/* ---------- USB drive / SD card ---------- */

function DrivePane({ drive, busy }: { drive: Drive; busy: React.MutableRefObject<boolean> }) {
  const flow = useDeviceFlow(
    busy,
    () => api.devices.scanDrive(drive.letter),
    (s) => api.devices.cleanDrive(drive.letter, s)
  )
  if (!drive) return null
  return (
    <div className="space-y-5">
      <DeviceHeader icon={<Usb size={19} />} title={drive.label} meta={<><span>{drive.letter}</span><span>{drive.fileSystem}</span><span>{drive.kind === 'usb' ? 'USB disk' : 'Removable'}</span></>} used={drive.total - drive.free} total={drive.total}>
        {(flow.phase === 'idle' || flow.phase === 'results') && (
          <Button variant={flow.phase === 'idle' ? 'primary' : 'ghost'} onClick={flow.scan}>
            {flow.phase === 'idle' ? 'Scan drive' : 'Scan again'}
          </Button>
        )}
      </DeviceHeader>
      {flow.phase === 'idle' && (
        <p className="text-[13.5px] text-muted">
          Finds macOS metadata (.DS_Store, ._ files), thumbnail databases, Office lock files, recovered fragments and the drive’s own Recycle Bin. Your files stay put.
        </p>
      )}
      <FlowBody flow={flow} empty="Nothing to clean on this drive." groupLabels={{ system: 'On this drive' }} />
    </div>
  )
}

/* ---------- Honest explanations ---------- */

function Notice({ icon, title, children, actions }: { icon: ReactNode; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-raised p-6">
      <div className="mb-4 grid size-10 place-items-center rounded-xl bg-sunken text-ink-2">{icon}</div>
      <h3 className="font-display text-[17px] font-semibold">{title}</h3>
      <div className="mt-1.5 space-y-3 text-[13.5px] leading-relaxed text-muted [&_b]:font-medium [&_b]:text-ink">{children}</div>
      {actions && <div className="mt-5 flex gap-2">{actions}</div>}
    </div>
  )
}

const USB_DEBUG_STEPS = (
  <ol className="list-decimal space-y-1 pl-5">
    <li>On the phone, open <b>Settings → About phone</b> and tap <b>Build number</b> seven times.</li>
    <li>Go to <b>Settings → System → Developer options</b> and turn on <b>USB debugging</b>.</li>
    <li>Reconnect the cable and tap <b>Allow</b> when the phone asks.</li>
  </ol>
)

function MtpPane({ device }: { device: PortableDevice }) {
  const go = useApp((s) => s.go)
  if (!device) return null
  if (device.kind === 'iphone')
    return (
      <Notice
        icon={<Apple size={18} />}
        title={`${device.name} is connected`}
        actions={
          <Button onClick={() => go('clean')} variant="secondary">
            Find iPhone backups on this PC
          </Button>
        }
      >
        <p>iOS seals each app’s storage, so no computer app can clear an iPhone’s caches — anything that claims otherwise is guessing.</p>
        <p>
          On the phone, <b>Settings → General → iPhone Storage</b> shows what’s large and can offload apps you rarely use. On this PC, Basefit can remove old iPhone backups, which are often tens of gigabytes.
        </p>
      </Notice>
    )
  return (
    <Notice icon={<Smartphone size={18} />} title={`${device.name} is in file transfer mode`}>
      <p>Windows can see the phone’s photos and files this way, but not app caches. Turn on USB debugging for a full clean:</p>
      {USB_DEBUG_STEPS}
    </Notice>
  )
}

function BluetoothPane({ device, onWireless }: { device: BluetoothDevice; onWireless: () => void }) {
  if (!device) return null
  return (
    <Notice
      icon={<Bluetooth size={18} />}
      title={device.name}
      actions={
        device.kind === 'phone' || device.kind === 'other' ? (
          <Button variant="primary" onClick={onWireless}>
            <Wifi size={15} /> Connect over Wi-Fi instead
          </Button>
        ) : undefined
      }
    >
      <p>
        {device.connected ? 'Connected' : 'Paired'} over Bluetooth.{' '}
        {device.kind === 'audio' || device.kind === 'input' ? 'Accessories like this have no storage to clean.' : 'Bluetooth only carries audio, input and single file transfers — it can’t reach a phone’s storage.'}
      </p>
      {(device.kind === 'phone' || device.kind === 'other') && <p>To clean a phone without a cable, use Wireless debugging over the same Wi-Fi network. It takes about a minute to set up.</p>}
    </Notice>
  )
}

function NoAdb() {
  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber/30 bg-amber-soft px-4 py-3 text-[13px] text-amber">
      <Radio size={16} className="mt-0.5 shrink-0" />
      <div className="flex-1">
        <p className="font-medium">Android cleaning needs Android platform-tools</p>
        <p className="opacity-90">It’s Google’s free, small download that includes adb. Unzip it anywhere and point Basefit to adb.exe in Settings.</p>
      </div>
      <Button size="sm" variant="ghost" className="text-amber" onClick={() => api.sys.open(PLATFORM_TOOLS)}>
        Download <ExternalLink size={13} />
      </Button>
    </div>
  )
}

/* ---------- Wireless debugging ---------- */

function WirelessPane({ adb, onConnected }: { adb: boolean; onConnected: (serial: string) => void }) {
  const [pairAddr, setPairAddr] = useState('')
  const [code, setCode] = useState('')
  const [connAddr, setConnAddr] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [working, setWorking] = useState(false)

  const ip = pairAddr.split(':')[0]
  useEffect(() => {
    if (ip && !connAddr) setConnAddr(ip + ':')
  }, [ip, connAddr])

  const doPair = async () => {
    setWorking(true)
    const r = await api.devices.pair(pairAddr.trim(), code.trim()).catch((e) => ({ ok: false, message: String(e) }))
    setMsg({ ok: r.ok, text: r.ok ? 'Paired. Now connect using the address on the Wireless debugging screen.' : r.message || 'Pairing failed.' })
    setWorking(false)
  }
  const doConnect = async () => {
    setWorking(true)
    const r = await api.devices.connect(connAddr.trim()).catch((e) => ({ ok: false, message: String(e) }))
    setMsg({ ok: r.ok, text: r.message })
    setWorking(false)
    if (r.ok) onConnected(connAddr.trim())
  }

  return (
    <div className="rounded-2xl border border-line bg-raised p-6">
      <div className="mb-4 grid size-10 place-items-center rounded-xl bg-sunken text-ink-2">
        <Wifi size={18} />
      </div>
      <h3 className="font-display text-[17px] font-semibold">Connect over Wi-Fi</h3>
      <p className="mt-1 text-[13.5px] text-muted">Android 11 or newer. The phone and this PC need to be on the same network.</p>

      <ol className="mt-5 space-y-5 text-[13.5px]">
        <Step n={1} title="Turn on Wireless debugging">
          On the phone, open <b>Developer options → Wireless debugging</b>, turn it on, then tap <b>Pair device with pairing code</b>.
        </Step>
        <Step n={2} title="Pair once">
          <div className="mt-2 flex gap-2">
            <Field value={pairAddr} onChange={setPairAddr} placeholder="192.168.1.20:37129" className="flex-1" label="IP address & port" />
            <Field value={code} onChange={setCode} placeholder="123456" className="w-28" label="Pairing code" />
            <Button disabled={!adb || working || !pairAddr || code.length < 6} onClick={doPair}>
              Pair
            </Button>
          </div>
        </Step>
        <Step n={3} title="Connect">
          Use the address shown at the top of the Wireless debugging screen — its port is different from the pairing one.
          <div className="mt-2 flex gap-2">
            <Field value={connAddr} onChange={setConnAddr} placeholder="192.168.1.20:41867" className="flex-1" label="IP address & port" />
            <Button variant="primary" disabled={!adb || working || !/:\d+$/.test(connAddr)} onClick={doConnect}>
              Connect
            </Button>
          </div>
        </Step>
      </ol>
      {msg && (
        <p className={cx('mt-5 rounded-lg px-3 py-2 text-[13px]', msg.ok ? 'bg-accent-soft text-accent' : 'bg-red-soft text-red')}>{msg.text}</p>
      )}
      {!adb && <p className="mt-5 text-[12.5px] text-amber">Install Android platform-tools first — see above.</p>}
    </div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[28px_1fr] gap-3">
      <span className="num grid size-6 place-items-center rounded-full border border-line-strong text-[12px] font-semibold text-muted">{n}</span>
      <div>
        <p className="font-medium">{title}</p>
        <div className="mt-0.5 text-muted [&_b]:font-medium [&_b]:text-ink">{children}</div>
      </div>
    </li>
  )
}

function Field({ value, onChange, placeholder, className, label }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string; label: string }) {
  return (
    <input
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      spellCheck={false}
      className={cx('num h-9 rounded-lg border border-line-strong bg-panel px-3 font-mono text-[13px] text-ink outline-none placeholder:text-faint focus:border-accent', className)}
    />
  )
}


