import path from 'node:path'
import { promises as fsp } from 'node:fs'
import type { DevDisk, DevSpace, ShrinkResult } from '../shared/types'
import { psJson, psq, run, runElevated } from './shell'

/**
 * WSL and Docker keep everything in virtual disks that grow but never shrink by themselves.
 * Nothing here starts WSL or Docker just to look.
 */
let known = new Map<string, DevDisk>()

export const stripPrefix = (p: string) => p.replace(/^\\\\\?\\/, '')

/** "1.52GB (80%)" → bytes. Docker prints decimal units. */
export function dockerBytes(s: string): number {
  const m = /^([\d.]+)\s*([kMGT]?B)/.exec(s.trim())
  return m ? Math.round(Number(m[1]) * 1000 ** ['B', 'kB', 'MB', 'GB', 'TB'].indexOf(m[2])) : 0
}

async function buildCache(): Promise<number> {
  const r = await run('docker.exe', ['system', 'df', '--format', '{{json .}}'], 6000)
  if (r.code !== 0) return 0
  for (const line of r.stdout.split(/\r?\n/)) {
    try {
      const row = JSON.parse(line) as { Type?: string; Reclaimable?: string }
      if (row.Type === 'Build Cache') return dockerBytes(row.Reclaimable ?? '')
    } catch {}
  }
  return 0
}

export async function devSpace(): Promise<DevSpace> {
  const [distros, cache] = await Promise.all([
    psJson<{ name: string; base: string; file: string | null }>(
      `Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss' -ErrorAction SilentlyContinue | Get-ItemProperty | Where-Object BasePath | Select-Object @{n='name';e={$_.DistributionName}},@{n='base';e={$_.BasePath}},@{n='file';e={$_.VhdFileName}}`
    ),
    buildCache()
  ])
  const candidates = distros.map((d) => ({ name: /^docker-desktop/.test(d.name) ? 'Docker' : d.name, kind: /^docker-desktop/.test(d.name) ? ('docker' as const) : ('wsl' as const), path: path.join(stripPrefix(d.base), d.file || 'ext4.vhdx') }))
  const docker = path.join(process.env.LOCALAPPDATA ?? '', 'Docker', 'wsl')
  for (const f of ['disk\\docker_data.vhdx', 'data\\ext4.vhdx']) candidates.push({ name: 'Docker', kind: 'docker', path: path.join(docker, f) })

  const disks = new Map<string, DevDisk>()
  for (const c of candidates) {
    const st = await fsp.stat(c.path).catch(() => null)
    if (st?.isFile()) disks.set(c.path.toLowerCase(), { ...c, bytes: st.size })
  }
  known = disks
  return { disks: [...disks.values()].sort((a, b) => b.bytes - a.bytes), buildCache: cache }
}

export async function clearBuildCache(): Promise<{ ok: boolean; freed: number }> {
  const before = await buildCache()
  const r = await run('docker.exe', ['builder', 'prune', '-af'], 600_000)
  return { ok: r.code === 0, freed: r.code === 0 ? Math.max(0, before - (await buildCache())) : 0 }
}

/** diskpart stops at the first error, so letting go of the disk is its own run. */
export function shrinkScript(file: string): string {
  const dp = (lines: string[]) => `@(${lines.map(psq).join(',')}) | Set-Content -LiteralPath $f -Encoding Oem; diskpart /s $f`
  const select = `select vdisk file="${file}"`
  return [
    `if (Get-Command docker -ErrorAction SilentlyContinue) { docker desktop stop *> $null }`,
    `wsl.exe --shutdown *> $null`,
    `Start-Sleep -Seconds 3`,
    `$f = Join-Path $env:TEMP 'basefit-shrink.txt'`,
    dp([select, 'attach vdisk readonly', 'compact vdisk']),
    `$code = $LASTEXITCODE`,
    dp([select, 'detach vdisk']),
    `Remove-Item -LiteralPath $f -Force`,
    `"BASEFIT_EXIT:$code"`
  ].join('\r\n')
}

export async function shrinkDisk(file: string): Promise<ShrinkResult> {
  const disk = known.get(file.toLowerCase())
  if (!disk) return { state: 'failed', freed: 0 }
  const r = await runElevated(shrinkScript(disk.path), { timeoutMs: 3_600_000 })
  if (!r.ok) return { state: 'declined', freed: 0 }
  const after = (await fsp.stat(disk.path).catch(() => null))?.size ?? disk.bytes
  const freed = Math.max(0, disk.bytes - after)
  known.set(file.toLowerCase(), { ...disk, bytes: after })
  return { state: /BASEFIT_EXIT:0\b/.test(r.output) ? 'done' : 'failed', freed }
}
