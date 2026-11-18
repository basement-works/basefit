import os from 'node:os'
import path from 'node:path'
import type { AndroidDevice, CleanResult, InstalledApp, ScanCategory, ScanItem } from '../../shared/types'
import { exists } from '../fsutil'
import { cachedApkMeta } from './apk'
import { run } from '../shell'

let resolved: string | null | undefined

export async function findAdb(custom?: string): Promise<string | null> {
  if (custom && (await exists(custom))) return (resolved = custom)
  if (resolved !== undefined) return resolved
  const candidates = [
    path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
    'C:\\platform-tools\\adb.exe'
  ]
  const where = await run('where.exe', ['adb'], 5000)
  const fromPath = where.stdout.split(/\r?\n/).map((s) => s.trim()).find((s) => s.toLowerCase().endsWith('.exe'))
  if (fromPath) return (resolved = fromPath)
  for (const c of candidates) if (await exists(c)) return (resolved = c)
  return (resolved = null)
}

export function resetAdb() {
  resolved = undefined
}

async function adb(args: string[], timeout = 20_000) {
  const bin = await findAdb()
  if (!bin) throw new Error('adb not found')
  return run(bin, args, timeout)
}

const sh = (serial: string, cmd: string, timeout?: number) => adb(['-s', serial, 'shell', cmd], timeout).then((r) => r.stdout)
const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

