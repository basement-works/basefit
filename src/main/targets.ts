import os from 'node:os'
import path from 'node:path'
import type { CategoryGroup, Safety } from '../shared/types'
import { promises as fsp } from 'node:fs'
import { exists, readDir, sizeOf } from './fsutil'
import { isAdmin, ps, run } from './shell'

const env = (k: string, fallback: string) => process.env[k] || fallback
const HOME = os.homedir()
const LOCAL = env('LOCALAPPDATA', path.join(HOME, 'AppData', 'Local'))
const ROAMING = env('APPDATA', path.join(HOME, 'AppData', 'Roaming'))
const WINDIR = env('SystemRoot', 'C:\\Windows')
const PROGRAMDATA = env('ProgramData', 'C:\\ProgramData')
const PF86 = env('ProgramFiles(x86)', 'C:\\Program Files (x86)')

/**
 * contents  – remove everything inside `path` (optionally only children older than minAgeHours)
 * self      – remove `path` itself
 * files     – remove top-level files in `path` that match `match`
 */
export interface Target {
  id: string
  label: string
  detail?: string
  path: string
  mode: 'contents' | 'self' | 'files'
  match?: RegExp
  minAgeHours?: number
  /** Extra folders handled exactly like `path` (e.g. every cache folder of one browser profile). */
  also?: string[]
}

export interface CategoryDef {
  id: string
  name: string
  description: string
  group: CategoryGroup
  safety: Safety
  requiresAdmin?: boolean
  defaultSelected?: boolean
  processes?: { exe: string; name: string }[]
  disposal?: 'delete' | 'trash' | 'special'
  resolve: (ctx: { downloadsAgeDays: number }) => Promise<Target[]>
  /** Only scanned when Deep clean is on. */
  deep?: boolean
  /** Custom size probe for things that aren't plain folders (DISM, event logs). */
  measure?: () => Promise<{ bytes: number; count: number; label: string } | null>
  /** Custom cleaner; returns bytes freed. */
  run?: () => Promise<number>
}

const t = (id: string, label: string, p: string, extra: Partial<Target> = {}): Target => ({ id, label, path: p, mode: 'contents', ...extra })

async function existing(targets: Target[]): Promise<Target[]> {
  const ok = await Promise.all(targets.map((x) => exists(x.path)))
  return targets.filter((_, i) => ok[i])
}

/* ---------- Browsers ---------- */

const CHROMIUM_CACHE_DIRS = ['Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Service Worker\\CacheStorage', 'Service Worker\\ScriptCache']
const CHROMIUM_ROOT_DIRS = ['ShaderCache', 'GrShaderCache', 'GraphiteDawnCache', 'component_crx_cache', 'Crashpad\\reports']

async function chromiumTargets(browser: string, userData: string): Promise<Target[]> {
  if (!(await exists(userData))) return []
  const out: Target[] = []
  // Friendly profile names ("Work", "Personal") live in Local State.
  let names: Record<string, string> = {}
  try {
    const { promises: fsp } = await import('node:fs')
    const state = JSON.parse(await fsp.readFile(path.join(userData, 'Local State'), 'utf8'))
    for (const [dir, info] of Object.entries<{ name?: string; gaia_name?: string; user_name?: string }>(state?.profile?.info_cache ?? {}))
      names[dir] = [info.name, info.user_name].filter(Boolean).join(' · ')
  } catch {
    names = {}
  }
  const entries = await readDir(userData)
  const profiles = entries.filter((e) => e.isDirectory() && /^Default$|^Profile \d+$|^Guest Profile$|^System Profile$/.test(e.name))
  for (const prof of profiles) {
    const dirs = CHROMIUM_CACHE_DIRS.map((d) => path.join(userData, prof.name, d))
    const ok = await Promise.all(dirs.map(exists))
    const present = dirs.filter((_, i) => ok[i])
    if (!present.length) continue
    out.push({ id: `${browser}:${prof.name}`, label: names[prof.name] || prof.name, detail: prof.name, path: present[0], also: present.slice(1), mode: 'contents' })
  }
  const shared = CHROMIUM_ROOT_DIRS.map((d) => path.join(userData, d))
  const ok = await Promise.all(shared.map(exists))
  const present = shared.filter((_, i) => ok[i])
  if (present.length) out.push({ id: `${browser}:shared`, label: 'Shared GPU & component caches', path: present[0], also: present.slice(1), mode: 'contents' })
  return out
}

