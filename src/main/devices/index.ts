import path from 'node:path'
import type { HistoryItem, BluetoothDevice, CleanResult, DeviceSnapshot, PortableDevice, ScanCategory, ScanItem } from '../../shared/types'
import { readDir, removePaths, sizeOfMany } from '../fsutil'
import { psJson } from '../shell'
import { listDrives, getSettings } from '../system'
import { findAdb, listAndroid } from './adb'

/* ---------- Snapshot of everything plugged in or paired ---------- */

interface RawPnp {
  FriendlyName: string | null
  InstanceId: string
  Manufacturer: string | null
  Connected?: boolean | null
}

let pnpCache: { at: number; portable: PortableDevice[]; bluetooth: BluetoothDevice[] } | null = null

async function pnp() {
  if (pnpCache && Date.now() - pnpCache.at < 8000) return pnpCache
  const [wpd, bt] = await Promise.all([
    psJson<RawPnp>(`Get-PnpDevice -PresentOnly -Class WPD -ErrorAction SilentlyContinue | Where-Object Status -eq 'OK' | Select-Object FriendlyName,InstanceId,Manufacturer`),
    psJson<RawPnp>(
      `Get-PnpDevice -Class Bluetooth -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^(BTHENUM|BTHLE)\\\\DEV_' } | ForEach-Object { $c=$null; try { $c=(Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15' -ErrorAction Stop).Data } catch {}; [pscustomobject]@{ FriendlyName=$_.FriendlyName; InstanceId=$_.InstanceId; Manufacturer=$_.Manufacturer; Connected=$c } }`,
      20_000
    )
  ])

  const portable: PortableDevice[] = wpd
    .filter((d) => d.FriendlyName && !/^[A-Z]:\\?$/i.test(d.FriendlyName) && !/USBSTOR|_\?\?_USBSTOR|STORAGE#VOLUME/i.test(d.InstanceId))
    .map((d) => {
      const name = d.FriendlyName!
      const kind: PortableDevice['kind'] = /iphone|ipad|apple/i.test(name + d.Manufacturer) ? 'iphone' : /camera|canon|nikon|sony a|fujifilm|gopro/i.test(name) ? 'camera' : 'android-mtp'
      return { id: d.InstanceId, name, manufacturer: d.Manufacturer ?? '', kind }
    })

  const seen = new Set<string>()
  const bluetooth: BluetoothDevice[] = []
  for (const d of bt) {
    const name = d.FriendlyName?.trim()
    if (!name || seen.has(name)) continue
    seen.add(name)
    const n = name.toLowerCase()
    const kind: BluetoothDevice['kind'] = /phone|galaxy|pixel|redmi|xiaomi|oppo|vivo|realme|poco|infinix|oneplus|nokia|motorola|moto |huawei|honor|tecno|nothing phone/.test(n)
      ? 'phone'
      : /buds|airpods|headphone|headset|earbuds|speaker|jbl|wh-|wf-|soundcore|audio|bose|beats/.test(n)
        ? 'audio'
        : /mouse|keyboard|keys|mx |trackpad|controller|gamepad|pen/.test(n)
          ? 'input'
          : 'other'
    bluetooth.push({ id: d.InstanceId, name, connected: typeof d.Connected === 'boolean' ? d.Connected : null, kind })
  }
  pnpCache = { at: Date.now(), portable, bluetooth }
  return pnpCache
}

export async function snapshot(): Promise<DeviceSnapshot> {
  const settings = await getSettings()
  const adbPath = await findAdb(settings.adbPath)
  const [android, drives, p] = await Promise.all([adbPath ? listAndroid() : Promise.resolve([]), listDrives(), pnp()])
  return {
    adbAvailable: !!adbPath,
    adbPath,
    android,
    removable: drives.filter((d) => d.kind === 'removable' || d.kind === 'usb'),
    portable: p.portable,
    bluetooth: p.bluetooth
  }
}

/* ---------- Junk on USB drives and SD cards ---------- */

const DIR_RULES: { re: RegExp; kind: string }[] = [
  { re: /^\.(Trashes|Spotlight-V100|fseventsd|TemporaryItems|DocumentRevisions-V100)$/, kind: 'mac' },
  { re: /^\$RECYCLE\.BIN$/i, kind: 'bin' },
  { re: /^FOUND\.\d{3}$/i, kind: 'fragments' },
  { re: /^LOST\.DIR$/i, kind: 'fragments' },
  { re: /^\.thumbnails$/i, kind: 'thumbs' }
]
const FILE_RULES: { re: RegExp; kind: string }[] = [
  { re: /^\.DS_Store$|^\._.+/, kind: 'mac' },
  { re: /^(Thumbs|ehthumbs|ehthumbs_vista)\.db$/i, kind: 'thumbs' },
  { re: /^~\$.+|\.tmp$|^~.+\.tmp$/i, kind: 'temp' },
  { re: /^FILE\d{4}\.CHK$/i, kind: 'fragments' }
]
const KINDS: Record<string, { name: string; description: string }> = {
  mac: { name: 'macOS metadata', description: 'Hidden index and resource files a Mac leaves on every drive it touches.' },
  thumbs: { name: 'Thumbnail caches', description: 'Preview databases from Windows Explorer and Android.' },
  temp: { name: 'Temporary & lock files', description: 'Office owner files and .tmp leftovers from interrupted saves.' },
  fragments: { name: 'Recovered fragments', description: 'File pieces saved by disk check (FOUND.000) or Android (LOST.DIR).' },
  bin: { name: 'Recycle Bin on this drive', description: 'Files deleted from this drive that still take up space on it.' }
}

const drivePlan = new Map<string, Map<string, string[]>>()

export async function scanDrive(letter: string): Promise<ScanCategory[]> {
  const root = letter.endsWith('\\') ? letter : letter + '\\'
  const found = new Map<string, string[]>()
  const add = (k: string, p: string) => (found.get(k) ?? found.set(k, []).get(k)!).push(p)

  const visit = async (dir: string, depth: number) => {
    if (depth > 10) return
    const entries = await readDir(dir)
    const subs: string[] = []
    for (const e of entries) {
      if (e.isSymbolicLink() || e.name === 'System Volume Information') continue
      const full = path.join(dir, e.name)
      if (e.isDirectory()) {
        const r = DIR_RULES.find((x) => x.re.test(e.name))
        // The bin's own folder is protected; empty it instead.
        if (r?.kind === 'bin') for (const c of await readDir(full)) add(r.kind, path.join(full, c.name))
        else if (r) add(r.kind, full)
        else subs.push(full)
      } else {
        const r = FILE_RULES.find((x) => x.re.test(e.name))
        if (r) add(r.kind, full)
      }
    }
    await Promise.all(subs.map((s) => visit(s, depth + 1)))
  }
  await visit(root, 0)

  const plan = new Map<string, string[]>()
  const cats: ScanCategory[] = []
  for (const [kind, paths] of found) {
    const size = await sizeOfMany(paths)
    if (size.bytes <= 0 && kind !== 'mac') continue
    const items: ScanItem[] = [{ id: 'all', label: `${paths.length.toLocaleString()} item${paths.length === 1 ? '' : 's'}`, detail: paths.slice(0, 2).map((p) => p.slice(root.length)).join(', '), bytes: size.bytes, count: size.files }]
    plan.set(kind, paths)
    cats.push({ id: kind, name: KINDS[kind].name, description: KINDS[kind].description, group: 'system', safety: 'safe', requiresAdmin: false, defaultSelected: true, runningApps: [], disposal: 'delete', items, bytes: size.bytes })
  }
  drivePlan.set(letter, plan)
  return cats.sort((a, b) => b.bytes - a.bytes)
}

export async function cleanDrive(letter: string, selection: Record<string, string[]>, onProgress: (done: number, total: number, label: string) => void): Promise<CleanResult & { items: HistoryItem[] }> {
  const started = Date.now()
  const plan = drivePlan.get(letter) ?? new Map()
  const kinds = Object.keys(selection).filter((k) => selection[k].length && plan.has(k))
  const res: CleanResult = { freed: 0, removed: 0, skipped: 0, skippedSamples: [], durationMs: 0 }
  const items: HistoryItem[] = []
  let done = 0
  for (const k of kinds) {
    onProgress(done, kinds.length, KINDS[k]?.name ?? k)
    const r = await removePaths(plan.get(k)!)
    res.freed += r.freed
    items.push({ label: KINDS[k]?.name ?? k, bytes: r.freed })
    res.removed += r.removed
    res.skipped += r.skipped
    res.skippedSamples.push(...r.failed.slice(0, 5))
    done++
  }
  onProgress(done, kinds.length, 'Done')
  drivePlan.delete(letter)
  res.durationMs = Date.now() - started
  return { ...res, items }
}
