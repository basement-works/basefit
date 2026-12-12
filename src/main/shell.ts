import { execFile } from 'node:child_process'

export interface ExecResult {
  code: number
  stdout: string
  stderr: string
}

export function run(file: string, args: string[], timeoutMs = 30_000): Promise<ExecResult> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout, stderr) => {
        const code = err ? (typeof (err as NodeJS.ErrnoException & { code?: unknown }).code === 'number' ? (err as unknown as { code: number }).code : 1) : 0
        resolve({ code, stdout: stdout ?? '', stderr: stderr ?? (err ? String(err.message) : '') })
      }
    )
  })
}

/** Runs a PowerShell snippet and returns stdout (UTF-8). */
export async function ps(script: string, timeoutMs = 30_000): Promise<string> {
  const wrapped = `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $ProgressPreference='SilentlyContinue'; ${script}`
  const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', wrapped], timeoutMs)
  return r.stdout
}

/** Runs PowerShell and parses JSON output; always returns an array. */
export async function psJson<T>(script: string, timeoutMs?: number): Promise<T[]> {
  const out = (await ps(`${script} | ConvertTo-Json -Depth 4 -Compress`, timeoutMs)).trim()
  if (!out) return []
  try {
    const parsed = JSON.parse(out)
    return Array.isArray(parsed) ? parsed : [parsed]
  } catch {
    return []
  }
}

let processCache: { at: number; names: Set<string> } | null = null

/** Lower-case executable names of running processes (cached briefly). */
export async function runningProcesses(fresh = false): Promise<Set<string>> {
  if (!fresh && processCache && Date.now() - processCache.at < 5000) return processCache.names
  const r = await run('tasklist.exe', ['/fo', 'csv', '/nh'])
  const names = new Set<string>()
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = /^"([^"]+)"/.exec(line)
    if (m) names.add(m[1].toLowerCase())
  }
  processCache = { at: Date.now(), names }
  return names
}

let adminCache: boolean | null = null
export async function isAdmin(): Promise<boolean> {
  if (adminCache !== null) return adminCache
  const r = await run('net.exe', ['session'], 5000)
  adminCache = r.code === 0
  return adminCache
}

/** Single-quote a value for PowerShell. */
export const psq = (s: string) => `'${s.replace(/'/g, "''")}'`

/**
 * Runs a PowerShell script with administrator rights. If Basefit is already elevated it
 * runs in-process; otherwise Windows shows one UAC prompt. Resolves ok:false if declined.
 * With wait:false it returns as soon as the elevated process has started.
 */
export async function runElevated(script: string, opts: { wait?: boolean; timeoutMs?: number } = {}): Promise<{ ok: boolean; output: string }> {
  const wait = opts.wait ?? true
  if (await isAdmin()) {
    if (!wait) {
      void ps(script, opts.timeoutMs ?? 3_600_000)
      return { ok: true, output: '' }
    }
    return { ok: true, output: await ps(script, opts.timeoutMs ?? 600_000) }
  }
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { randomUUID } = await import('node:crypto')
  const { promises: fsp } = await import('node:fs')
  const id = randomUUID()
  const file = join(tmpdir(), `basefit-${id}.ps1`)
  const out = join(tmpdir(), `basefit-${id}.out`)
  const body = `$ProgressPreference='SilentlyContinue'\r\n& {\r\n${script}\r\n} *>&1 | Out-File -Encoding utf8 -FilePath ${psq(out)}\r\n`
  await fsp.writeFile(file, '﻿' + body, 'utf8')
  const launcher =
    `try { Start-Process -FilePath 'powershell.exe' -Verb RunAs -WindowStyle Hidden ${wait ? '-Wait' : ''} ` +
    `-ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',${psq('"' + file + '"')} -ErrorAction Stop; 'started' } catch { 'declined' }`
  const r = await ps(launcher, opts.timeoutMs ?? 600_000)
  const ok = r.includes('started')
  let output = ''
  if (ok && wait) output = await fsp.readFile(out, 'utf8').catch(() => '')
  if (wait || !ok) {
    await fsp.rm(file, { force: true }).catch(() => {})
    await fsp.rm(out, { force: true }).catch(() => {})
  } else {
    // Leave the script for the elevated process; it lives in temp and is tiny.
  }
  return { ok, output }
}

/**
 * Permanently removes paths; anything Windows refuses is retried once with administrator rights.
 * Protected folders (guard.ts) are refused up front and never reach the elevated retry.
 */
export async function forceRemove(paths: string[], opts: { strict?: boolean } = {}): Promise<{ freed: number; failed: string[] }> {
  const { exists, removePaths, sizeOf } = await import('./fsutil')
  const { isDeletable } = await import('./guard')
  const r = await removePaths(paths, undefined, opts)
  // Re-check right before elevating: takeown/Remove-Item would follow a junction planted since.
  const retry = r.failed.filter((p) => isDeletable(p, opts))
  const refused = [...r.blocked, ...r.failed.filter((p) => !retry.includes(p))]
  if (!retry.length) return { freed: r.freed, failed: refused }
  const before = (await Promise.all(retry.map((p) => sizeOf(p)))).reduce((s, x) => s + x.bytes, 0)
  const list = retry.map(psq).join(',')
  const elevated = await runElevated(
    `foreach ($p in @(${list})) { if (Test-Path -LiteralPath $p) { takeown /F $p /R /A /D Y *> $null; icacls $p /grant '*S-1-5-32-544:F' /T /C /Q *> $null; Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue } }`
  )
  const after = await Promise.all(retry.map((p) => sizeOf(p)))
  // A path still on disk failed, even if it is now empty.
  const stillThere = await Promise.all(retry.map((p) => exists(p)))
  const left = retry.filter((_, i) => stillThere[i])
  return { freed: r.freed + (elevated.ok ? Math.max(0, before - after.reduce((s, x) => s + x.bytes, 0)) : 0), failed: [...left, ...refused] }
}