async function firefoxTargets(): Promise<Target[]> {
  const root = path.join(LOCAL, 'Mozilla', 'Firefox', 'Profiles')
  const out: Target[] = []
  for (const e of await readDir(root)) {
    if (!e.isDirectory()) continue
    const name = e.name.replace(/^[^.]+\./, '')
    for (const d of ['cache2', 'startupCache', 'thumbnails']) out.push(t(`ff:${e.name}:${d}`, `${name} · ${d}`, path.join(root, e.name, d)))
  }
  return existing(out)
}

const BROWSERS: { id: string; name: string; exe: string; dir: string }[] = [
  { id: 'chrome', name: 'Google Chrome', exe: 'chrome.exe', dir: path.join(LOCAL, 'Google', 'Chrome', 'User Data') },
  { id: 'edge', name: 'Microsoft Edge', exe: 'msedge.exe', dir: path.join(LOCAL, 'Microsoft', 'Edge', 'User Data') },
  { id: 'brave', name: 'Brave', exe: 'brave.exe', dir: path.join(LOCAL, 'BraveSoftware', 'Brave-Browser', 'User Data') },
  { id: 'vivaldi', name: 'Vivaldi', exe: 'vivaldi.exe', dir: path.join(LOCAL, 'Vivaldi', 'User Data') },
  { id: 'opera', name: 'Opera', exe: 'opera.exe', dir: path.join(ROAMING, 'Opera Software', 'Opera Stable') },
  { id: 'arc', name: 'Arc', exe: 'arc.exe', dir: path.join(LOCAL, 'Packages', 'TheBrowserCompany.Arc_ttt1ap7aakyb4', 'LocalCache', 'Local', 'Arc', 'User Data') }
]

/* ---------- Electron-style desktop apps ---------- */

const ELECTRON_DIRS = ['Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Service Worker\\CacheStorage', 'logs', 'Crashpad\\reports']

const APPS: { id: string; name: string; exe: string; dir: string; extra?: string[] }[] = [
  { id: 'discord', name: 'Discord', exe: 'discord.exe', dir: path.join(ROAMING, 'discord') },
  { id: 'slack', name: 'Slack', exe: 'slack.exe', dir: path.join(ROAMING, 'Slack') },
  { id: 'teams', name: 'Microsoft Teams (classic)', exe: 'teams.exe', dir: path.join(ROAMING, 'Microsoft', 'Teams'), extra: ['tmp', 'blob_storage'] },
  { id: 'teams2', name: 'Microsoft Teams', exe: 'ms-teams.exe', dir: path.join(LOCAL, 'Packages', 'MSTeams_8wekyb3d8bbwe', 'LocalCache', 'Microsoft', 'MSTeams', 'EBWebView', 'Default') },
  { id: 'vscode', name: 'Visual Studio Code', exe: 'code.exe', dir: path.join(ROAMING, 'Code'), extra: ['CachedData', 'CachedExtensionVSIXs', 'CachedProfilesData'] },
  { id: 'cursor', name: 'Cursor', exe: 'cursor.exe', dir: path.join(ROAMING, 'Cursor'), extra: ['CachedData', 'CachedExtensionVSIXs'] },
  { id: 'windsurf', name: 'Windsurf', exe: 'windsurf.exe', dir: path.join(ROAMING, 'Windsurf'), extra: ['CachedData', 'CachedExtensionVSIXs'] },
  { id: 'notion', name: 'Notion', exe: 'notion.exe', dir: path.join(ROAMING, 'Notion') },
  { id: 'figma', name: 'Figma', exe: 'figma.exe', dir: path.join(ROAMING, 'Figma'), extra: ['DesktopProfile\\v2\\Cache'] },
  { id: 'whatsapp', name: 'WhatsApp', exe: 'whatsapp.exe', dir: path.join(ROAMING, 'WhatsApp') },
  { id: 'postman', name: 'Postman', exe: 'postman.exe', dir: path.join(ROAMING, 'Postman') },
  { id: 'obsidian', name: 'Obsidian', exe: 'obsidian.exe', dir: path.join(ROAMING, 'obsidian') },
  { id: 'zoom', name: 'Zoom', exe: 'zoom.exe', dir: path.join(ROAMING, 'Zoom'), extra: ['data\\Cache', 'logs'] }
]

