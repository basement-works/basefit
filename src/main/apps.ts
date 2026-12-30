import os from 'node:os'
import path from 'node:path'

import { promises as fsp } from 'node:fs'
import { spawn } from 'node:child_process'
import { app } from 'electron'
import type { AppDetail, AppFolder, InstalledApp } from '../shared/types'
import { exists, readDir, removePaths, sizeOf } from './fsutil'
import { isDeletable } from './guard'
import { forceRemove, ps, psJson, psq, runElevated } from './shell'

const HOME = os.homedir()
const LOCAL = process.env.LOCALAPPDATA ?? path.join(HOME, 'AppData', 'Local')
const ROAMING = process.env.APPDATA ?? path.join(HOME, 'AppData', 'Roaming')
const LOCALLOW = path.join(HOME, 'AppData', 'LocalLow')
const PROGRAMDATA = process.env.ProgramData ?? 'C:\\ProgramData'

interface Win32Raw {
  Key: string
  DisplayName: string
  DisplayVersion: string | null
  Publisher: string | null
  InstallDate: string | null
  EstimatedSize: number | null
  UninstallString: string | null
  QuietUninstallString: string | null
  InstallLocation: string | null
  DisplayIcon: string | null
}

interface AppxRaw {
  Name: string
  PackageFullName: string
  PackageFamilyName: string
  Version: string
  Publisher: string
  InstallLocation: string | null
  Friendly: string | null
}

/** Everything we need to act on an app later, keyed by id. */
const registry = new Map<string, { app: InstalledApp; uninstall?: string; key?: string; family?: string; fullName?: string }>()

const CACHE_NAME = /^(cache|caches|cache2|code cache|gpucache|dawncache|dawngraphitecache|dawnwebgpucache|grshadercache|shadercache|logs?|temp|tmp|crashpad|crash reports|crashdumps|inetcache|tempstate|cacheddata|cachedextensionvsixs|htmlcache|webcache)$/i

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)|\bv?\d+(\.\d+)+\b|x64|x86|64-bit|32-bit|\b(version|setup|for windows|desktop)\b/g, '').replace(/[^a-z0-9]/g, '')

function parseDate(s: string | null): number | null {
  if (!s || !/^\d{8}$/.test(s)) return null
  return new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)).getTime()
}