export async function listAndroid(): Promise<AndroidDevice[]> {
  const r = await adb(['devices', '-l'], 8000).catch(() => null)
  if (!r) return []
  const devices: AndroidDevice[] = []
  for (const line of r.stdout.split(/\r?\n/).slice(1)) {
    const m = /^(\S+)\s+(\S+)(.*)$/.exec(line.trim())
    if (!m) continue
    const [, serial, state, rest] = m
    const model = /model:(\S+)/.exec(rest)?.[1]?.replace(/_/g, ' ') ?? 'Android device'
    const dev: AndroidDevice = { serial, state, model, manufacturer: '', android: '', wireless: serial.includes(':') || serial.includes('._adb-tls') }
    if (state === 'device') {
      const props = await sh(serial, 'getprop ro.product.manufacturer; getprop ro.product.model; getprop ro.build.version.release; df -k /data | tail -1; dumpsys battery | grep -m1 level').catch(() => '')
      const lines = props.split(/\r?\n/).map((s) => s.trim())
      dev.manufacturer = cap(lines[0] ?? '')
      dev.model = lines[1] || dev.model
      dev.android = lines[2] ?? ''
      const df = (lines[3] ?? '').split(/\s+/)
      if (df.length >= 4 && !isNaN(+df[1])) dev.storage = { total: +df[1] * 1024, used: +df[2] * 1024 }
      const lvl = /level:\s*(\d+)/.exec(lines[4] ?? '')
      if (lvl) dev.battery = +lvl[1]
    }
    devices.push(dev)
  }
  return devices
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/* ---------- Junk on the phone ---------- */

interface PathItem {
  id: string
  label: string
  paths: string[]
  /** remove contents of the folder instead of the folder */
  contents?: boolean
}

const PATH_CATEGORIES: { id: string; name: string; description: string; safety: 'safe' | 'review'; items: PathItem[] }[] = [
  {
    id: 'thumbs',
    name: 'Gallery thumbnails',
    description: 'Preview images the gallery regenerates on its own.',
    safety: 'safe',
    items: [
      { id: 'dcim-thumbs', label: 'DCIM/.thumbnails', paths: ['/sdcard/DCIM/.thumbnails'], contents: true },
      { id: 'pic-thumbs', label: 'Pictures/.thumbnails', paths: ['/sdcard/Pictures/.thumbnails'], contents: true },
      { id: 'mov-thumbs', label: 'Movies/.thumbnails', paths: ['/sdcard/Movies/.thumbnails'], contents: true }
    ]
  },
  {
    id: 'lost',
    name: 'Recovered fragments',
    description: 'Unreadable file pieces Android saved after an improper unmount.',
    safety: 'safe',
    items: [{ id: 'lostdir', label: 'LOST.DIR', paths: ['/sdcard/LOST.DIR'], contents: true }]
  },
  {
    id: 'whatsapp-status',
    name: 'Viewed WhatsApp statuses',
    description: 'Status media cached after you watched it. It expires after 24 hours anyway.',
    safety: 'safe',
    items: [
      { id: 'wa-status', label: 'WhatsApp .Statuses', paths: ['/sdcard/Android/media/com.whatsapp/WhatsApp/Media/.Statuses', '/sdcard/WhatsApp/Media/.Statuses'], contents: true },
      { id: 'wab-status', label: 'WhatsApp Business .Statuses', paths: ['/sdcard/Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses'], contents: true }
    ]
  },
  {
    id: 'logs',
    name: 'Log & temp folders',
    description: 'Debug logs and temp folders left on shared storage by apps.',
    safety: 'safe',
    items: [
      { id: 'tmp', label: 'Shared temp folders', paths: ['/sdcard/tmp', '/sdcard/.tmp', '/sdcard/temp'], contents: true },
      { id: 'mtklog', label: 'MediaTek logs', paths: ['/sdcard/mtklog', '/sdcard/debuglogger'] },
      { id: 'tombstones', label: 'Crash logs', paths: ['/sdcard/log', '/sdcard/MIUI/debug_log'] }
    ]
  }
]

const serialScan = new Map<string, Map<string, { category: string; shell: string[] }>>()

async function duBytes(serial: string, paths: string[]): Promise<{ bytes: number; existing: string[] }> {
  const script = paths.map((p) => `[ -e ${q(p)} ] && du -sk ${q(p)} 2>/dev/null`).join('; ')
  const out = await sh(serial, script + '; true', 60_000).catch(() => '')
  let bytes = 0
  const existing: string[] = []
  for (const line of out.split(/\r?\n/)) {
    const m = /^(\d+)\s+(.+)$/.exec(line.trim())
    if (!m) continue
    bytes += +m[1] * 1024
    existing.push(m[2])
  }
  return { bytes, existing }
}

export async function scanAndroid(serial: string, deep = false): Promise<ScanCategory[]> {
  const cats: ScanCategory[] = []
  const plan = new Map<string, { category: string; shell: string[] }>()

  // 1. App caches, as reported by the package manager.
  const disk = await sh(serial, 'dumpsys diskstats', 30_000).catch(() => '')
  const cacheTotal = Number(/App Cache Size:\s*(\d+)/.exec(disk)?.[1] ?? 0)
  if (cacheTotal > 0) {
    const names = JSON.parse(/Package Names:\s*(\[.*\])/.exec(disk)?.[1] ?? '[]') as string[]
    const sizes = JSON.parse(/Cache Sizes:\s*(\[.*\])/.exec(disk)?.[1] ?? '[]') as number[]
    // Android 14+ can clear one app's cache; older versions only clear all of them at once.
    const perApp = /cache-only/.test(await sh(serial, 'pm help 2>&1; cmd package help 2>&1', 30_000).catch(() => ''))
    const labels = await cachedApkMeta()
    const MIN = 1024 * 1024
    const ranked = names
      .map((n, i) => ({ n, s: sizes[i] ?? 0 }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
    const big = ranked.filter((x) => x.s >= MIN)
    const small = ranked.filter((x) => x.s < MIN)
    const items: ScanItem[] = big.map((x) => ({
      id: x.n,
      label: labels.get(x.n)?.label ?? friendly(x.n),
      detail: x.n,
      icon: labels.get(x.n)?.icon ?? undefined,
      bytes: x.s,
      count: 1
    }))
    const smallBytes = small.reduce((s, x) => s + x.s, 0)
    // Android's total also counts system caches not attributed to a package.
    const unattributed = Math.max(0, cacheTotal - ranked.reduce((s, x) => s + x.s, 0))
    if (smallBytes + unattributed > 0)
      items.push({ id: '__rest', label: 'Smaller caches', detail: `${small.length} apps under 1 MB${unattributed ? ' and system caches' : ''}`, bytes: smallBytes + unattributed, count: 1 })

    const trim = 'pm trim-caches 999999M'
    for (const it of items) {
      const pkgs = it.id === '__rest' ? small.map((x) => x.n) : [it.id]
      plan.set(`app-cache:${it.id}`, { category: 'app-cache', shell: perApp && it.id !== '__rest' ? pkgs.map((p) => `pm clear --cache-only ${p}`) : [trim] })
    }
    cats.push({
      id: 'app-cache',
      name: 'App caches',
      atomic: !perApp,
      note: perApp ? undefined : 'Android 11 clears app caches all at once — picking single apps needs Android 14 or newer. Per-app picks still work for shared-storage caches below.',
      description: 'Temporary data apps keep to load faster. Android rebuilds it as needed. Sizes are Android’s latest estimate.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: false,
      defaultSelected: true,
      runningApps: [],
      disposal: 'delete',
      items,
      bytes: cacheTotal
    })
  }

  // 2. Known junk folders.
  for (const c of PATH_CATEGORIES) {
    const items: ScanItem[] = []
    for (const it of c.items) {
      const { bytes, existing } = await duBytes(serial, it.paths)
      if (bytes <= 8 * 1024) continue
      items.push({ id: it.id, label: it.label, bytes, count: existing.length })
      plan.set(`${c.id}:${it.id}`, { category: c.id, shell: existing.map((p) => (it.contents ? `rm -rf ${q(p)}/* ${q(p)}/.[!.]*` : `rm -rf ${q(p)}`)) })
    }
    if (items.length)
      cats.push({ id: c.id, name: c.name, description: c.description, group: 'apps', safety: c.safety, requiresAdmin: false, defaultSelected: true, runningApps: [], disposal: 'delete', items, bytes: items.reduce((s, i) => s + i.bytes, 0) })
  }

  // Deep clean: each app's cache on shared storage, measured per app.
  if (deep) {
    const extLabels = await cachedApkMeta()
    const out = await sh(serial, 'du -sk /sdcard/Android/data/*/cache /sdcard/Android/media/*/cache 2>/dev/null; true', 90_000).catch(() => '')
    const items: ScanItem[] = []
    for (const line of out.split(/\r?\n/)) {
      const m = /^(\d+)\s+(\/sdcard\/Android\/(?:data|media)\/([^/]+)\/cache)$/.exec(line.trim())
      if (!m || +m[1] < 64) continue
      const id = `ext:${m[2]}`
      items.push({ id, label: extLabels.get(m[3])?.label ?? friendly(m[3]), detail: m[3], icon: extLabels.get(m[3])?.icon ?? undefined, bytes: +m[1] * 1024, count: 1 })
      plan.set(`ext-cache:${id}`, { category: 'ext-cache', shell: [`rm -rf ${q(m[2])}/* ${q(m[2])}/.[!.]*`] })
    }
    if (items.length)
      cats.push({ id: 'ext-cache', name: 'App caches on shared storage', description: 'Each app’s cache folder under Android/data and Android/media. Deep clean removes them file by file.', group: 'system', safety: 'safe', requiresAdmin: false, defaultSelected: true, runningApps: [], disposal: 'delete', items: items.sort((a, b) => b.bytes - a.bytes), bytes: items.reduce((s, i) => s + i.bytes, 0) })
  }

  // 3. Review: installer files and gallery trash.
  const listing = await sh(
    serial,
    `find /sdcard/Download /sdcard/Downloads /sdcard/Telegram -maxdepth 3 -type f -iname '*.apk' -exec stat -c '%s|%n' {} + 2>/dev/null; true`,
    60_000
  ).catch(() => '')
  const apks: ScanItem[] = []
  for (const line of listing.split(/\r?\n/)) {
    const m = /^(\d+)\|(.+)$/.exec(line.trim())
    if (!m) continue
    const id = `apk:${m[2]}`
    apks.push({ id, label: m[2].split('/').pop()!, detail: m[2].replace('/sdcard/', ''), bytes: +m[1], count: 1 })
    plan.set(`apks:${id}`, { category: 'apks', shell: [`rm -f ${q(m[2])}`] })
  }
  if (apks.length)
    cats.push({ id: 'apks', name: 'Downloaded APK installers', description: 'Install packages you already used. Removing them doesn’t uninstall the app.', group: 'review', safety: 'review', requiresAdmin: false, defaultSelected: false, runningApps: [], disposal: 'delete', items: apks.sort((a, b) => b.bytes - a.bytes), bytes: apks.reduce((s, i) => s + i.bytes, 0) })

  const trash = await sh(serial, `find /sdcard/DCIM /sdcard/Pictures /sdcard/Movies /sdcard/Download -maxdepth 4 -type f -name '.trashed-*' -exec stat -c '%s|%n' {} + 2>/dev/null; true`, 60_000).catch(() => '')
  let trashBytes = 0
  const trashFiles: string[] = []
  for (const line of trash.split(/\r?\n/)) {
    const m = /^(\d+)\|(.+)$/.exec(line.trim())
    if (m) {
      trashBytes += +m[1]
      trashFiles.push(m[2])
    }
  }
  if (trashFiles.length) {
    plan.set('gallery-trash:all', { category: 'gallery-trash', shell: trashFiles.map((f) => `rm -f ${q(f)}`) })
    cats.push({ id: 'gallery-trash', name: 'Gallery trash', description: 'Photos and videos you deleted that are waiting out their 30-day grace period.', group: 'review', safety: 'review', requiresAdmin: false, defaultSelected: false, runningApps: [], disposal: 'delete', items: [{ id: 'all', label: 'Items in trash', bytes: trashBytes, count: trashFiles.length }], bytes: trashBytes })
  }

  serialScan.set(serial, plan)
  return cats.sort((a, b) => b.bytes - a.bytes)
}

async function freeBytes(serial: string): Promise<number> {
  const out = await sh(serial, 'df -k /data | tail -1').catch(() => '')
  const cols = out.trim().split(/\s+/)
  return Number(cols[3] ?? 0) * 1024
}

export async function cleanAndroid(serial: string, selection: Record<string, string[]>, onProgress: (done: number, total: number, label: string) => void): Promise<CleanResult> {
  const started = Date.now()
  const plan = serialScan.get(serial) ?? new Map()
  const all = Object.entries(selection).flatMap(([cat, ids]) => ids.map((id) => plan.get(`${cat}:${id}`)).filter(Boolean)) as { category: string; shell: string[] }[]
  // Several items can map to the same command (e.g. a whole-phone cache trim): run it once.
  const seen = new Set<string>()
  const jobs = all.filter((j) => {
    const key = j.shell.join('\n')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const before = await freeBytes(serial)
  let done = 0
  let skipped = 0
  for (const job of jobs) {
    onProgress(done, jobs.length, job.category)
    // Batch commands so thousands of files don't mean thousands of round-trips.
    for (let i = 0; i < job.shell.length; i += 40) {
      const r = await adb(['-s', serial, 'shell', job.shell.slice(i, i + 40).join('; ') + '; true'], 180_000).catch(() => null)
      if (!r || /Permission denied|Read-only/i.test(r.stderr + r.stdout)) skipped++
    }
    done++
  }
  // Give Android a moment to settle before measuring what was freed.
  await new Promise((r) => setTimeout(r, 1500))
  // Ask the media scanner to forget removed files.
  await sh(serial, 'content call --method scan_volume --uri content://media --arg external_primary 2>/dev/null; true').catch(() => {})
  const after = await freeBytes(serial)
  serialScan.delete(serial)
  onProgress(done, jobs.length, 'Done')
  return { freed: Math.max(0, after - before), removed: jobs.length, skipped, skippedSamples: [], durationMs: Date.now() - started }
}

/* ---------- Wireless debugging ---------- */

export async function pair(hostPort: string, code: string) {
  const r = await adb(['pair', hostPort, code], 20_000)
  const text = (r.stdout + r.stderr).trim()
  return { ok: /Successfully paired/i.test(text), message: text.split(/\r?\n/).pop() ?? '' }
}

export async function connect(hostPort: string) {
  const r = await adb(['connect', hostPort], 15_000)
  const text = (r.stdout + r.stderr).trim()
  return { ok: /connected to/i.test(text) && !/cannot|failed/i.test(text), message: text }
}

export async function disconnect(serial: string) {
  await adb(['disconnect', serial], 8000).catch(() => {})
}

/* ---------- Apps on the phone ---------- */

const KNOWN: Record<string, string> = {
  'com.whatsapp': 'WhatsApp',
  'com.whatsapp.w4b': 'WhatsApp Business',
  'com.instagram.android': 'Instagram',
  'com.facebook.katana': 'Facebook',
  'com.facebook.orca': 'Messenger',
  'com.zhiliaoapp.musically': 'TikTok',
  'com.ss.android.ugc.trill': 'TikTok',
  'org.telegram.messenger': 'Telegram',
  'com.google.android.youtube': 'YouTube',
  'com.google.android.gm': 'Gmail',
  'com.google.android.apps.maps': 'Google Maps',
  'com.google.android.apps.photos': 'Google Photos',
  'com.android.chrome': 'Chrome',
  'com.android.vending': 'Play Store',
  'com.spotify.music': 'Spotify',
  'com.twitter.android': 'X',
  'com.shopee.id': 'Shopee',
  'com.tokopedia.tkpd': 'Tokopedia',
  'com.gojek.app': 'Gojek',
  'com.grabtaxi.passenger': 'Grab',
  'com.netflix.mediaclient': 'Netflix',
  'com.discord': 'Discord',
  'com.microsoft.teams': 'Teams',
  'com.microsoft.office.outlook': 'Outlook',
  'com.linkedin.android': 'LinkedIn',
  'com.snapchat.android': 'Snapchat',
  'jp.naver.line.android': 'LINE',
  'com.lazada.android': 'Lazada',
  'id.dana': 'DANA',
  'com.bca': 'BCA mobile',
  'com.mobile.legends': 'Mobile Legends',
  'com.dts.freefireth': 'Free Fire',
  'com.tencent.ig': 'PUBG Mobile',
  'com.coloros.phonemanager': 'Phone Manager',
  'com.heytap.browser': 'Browser',
  'com.microsoft.bing': 'Bing'
}

function friendly(pkg: string): string {
  if (KNOWN[pkg]) return KNOWN[pkg]
  const parts = pkg.split('.').filter((p) => !/^(com|org|net|id|co|app|apps|android|mobile|io)$/.test(p))
  const pick = parts[parts.length - 1] ?? pkg
  return pick.charAt(0).toUpperCase() + pick.slice(1).replace(/_/g, ' ')
}

export async function listAndroidApps(serial: string, includeSystem: boolean): Promise<InstalledApp[]> {
  const [third, disk] = await Promise.all([sh(serial, 'pm list packages -3 --show-versioncode', 30_000), sh(serial, 'dumpsys diskstats', 30_000)])
  const versions = new Map<string, string>()
  const parsePkgs = (out: string) =>
    out
      .split(/\r?\n/)
      .map((l) => {
        const m = /^package:(\S+)(?:\s+versionCode:(\d+))?/.exec(l.trim())
        if (m?.[2]) versions.set(m[1], m[2])
        return m?.[1] ?? ''
      })
      .filter(Boolean)
  const user = new Set(parsePkgs(third))
  const names = JSON.parse(/Package Names:\s*(\[.*\])/.exec(disk)?.[1] ?? '[]') as string[]
  const appSizes = JSON.parse(/App Sizes:\s*(\[.*\])/.exec(disk)?.[1] ?? '[]') as number[]
  const dataSizes = JSON.parse(/App Data Sizes:\s*(\[.*\])/.exec(disk)?.[1] ?? '[]') as number[]
  const cacheSizes = JSON.parse(/Cache Sizes:\s*(\[.*\])/.exec(disk)?.[1] ?? '[]') as number[]
  const sizes = new Map(names.map((n, i) => [n, { app: appSizes[i] ?? 0, data: dataSizes[i] ?? 0, cache: cacheSizes[i] ?? 0 }]))
  let pkgs = [...user]
  if (includeSystem) {
    const all = await sh(serial, 'pm list packages --show-versioncode', 30_000)
    pkgs = parsePkgs(all)
  }
  return pkgs
    .map((p) => {
      const s = sizes.get(p) ?? { app: 0, data: 0, cache: 0 }
      return {
        id: `android:${serial}:${p}`,
        name: friendly(p),
        publisher: p,
        version: versions.get(p) ?? '',
        size: s.app + s.data,
        dataBytes: s.data,
        cacheBytes: s.cache,
        installedAt: null,
        source: 'android' as const,
        system: !user.has(p),
        canUninstall: user.has(p)
      }
    })
    .sort((a, b) => b.size - a.size)
}

export async function androidAppAction(serial: string, pkg: string, action: 'cache' | 'data' | 'uninstall'): Promise<{ ok: boolean; message: string }> {
  if (!/^[\w.]+$/.test(pkg)) return { ok: false, message: 'Invalid package name' }
  if (action === 'uninstall') {
    const out = await sh(serial, `pm uninstall ${pkg}`, 60_000)
    return { ok: /Success/i.test(out), message: out.trim() }
  }
  if (action === 'data') {
    const out = await sh(serial, `pm clear ${pkg}`, 60_000)
    return { ok: /Success/i.test(out), message: out.trim() }
  }
  // Cache only. Older Android silently ignores unknown flags on `pm clear` and would wipe ALL data,
  // so only use --cache-only when this phone's package manager documents it.
  const supports = /cache-only/.test(await sh(serial, 'pm help 2>&1', 30_000).catch(() => ''))
  const out = supports ? await sh(serial, `pm clear --cache-only ${pkg} 2>&1`, 60_000) : ''
  const ext = await sh(serial, `rm -rf /sdcard/Android/data/${pkg}/cache/* /sdcard/Android/data/${pkg}/cache/.[!.]* 2>/dev/null; echo done`, 60_000)
  const ok = /Success/i.test(out) || /done/.test(ext)
  return { ok, message: /Success/i.test(out) ? 'Cache cleared' : 'External cache cleared (this Android version keeps internal cache until storage runs low)' }
}