/* ---------- Category catalogue ---------- */

export function catalogue(): CategoryDef[] {
  const cats: CategoryDef[] = [
    {
      id: 'user-temp',
      name: 'Temporary files',
      description: 'Leftovers from installers and apps in your temp folder. Only items untouched for a day are included.',
      group: 'system',
      safety: 'safe',
      defaultSelected: true,
      resolve: async () => existing([t('temp', 'Your temp folder', env('TEMP', path.join(LOCAL, 'Temp')), { minAgeHours: 24 })])
    },
    {
      id: 'windows-temp',
      name: 'Windows temporary files',
      description: 'System-wide temp folder used by services and updates.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      defaultSelected: true,
      resolve: async () => existing([t('wintemp', 'Windows\\Temp', path.join(WINDIR, 'Temp'), { minAgeHours: 24 })])
    },
    {
      id: 'thumbnails',
      name: 'Thumbnail cache',
      description: 'Preview images Explorer rebuilds on its own when you open a folder.',
      group: 'system',
      safety: 'safe',
      defaultSelected: true,
      resolve: async () =>
        existing([t('thumbcache', 'Explorer thumbnails', path.join(LOCAL, 'Microsoft', 'Windows', 'Explorer'), { mode: 'files', match: /^(thumbcache|iconcache)_.*\.db$/i })])
    },
    {
      id: 'crash',
      name: 'Crash reports & dumps',
      description: 'Diagnostic files written when apps or Windows crash.',
      group: 'system',
      safety: 'safe',
      defaultSelected: true,
      resolve: async () =>
        existing([
          t('crashdumps', 'App crash dumps', path.join(LOCAL, 'CrashDumps')),
          t('wer-user', 'Error reports (you)', path.join(LOCAL, 'Microsoft', 'Windows', 'WER')),
          t('wer-archive', 'Error reports archive', path.join(PROGRAMDATA, 'Microsoft', 'Windows', 'WER', 'ReportArchive')),
          t('wer-queue', 'Error reports queue', path.join(PROGRAMDATA, 'Microsoft', 'Windows', 'WER', 'ReportQueue')),
          t('minidump', 'System minidumps', path.join(WINDIR, 'Minidump')),
          t('memorydmp', 'Full memory dump', path.join(WINDIR, 'MEMORY.DMP'), { mode: 'self' })
        ])
    },
    {
      id: 'shader',
      name: 'Graphics shader cache',
      description: 'Compiled shaders from DirectX and GPU drivers. Games rebuild them as needed.',
      group: 'system',
      safety: 'safe',
      defaultSelected: true,
      resolve: async () =>
        existing([
          t('d3d', 'DirectX shader cache', path.join(LOCAL, 'D3DSCache')),
          t('nv-dx', 'NVIDIA DX cache', path.join(LOCAL, 'NVIDIA', 'DXCache')),
          t('nv-gl', 'NVIDIA GL cache', path.join(LOCAL, 'NVIDIA', 'GLCache')),
          t('nv-compute', 'NVIDIA compute cache', path.join(ROAMING, 'NVIDIA', 'ComputeCache')),
          t('amd-dx', 'AMD DX cache', path.join(LOCAL, 'AMD', 'DxCache')),
          t('amd-dxc', 'AMD DXC cache', path.join(LOCAL, 'AMD', 'DxcCache')),
          t('amd-gl', 'AMD GL cache', path.join(LOCAL, 'AMD', 'GLCache')),
          t('amd-vk', 'AMD Vulkan cache', path.join(LOCAL, 'AMD', 'VkCache')),
          t('intel', 'Intel shader cache', path.join(LOCAL + 'Low', 'Intel', 'ShaderCache'))
        ])
    },
    {
      id: 'windows-update',
      name: 'Windows Update leftovers',
      description: 'Downloaded update packages that are already installed, plus the delivery optimization cache.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      defaultSelected: true,
      resolve: async () =>
        existing([
          t('wu-download', 'Update downloads', path.join(WINDIR, 'SoftwareDistribution', 'Download')),
          t('do-cache', 'Delivery optimization', path.join(WINDIR, 'ServiceProfiles', 'NetworkService', 'AppData', 'Local', 'Microsoft', 'Windows', 'DeliveryOptimization', 'Cache'))
        ])
    },
    {
      id: 'system-logs',
      name: 'Old system logs',
      description: 'Setup and servicing logs older than a week.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      defaultSelected: true,
      resolve: async () =>
        existing([
          t('cbs', 'Component servicing logs', path.join(WINDIR, 'Logs', 'CBS'), { minAgeHours: 24 * 7 }),
          t('dism', 'DISM logs', path.join(WINDIR, 'Logs', 'DISM'), { minAgeHours: 24 * 7 }),
          t('panther', 'Setup logs', path.join(WINDIR, 'Panther'), { mode: 'files', match: /\.log$/i, minAgeHours: 24 * 7 })
        ])
    },
    {
      id: 'recycle-bin',
      name: 'Recycle Bin',
      description: 'Files you already deleted. Emptying it makes the space usable again.',
      group: 'system',
      safety: 'safe',
      defaultSelected: true,
      disposal: 'special',
      resolve: async () => []
    }
  ]

  for (const b of BROWSERS) {
    cats.push({
      id: `browser-${b.id}`,
      name: b.name,
      description: 'Web cache, compiled scripts and GPU cache. History, passwords and sign-ins stay untouched.',
      group: 'browsers',
      safety: 'safe',
      defaultSelected: true,
      processes: [{ exe: b.exe, name: b.name }],
      resolve: () => chromiumTargets(b.id, b.dir)
    })
  }
  cats.push({
    id: 'browser-firefox',
    name: 'Firefox',
    description: 'Web cache and startup cache. History, passwords and sign-ins stay untouched.',
    group: 'browsers',
    safety: 'safe',
    defaultSelected: true,
    processes: [{ exe: 'firefox.exe', name: 'Firefox' }],
    resolve: firefoxTargets
  })

  for (const a of APPS) {
    cats.push({
      id: `app-${a.id}`,
      name: a.name,
      description: 'Cached web content and logs. Your messages, settings and files are not touched.',
      group: 'apps',
      safety: 'safe',
      defaultSelected: true,
      processes: [{ exe: a.exe, name: a.name }],
      resolve: async () => existing([...ELECTRON_DIRS, ...(a.extra ?? [])].map((d) => t(`${a.id}:${d}`, d, path.join(a.dir, d))))
    })
  }
  cats.push({
    id: 'app-spotify',
    name: 'Spotify',
    description: 'Streaming cache that Spotify refills as you listen.',
    group: 'apps',
    safety: 'safe',
    defaultSelected: true,
    processes: [{ exe: 'spotify.exe', name: 'Spotify' }],
    resolve: async () =>
      existing([
        t('spotify-data', 'Streaming cache', path.join(LOCAL, 'Spotify', 'Data')),
        t('spotify-browser', 'Browser cache', path.join(LOCAL, 'Spotify', 'Browser', 'Cache'))
      ])
  })
  cats.push({
    id: 'app-steam',
    name: 'Steam',
    description: 'Store page and web view caches. Games are not touched.',
    group: 'apps',
    safety: 'safe',
    defaultSelected: true,
    processes: [{ exe: 'steam.exe', name: 'Steam' }],
    resolve: async () =>
      existing([
        t('steam-html', 'Web cache', path.join(LOCAL, 'Steam', 'htmlcache')),
        t('steam-http', 'App cache', path.join(PF86, 'Steam', 'appcache', 'httpcache')),
        t('steam-dumps', 'Crash dumps', path.join(PF86, 'Steam', 'dumps')),
        t('steam-logs', 'Logs', path.join(PF86, 'Steam', 'logs'))
      ])
  })

  const dev: [string, string, string, Target[]][] = [
    ['npm', 'npm', 'Package tarballs cached by npm. Reinstalls download them again.', [t('npm-cacache', '_cacache', path.join(LOCAL, 'npm-cache', '_cacache')), t('npm-logs', '_logs', path.join(LOCAL, 'npm-cache', '_logs')), t('npm-npx', '_npx', path.join(LOCAL, 'npm-cache', '_npx'))]],
    ['yarn', 'Yarn', 'Yarn offline cache.', [t('yarn', 'Cache', path.join(LOCAL, 'Yarn', 'Cache'))]],
    ['pnpm', 'pnpm metadata', 'Registry metadata cache. The content store is left alone.', [t('pnpm-cache', 'Metadata cache', path.join(LOCAL, 'pnpm-cache'))]],
    ['bun', 'Bun', 'Bun install cache.', [t('bun', 'Install cache', path.join(HOME, '.bun', 'install', 'cache'))]],
    ['pip', 'pip & uv', 'Python wheel and HTTP caches.', [t('pip', 'pip cache', path.join(LOCAL, 'pip', 'cache')), t('uv', 'uv cache', path.join(LOCAL, 'uv', 'cache'))]],
    ['composer', 'Composer', 'PHP package download cache.', [t('composer-files', 'Files', path.join(LOCAL, 'Composer', 'files')), t('composer-repo', 'Repository metadata', path.join(LOCAL, 'Composer', 'repo')), t('composer-vcs', 'VCS clones', path.join(LOCAL, 'Composer', 'vcs'))]],
    ['nuget', 'NuGet', 'HTTP and plugin caches. Global packages are kept.', [t('nuget-v3', 'HTTP cache', path.join(LOCAL, 'NuGet', 'v3-cache')), t('nuget-plugins', 'Plugins cache', path.join(LOCAL, 'NuGet', 'plugins-cache'))]],
    ['go', 'Go', 'Go build cache.', [t('go-build', 'Build cache', path.join(LOCAL, 'go-build'))]],
    ['cargo', 'Cargo', 'Downloaded crate archives.', [t('cargo-cache', 'Registry cache', path.join(HOME, '.cargo', 'registry', 'cache'))]],
    ['electron', 'Electron tooling', 'Downloaded Electron binaries and builder caches.', [t('electron', 'Electron downloads', path.join(LOCAL, 'electron', 'Cache')), t('electron-builder', 'electron-builder', path.join(LOCAL, 'electron-builder', 'Cache'))]],
    ['typescript', 'TypeScript', 'Type definition cache used by editors.', [t('ts', 'Typings cache', path.join(LOCAL, 'Microsoft', 'TypeScript'))]]
  ]
  for (const [id, name, description, targets] of dev) {
    cats.push({ id: `dev-${id}`, name, description, group: 'developer', safety: 'safe', defaultSelected: true, resolve: () => existing(targets) })
  }
  cats.push({
    id: 'dev-gradle',
    name: 'Gradle & Maven',
    description: 'Dependency caches for JVM builds. Large, but your next build will download again.',
    group: 'developer',
    safety: 'review',
    defaultSelected: false,
    disposal: 'delete',
    resolve: async () => existing([t('gradle', 'Gradle caches', path.join(HOME, '.gradle', 'caches')), t('m2', 'Maven repository', path.join(HOME, '.m2', 'repository'))])
  })
  cats.push({
    id: 'dev-playwright',
    name: 'Playwright browsers',
    description: 'Test browsers downloaded by Playwright. Run "npx playwright install" to get them back.',
    group: 'developer',
    safety: 'review',
    defaultSelected: false,
    disposal: 'delete',
    resolve: async () => existing([t('playwright', 'ms-playwright', path.join(LOCAL, 'ms-playwright'))])
  })

  cats.push({
    id: 'old-downloads',
    name: 'Old installers in Downloads',
    description: 'Setup files and archives you probably already used. Deleted permanently.',
    group: 'review',
    safety: 'review',
    defaultSelected: false,
    disposal: 'delete',
    resolve: async ({ downloadsAgeDays }) => {
      const dir = path.join(HOME, 'Downloads')
      const out: Target[] = []
      const { promises: fsp } = await import('node:fs')
      const cutoff = Date.now() - downloadsAgeDays * 864e5
      for (const e of await readDir(dir)) {
        if (!e.isFile() || !/\.(exe|msi|msix|zip|7z|rar|iso|dmg|apk|appx|tar|gz)$/i.test(e.name)) continue
        const full = path.join(dir, e.name)
        try {
          const st = await fsp.stat(full)
          if (st.mtimeMs > cutoff) continue
          const days = Math.round((Date.now() - st.mtimeMs) / 864e5)
          out.push(t(`dl:${e.name}`, e.name, full, { mode: 'self', detail: `${days} days old` }))
        } catch {}
      }
      return out
    }
  })
  cats.push({
    id: 'iphone-backups',
    name: 'iPhone & iPad backups',
    description: 'Local device backups made by iTunes or Apple Devices. Keep the newest one if you rely on it.',
    group: 'review',
    safety: 'review',
    defaultSelected: false,
    disposal: 'delete',
    resolve: async () => {
      const roots = [path.join(ROAMING, 'Apple Computer', 'MobileSync', 'Backup'), path.join(HOME, 'Apple', 'MobileSync', 'Backup')]
      const out: Target[] = []
      const { promises: fsp } = await import('node:fs')
      for (const root of roots) {
        for (const e of await readDir(root)) {
          if (!e.isDirectory()) continue
          const full = path.join(root, e.name)
          let label = `Backup ${e.name.slice(0, 8)}`
          let detail: string | undefined
          try {
            const plist = await fsp.readFile(path.join(full, 'Info.plist'), 'utf8')
            const name = /<key>Device Name<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1]
            const date = /<key>Last Backup Date<\/key>\s*<date>([^<]+)<\/date>/.exec(plist)?.[1]
            if (name) label = name
            if (date) detail = `Backed up ${new Date(date).toLocaleDateString()}`
          } catch {}
          out.push(t(`ib:${e.name}`, label, full, { mode: 'self', detail }))
        }
      }
      return out
    }
  })

  /* ---------- Deep clean ---------- */
  const SYS = (process.env.SystemDrive ?? 'C:') + '\\'
  cats.push(
    {
      id: 'deep-inetcache',
      name: 'Windows web cache',
      description: 'Cache used by Windows widgets, Office add-ins and older web views.',
      group: 'system',
      safety: 'safe',
      deep: true,
      resolve: async () => existing([t('inetcache', 'INetCache', path.join(LOCAL, 'Microsoft', 'Windows', 'INetCache'))])
    },
    {
      id: 'deep-store-caches',
      name: 'Store app caches',
      description: 'Web and temp caches inside every Microsoft Store app. App data and sign-ins are kept.',
      group: 'apps',
      safety: 'safe',
      deep: true,
      resolve: async () => {
        const root = path.join(LOCAL, 'Packages')
        const dirs: string[] = []
        for (const e of await readDir(root)) {
          if (!e.isDirectory()) continue
          for (const sub of ['AC\\INetCache', 'AC\\Temp', 'TempState']) dirs.push(path.join(root, e.name, sub))
        }
        const ok = await Promise.all(dirs.map(exists))
        const present = dirs.filter((_, i) => ok[i])
        return present.length ? [{ id: 'store', label: `${present.length} cache folders`, path: present[0], also: present.slice(1), mode: 'contents' as const }] : []
      }
    },
    {
      id: 'deep-creative',
      name: 'Media & runtime caches',
      description: 'Adobe media cache, Java cache and Unity cache. Rebuilt when you open a project.',
      group: 'apps',
      safety: 'safe',
      deep: true,
      processes: [
        { exe: 'adobe premiere pro.exe', name: 'Premiere Pro' },
        { exe: 'afterfx.exe', name: 'After Effects' },
        { exe: 'unity.exe', name: 'Unity' }
      ],
      resolve: async () =>
        existing([
          t('adobe-media', 'Adobe media cache files', path.join(ROAMING, 'Adobe', 'Common', 'Media Cache Files')),
          t('adobe-db', 'Adobe media cache database', path.join(ROAMING, 'Adobe', 'Common', 'Media Cache')),
          t('java', 'Java cache', path.join(LOCAL + 'Low', 'Sun', 'Java', 'Deployment', 'cache')),
          t('unity', 'Unity cache', path.join(LOCAL, 'Unity', 'cache'))
        ])
    },
    {
      id: 'deep-prefetch',
      name: 'Prefetch data',
      description: 'Launch-speed hints Windows rebuilds over the next few boots.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      deep: true,
      resolve: async () => existing([t('prefetch', 'Prefetch files', path.join(WINDIR, 'Prefetch'), { mode: 'files', match: /\.pf$/i })])
    },
    {
      id: 'deep-winlogs',
      name: 'All Windows logs',
      description: 'Every log under Windows\\Logs older than three days.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      deep: true,
      resolve: async () => existing([t('winlogs', 'Windows\\Logs', path.join(WINDIR, 'Logs'), { minAgeHours: 72 })])
    },
    {
      id: 'deep-eventlogs',
      name: 'Event logs',
      description: 'Windows event history. Only useful when troubleshooting a specific problem.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      deep: true,
      defaultSelected: false,
      disposal: 'special',
      resolve: async () => [],
      measure: async () => {
        const s = await sizeOf(path.join(WINDIR, 'System32', 'winevt', 'Logs'))
        return s.bytes ? { bytes: s.bytes, count: s.files, label: 'All event logs' } : null
      },
      run: async () => {
        const dir = path.join(WINDIR, 'System32', 'winevt', 'Logs')
        const before = (await sizeOf(dir)).bytes
        await ps('wevtutil el | ForEach-Object { wevtutil cl "$_" 2>$null }', 300_000)
        return Math.max(0, before - (await sizeOf(dir)).bytes)
      }
    },
    {
      id: 'deep-components',
      name: 'Windows component store',
      description: 'Superseded system components kept after updates, cleaned the way Windows does it (DISM). Can take several minutes.',
      group: 'system',
      safety: 'safe',
      requiresAdmin: true,
      deep: true,
      disposal: 'special',
      resolve: async () => [],
      measure: async () => {
        if (!(await isAdmin())) return { bytes: 1, count: 0, label: 'Exact size appears when Basefit runs as administrator' }
        const r = await run('dism.exe', ['/Online', '/Basefit-Image', '/AnalyzeComponentStore', '/English'], 300_000)
        const m = /Backups and Disabled Features\s*:\s*([\d.,]+)\s*(KB|MB|GB|TB)/i.exec(r.stdout)
        if (!m) return null
        const mult = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }[m[2].toUpperCase() as 'KB' | 'MB' | 'GB' | 'TB']
        const bytes = Math.round(parseFloat(m[1].replace(',', '.')) * mult)
        return bytes > 0 ? { bytes, count: 0, label: 'Superseded components (estimated by Windows)' } : null
      },
      run: async () => {
        const free = async () => {
          const s = await fsp.statfs(SYS)
          return s.bavail * s.bsize
        }
        const before = await free()
        await run('dism.exe', ['/Online', '/Basefit-Image', '/StartComponentBasefit', '/Quiet'], 3_600_000)
        return Math.max(0, (await free()) - before)
      }
    },
    {
      id: 'deep-windows-old',
      name: 'Previous Windows installation',
      description: 'Windows.old lets you roll back a major upgrade. Remove it once you are happy with the current version.',
      group: 'review',
      safety: 'review',
      requiresAdmin: true,
      deep: true,
      defaultSelected: false,
      disposal: 'special',
      resolve: async () => [],
      measure: async () => {
        const p = path.join(SYS, 'Windows.old')
        if (!(await exists(p))) return null
        const s = await sizeOf(p)
        return { bytes: s.bytes, count: s.files, label: 'Windows.old' }
      },
      run: async () => {
        const p = path.join(SYS, 'Windows.old')
        const before = (await sizeOf(p)).bytes
        // Windows.old is owned by TrustedInstaller: take ownership, grant Administrators, then remove.
        await run('takeown.exe', ['/F', p, '/R', '/A', '/D', 'Y'], 1_800_000)
        await run('icacls.exe', [p, '/grant', '*S-1-5-32-544:F', '/T', '/C', '/Q'], 1_800_000)
        await run('cmd.exe', ['/c', 'rd', '/s', '/q', p], 1_800_000)
        return Math.max(0, before - (await sizeOf(p)).bytes)
      }
    }
  )

  return cats
}