function iconFrom(displayIcon: string | null, _location: string | null): string | undefined {
  if (displayIcon) {
    const p = displayIcon.replace(/^"|"?,\s*-?\d+$|"$/g, '').trim()
    if (/\.(exe|ico|dll)$/i.test(p)) return p
  }
  return undefined
}

export async function listPcApps(): Promise<InstalledApp[]> {
  const [win32, appx] = await Promise.all([
    psJson<Win32Raw>(
      `$p='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; ` +
        `Get-ItemProperty $p -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.SystemComponent -ne 1 -and -not $_.ParentKeyName -and $_.ReleaseType -notmatch 'Update|Hotfix' } | ` +
        `Select-Object @{n='Key';e={$_.PSPath -replace '^.*?::',''}},DisplayName,DisplayVersion,Publisher,InstallDate,EstimatedSize,UninstallString,QuietUninstallString,InstallLocation,DisplayIcon`,
      60_000
    ),
    psJson<AppxRaw>(
      `$names=@{}; try { Get-StartApps | ForEach-Object { if ($_.AppID -match '^(.+?)!') { if (-not $names[$matches[1]]) { $names[$matches[1]]=$_.Name } } } } catch {}; ` +
        `Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.SignatureKind -ne 'System' -and -not $_.IsResourcePackage } | ` +
        `Select-Object Name,PackageFullName,PackageFamilyName,@{n='Version';e={$_.Version.ToString()}},Publisher,InstallLocation,@{n='Friendly';e={$names[$_.PackageFamilyName]}}`,
      60_000
    )
  ])

  registry.clear()
  const out: InstalledApp[] = []
  const seen = new Set<string>()
  for (const r of win32) {
    const dedupe = norm(r.DisplayName) + (r.DisplayVersion ?? '')
    if (seen.has(dedupe)) continue
    seen.add(dedupe)
    const a: InstalledApp = {
      id: `win32:${r.Key}`,
      name: r.DisplayName.trim(),
      publisher: (r.Publisher ?? '').trim(),
      version: r.DisplayVersion ?? '',
      size: (r.EstimatedSize ?? 0) * 1024,
      installedAt: parseDate(r.InstallDate),
      source: 'win32',
      location: r.InstallLocation?.replace(/"/g, '') || undefined,
      iconPath: iconFrom(r.DisplayIcon, r.InstallLocation),
      canUninstall: !!(r.UninstallString || r.QuietUninstallString)
    }
    out.push(a)
    registry.set(a.id, { app: a, uninstall: r.UninstallString ?? r.QuietUninstallString ?? undefined, key: r.Key })
  }
  for (const r of appx) {
    // Store packages without a Start menu entry are almost always plumbing (codecs, extensions).
    if (!r.Friendly) continue
    const a: InstalledApp = {
      id: `store:${r.PackageFullName}`,
      name: r.Friendly,
      publisher: (/CN=([^,]+)/.exec(r.Publisher)?.[1] ?? '').replace(/"/g, '').replace(/^[0-9A-F-]{30,}$/i, ''),
      version: r.Version,
      size: 0,
      installedAt: null,
      source: 'store',
      location: r.InstallLocation ?? undefined,
      canUninstall: true
    }
    out.push(a)
    registry.set(a.id, { app: a, family: r.PackageFamilyName, fullName: r.PackageFullName })
  }
  await Promise.all(out.map(fillIcon))
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** Best-effort icon source when the registry doesn't name one. */
async function fillIcon(a: InstalledApp) {
  if (a.iconPath || !a.location) return
  try {
    if (a.source === 'store') {
      const manifest = await fsp.readFile(path.join(a.location, 'AppxManifest.xml'), 'utf8')
      const logo = /<Logo>([^<]+)<\/Logo>/.exec(manifest)?.[1]
      if (!logo) return
      const dir = path.join(a.location, path.dirname(logo))
      const base = path.basename(logo, path.extname(logo)).toLowerCase()
      const files = (await readDir(dir)).map((e) => e.name).filter((n) => n.toLowerCase().startsWith(base) && n.toLowerCase().endsWith('.png'))
      const pick = files.find((n) => /scale-200/i.test(n)) ?? files.find((n) => /scale-100/i.test(n)) ?? files[0]
      if (pick) a.iconPath = path.join(dir, pick)
    } else {
      const exes = (await readDir(a.location)).filter((e) => e.isFile() && /\.exe$/i.test(e.name) && !/^(unins|uninst|update|setup)/i.test(e.name))
      const want = norm(a.name)
      const pick = exes.find((e) => want.startsWith(norm(e.name.replace(/\.exe$/i, '')))) ?? exes[0]
      if (pick) a.iconPath = path.join(a.location, pick.name)
    }
  } catch {}
}

const iconCache = new Map<string, string | null>()
export async function appIcon(p: string): Promise<string | null> {
  if (iconCache.has(p)) return iconCache.get(p)!
  let url: string | null = null
  try {
    if (/\.png$/i.test(p)) url = `data:image/png;base64,${(await fsp.readFile(p)).toString('base64')}`
    else if (await exists(p)) {
      const img = await app.getFileIcon(p, { size: 'large' })
      url = img.isEmpty() ? null : img.toDataURL()
    }
  } catch {}
  iconCache.set(p, url)
  return url
}


const HIRES_PS = `Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class BasefitIcons {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, IntPtr[] icons, int[] ids, uint count, uint flags);
  [DllImport("user32.dll")]
  public static extern bool DestroyIcon(IntPtr h);
}
'@
foreach ($p in $input) {
  try {
    $h = New-Object IntPtr[] 1; $ids = New-Object int[] 1
    $n = [BasefitIcons]::PrivateExtractIcons($p, 0, 96, 96, $h, $ids, 1, 0)
    if ($n -gt 0 -and $h[0] -ne [IntPtr]::Zero) {
      $bmp = ([System.Drawing.Icon]::FromHandle($h[0])).ToBitmap()
      $ms = New-Object IO.MemoryStream
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      [Console]::Out.WriteLine($p + '|' + [Convert]::ToBase64String($ms.ToArray()))
      [void][BasefitIcons]::DestroyIcon($h[0])
    }
  } catch {}
}`

/**
 * Sharp 96px icons for many files in one PowerShell process (Electron's own API tops out at 32px
 * on Windows, which looks soft on high-DPI screens). Falls back to Electron per file.
 */
export async function appIcons(paths: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {}
  const todo: string[] = []
  for (const p of paths) {
    if (iconCache.has(p)) out[p] = iconCache.get(p)!
    else if (/\.png$/i.test(p)) out[p] = await appIcon(p)
    else todo.push(p)
  }
  if (todo.length) {
    const r = await new Promise<string>((resolve) => {
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $input | ForEach-Object { $_ } | & { ${HIRES_PS} }`], { windowsHide: true })
      let buf = ''
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (d) => (buf += d))
      child.on('close', () => resolve(buf))
      child.on('error', () => resolve(''))
      child.stdin.end(todo.join('\n') + '\n')
      setTimeout(() => child.kill(), 60_000)
    })
    for (const line of r.split(/\r?\n/)) {
      const i = line.lastIndexOf('|')
      if (i <= 0) continue
      const p = line.slice(0, i)
      const url = `data:image/png;base64,${line.slice(i + 1).trim()}`
      iconCache.set(p, url)
      out[p] = url
    }
    for (const p of todo) if (!(p in out)) out[p] = await appIcon(p)
  }
  return out
}
/* ---------- Finding an app's data on disk ---------- */

async function cacheDirsWithin(root: string, depth = 0, out: string[] = []): Promise<string[]> {
  if (depth > 4) return out
  for (const e of await readDir(root)) {
    if (!e.isDirectory() || e.isSymbolicLink()) continue
    const full = path.join(root, e.name)
    if (CACHE_NAME.test(e.name)) out.push(full)
    else await cacheDirsWithin(full, depth + 1, out)
  }
  return out
}

async function dataFoldersFor(id: string): Promise<{ data: string[]; install?: string }> {
  const entry = registry.get(id)
  if (!entry) return { data: [] }
  const a = entry.app
  if (entry.family) {
    const p = path.join(LOCAL, 'Packages', entry.family)
    return { data: (await exists(p)) ? [p] : [] }
  }
  const names = new Set<string>()
  const add = (s?: string) => s && norm(s).length >= 3 && names.add(norm(s))
  add(a.name)
  add(a.name.split(/\s+/)[0])
  if (a.location) add(path.basename(a.location.replace(/[\\/]+$/, '')))
  if (a.iconPath) add(path.basename(a.iconPath, path.extname(a.iconPath)))
  const pub = a.publisher ? norm(a.publisher.split(/[,.]|\s(inc|llc|ltd|corp|corporation|gmbh)\b/i)[0]) : ''

  const data: string[] = []
  for (const base of [LOCAL, ROAMING, LOCALLOW, PROGRAMDATA]) {
    for (const e of await readDir(base)) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue
      const n = norm(e.name)
      const full = path.join(base, e.name)
      if (n === 'programs' || n === 'packages' || n === 'microsoft' || n === 'temp') continue
      if (names.has(n)) data.push(full)
      else if (pub && n === pub) {
        for (const c of await readDir(full)) if (c.isDirectory() && names.has(norm(c.name))) data.push(path.join(full, c.name))
      }
    }
  }
  const install = a.location && (await exists(a.location)) ? a.location : undefined
  return { data: data.filter((d) => !install || !d.toLowerCase().startsWith(install.toLowerCase())), install }
}

export async function appDetail(id: string): Promise<AppDetail> {
  const { data, install } = await dataFoldersFor(id)
  const folders: AppFolder[] = []
  for (const d of data) folders.push({ path: d, bytes: (await sizeOf(d)).bytes, kind: 'data' })
  const caches = (await Promise.all(data.map((d) => cacheDirsWithin(d)))).flat()
  for (const c of caches) folders.push({ path: c, bytes: (await sizeOf(c)).bytes, kind: 'cache' })
  if (install) {
    const s = (await sizeOf(install)).bytes
    folders.push({ path: install, bytes: s, kind: 'install' })
    const entry = registry.get(id)
    if (entry && s > entry.app.size) entry.app.size = s
  }
  return {
    id,
    folders: folders.filter((f) => f.bytes > 0).sort((a, b) => b.bytes - a.bytes),
    cacheBytes: folders.filter((f) => f.kind === 'cache').reduce((s, f) => s + f.bytes, 0),
    dataBytes: folders.filter((f) => f.kind === 'data').reduce((s, f) => s + f.bytes, 0)
  }
}

export async function clearAppCache(id: string) {
  const { data } = await dataFoldersFor(id)
  const caches = (await Promise.all(data.map((d) => cacheDirsWithin(d)))).flat()
  // Empty the cache folders rather than deleting them, so apps don't trip over a missing directory.
  const children = (await Promise.all(caches.map(async (c) => (await readDir(c)).map((e) => path.join(c, e.name))))).flat()
  return removePaths(children)
}

/* ---------- Uninstall ---------- */

/** Folders we must never delete wholesale, even if an uninstall entry points at them. */
export function safeInstallDir(p: string | undefined): string | undefined {
  if (!p) return undefined
  const full = path.resolve(p.replace(/"/g, '').replace(/[\\/]+$/, ''))
  const parts = full.split(/[\\/]/).filter(Boolean)
  // Need at least drive + parent + app folder, e.g. C:\Program Files\App.
  if (parts.length < 3) return undefined
  const lower = full.toLowerCase()
  const winDir = (process.env.SystemRoot ?? 'C:\\Windows').toLowerCase()
  const blocked = [
    winDir,
    process.env.ProgramFiles ?? 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
    PROGRAMDATA,
    HOME,
    path.dirname(HOME),
    LOCAL,
    ROAMING,
    LOCALLOW,
    path.join(LOCAL, 'Programs'),
    path.join(HOME, 'Desktop'),
    path.join(HOME, 'Documents'),
    path.join(HOME, 'Downloads')
  ].map((b) => b.toLowerCase())
  if (blocked.includes(lower)) return undefined
  if (lower.startsWith(winDir + '\\')) return undefined
  if (/\\(common files|windowsapps|microsoft|microsoft shared)$/i.test(lower)) return undefined
  // Force remove deletes this folder from an elevated script, so the guard has its say here.
  if (!isDeletable(full, { strict: true })) return undefined
  return full
}

function installDirOf(entry: { app: InstalledApp; uninstall?: string }): string | undefined {
  const fromCmd = entry.uninstall?.match(/^"?([a-z]:\\[^"]+?\.exe)/i)?.[1]
  const candidates = [entry.app.location, entry.app.iconPath && path.dirname(entry.app.iconPath), fromCmd && !/msiexec/i.test(fromCmd) ? path.dirname(fromCmd) : undefined]
  for (const c of candidates) {
    const safe = safeInstallDir(c ?? undefined)
    if (safe) return safe
  }
  return undefined
}

/**
 * Runs the app's own uninstaller with administrator rights (one UAC prompt),
 * so installers that need elevation don't silently fail.
 */
export async function uninstall(id: string): Promise<{ started: boolean; message?: string }> {
  const entry = registry.get(id)
  if (!entry) return { started: false, message: 'App not found. Refresh the list.' }
  if (entry.fullName) {
    const r = await runElevated(
      `try { Get-AppxPackage -AllUsers | Where-Object PackageFullName -eq ${psq(entry.fullName)} | Remove-AppxPackage -AllUsers -ErrorAction Stop; 'ok' } catch { try { Remove-AppxPackage -Package ${psq(entry.fullName)} -ErrorAction Stop; 'ok' } catch { $_.Exception.Message } }`,
      { timeoutMs: 300_000 }
    )
    if (!r.ok) return { started: false, message: 'Administrator permission was declined.' }
    const ok = /\bok\b/.test(r.output)
    return { started: ok, message: ok ? undefined : r.output.trim() || 'Windows refused to remove this app.' }
  }
  let cmd = entry.uninstall
  if (!cmd) return { started: false, message: 'This app has no uninstaller. Use Force remove instead.' }
  // MsiExec /I opens the "modify" dialog; /X is the uninstall.
  cmd = cmd.replace(/MsiExec\.exe\s+\/I\s*(\{[^}]+\})/i, 'MsiExec.exe /X$1')
  const r = await runElevated(`Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', ${psq(cmd)} -WindowStyle Hidden`, { wait: false })
  if (!r.ok) return { started: false, message: 'Administrator permission was declined.' }
  return { started: true }
}

/**
 * For apps whose uninstaller is broken or missing: with administrator rights, stop the app,
 * run a silent MSI removal when possible, delete its install folder, its uninstall entry
 * and its shortcuts.
 */
export async function forceUninstall(id: string): Promise<{ ok: boolean; message?: string }> {
  const entry = registry.get(id)
  if (!entry) return { ok: false, message: 'App not found. Refresh the list.' }
  if (entry.fullName) {
    const r = await uninstall(id)
    return { ok: r.started, message: r.message }
  }
  const dir = installDirOf(entry)
  const guid = /(\{[0-9A-F-]{36}\})/i.exec(entry.key ?? '')?.[1] ?? /(\{[0-9A-F-]{36}\})/i.exec(entry.uninstall ?? '')?.[1]
  const lines = [
    `$ErrorActionPreference = 'SilentlyContinue'`,
    dir ? `$dir = ${psq(dir)}` : `$dir = $null`,
    `if ($dir) { Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($dir, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force }`,
    guid ? `Start-Process msiexec.exe -ArgumentList '/x', ${psq(guid)}, '/qn', '/norestart' -Wait` : '',
    `if ($dir -and (Test-Path -LiteralPath $dir)) { takeown /F $dir /R /A /D Y *> $null; icacls $dir /grant '*S-1-5-32-544:F' /T /C /Q *> $null; Remove-Item -LiteralPath $dir -Recurse -Force }`,
    entry.key ? `Remove-Item -LiteralPath ${psq('Registry::' + entry.key)} -Recurse -Force` : '',
    `if ($dir) { $sh = New-Object -ComObject WScript.Shell; foreach ($root in @(${[path.join(PROGRAMDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(ROAMING, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(process.env.PUBLIC ?? 'C:\\Users\\Public', 'Desktop'), path.join(HOME, 'Desktop')].map(psq).join(', ')})) { Get-ChildItem -LiteralPath $root -Recurse -Filter *.lnk | Where-Object { $sh.CreateShortcut($_.FullName).TargetPath -like "$dir*" } | Remove-Item -Force } }`,
    `'done'`
  ]
  const r = await runElevated(lines.filter(Boolean).join('\r\n'), { timeoutMs: 900_000 })
  if (!r.ok) return { ok: false, message: 'Administrator permission was declined.' }
  return { ok: true }
}

/** True once the app no longer appears in Windows' installed list. */
export async function isGone(id: string): Promise<boolean> {
  const entry = registry.get(id)
  if (!entry) return true
  if (entry.fullName) {
    const out = await ps(`if (Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object PackageFullName -eq '${entry.fullName}') { 'yes' } else { 'no' }`)
    return out.trim() === 'no'
  }
  const out = await ps(`if (Test-Path -LiteralPath 'Registry::${entry.key?.replace(/'/g, "''")}') { 'yes' } else { 'no' }`)
  return out.trim() === 'no'
}

/** Leftover folders offered to the user since the last uninstall; only these may be removed. */
const offeredLeftovers = new Set<string>()

export async function leftovers(id: string): Promise<AppFolder[]> {
  const { data, install: rawInstall } = await dataFoldersFor(id)
  // InstallLocation comes from the app's own registry entry and can be wrong (e.g. "C:\\" or
  // "C:\\Program Files"): only offer it when it is a real, app-specific folder.
  const install = safeInstallDir(rawInstall)
  const out: AppFolder[] = []
  offeredLeftovers.clear()
  for (const d of [...data, ...(install ? [install] : [])]) {
    const s = (await sizeOf(d)).bytes
    if (s > 0 || (await exists(d))) {
      out.push({ path: d, bytes: s, kind: d === install ? 'install' : 'data' })
      offeredLeftovers.add(d.toLowerCase())
    }
  }
  return out
}

export async function removeLeftovers(paths: string[]) {
  const allowed = paths.filter((p) => offeredLeftovers.has(p.toLowerCase()))
  const r = await forceRemove(allowed)
  offeredLeftovers.clear()
  return { freed: r.freed, failed: r.failed.length + (paths.length - allowed.length) }
}

export async function resetStoreApp(id: string) {
  const entry = registry.get(id)
  if (!entry?.fullName) return { ok: false, message: 'Only Store apps can be reset.' }
  const out = await ps(`try { Get-AppxPackage | Where-Object PackageFullName -eq '${entry.fullName}' | Reset-AppxPackage -ErrorAction Stop; 'ok' } catch { $_.Exception.Message }`, 120_000)
  return { ok: out.trim() === 'ok', message: out.trim() }
}

