import os from 'node:os'
import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { app } from 'electron'
import type { Drive, Settings } from '../shared/types'
import { setExcluded } from './guard'
import { psJson } from './shell'

interface RawDisk {
  DeviceID: string
  DriveType: number
  VolumeName: string | null
  FileSystem: string | null
  Size: number | null
  FreeSpace: number | null
  Usb?: boolean
}

export async function listDrives(): Promise<Drive[]> {
  const raw = await psJson<RawDisk>(
    `$usb=@(); try { $usb=@(Get-Disk -ErrorAction Stop | Where-Object BusType -eq 'USB' | Get-Partition | Where-Object DriveLetter | ForEach-Object { "$($_.DriveLetter):" }) } catch {}; ` +
      `Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,DriveType,VolumeName,FileSystem,Size,FreeSpace,@{n='Usb';e={$usb -contains $_.DeviceID}}`
  )
  return raw
    .filter((d) => d.Size && d.Size > 0)
    .map((d) => ({
      letter: d.DeviceID,
      label: d.VolumeName || (d.DriveType === 2 ? 'Removable drive' : d.DriveType === 4 ? 'Network drive' : 'Local disk'),
      fileSystem: d.FileSystem ?? '',
      total: d.Size ?? 0,
      free: d.FreeSpace ?? 0,
      kind: d.DriveType === 2 ? 'removable' : d.Usb ? 'usb' : d.DriveType === 3 ? 'fixed' : d.DriveType === 4 ? 'network' : 'other'
    }))
}

const DEFAULTS: Settings = {
  theme: 'system',
  downloadsAgeDays: 30,
  projectRoots: [],
  adbPath: '',
  deepClean: false,
  onboarded: false,
  watch: false,
  watchAsked: false,
  excluded: [],
  stats: { totalFreed: 0, cleans: 0, lastCleanAt: null }
}

const file = () => path.join(app.getPath('userData'), 'settings.json')
let current: Settings | null = null

async function defaultRoots(): Promise<string[]> {
  const home = os.homedir()
  const candidates = ['Projects', 'projects', 'Development', 'dev', 'code', 'Code', 'src', 'repos', 'source\\repos', 'Documents\\GitHub'].map((d) => path.join(home, d))
  for (const drive of 'CDEFGH')
    for (const d of ['Development', 'Projects', 'dev', 'code', 'repos', 'laragon\\www', 'xampp\\htdocs']) candidates.push(`${drive}:\\${d}`)
  const out: string[] = []
  for (const c of candidates) {
    try {
      if ((await fsp.stat(c)).isDirectory() && !out.some((o) => o.toLowerCase() === c.toLowerCase())) out.push(c)
    } catch {}
  }
  return out
}

export async function getSettings(): Promise<Settings> {
  if (current) return current
  try {
    const parsed = JSON.parse(await fsp.readFile(file(), 'utf8'))
    current = { ...DEFAULTS, ...parsed, stats: { ...DEFAULTS.stats, ...parsed.stats } }
    if (!current!.projectRoots?.length) current!.projectRoots = await defaultRoots()
  } catch {
    current = { ...DEFAULTS, projectRoots: await defaultRoots() }
  }
  setExcluded(current!.excluded)
  return current!
}

let saving: Promise<void> = Promise.resolve()

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const s = { ...(await getSettings()), ...patch }
  current = s
  setExcluded(s.excluded)
  // A full disk must not undo the choice for this session, or cut the saved file in half.
  saving = saving.then(async () => {
    const f = file()
    await fsp.mkdir(path.dirname(f), { recursive: true })
    await fsp.writeFile(f + '.tmp', JSON.stringify(s, null, 2))
    await fsp.rename(f + '.tmp', f)
  }).catch((e) => console.warn('[basefit] could not save settings:', e))
  await saving
  return s
}

export async function recordClean(freed: number) {
  const s = await getSettings()
  await saveSettings({ stats: { totalFreed: s.stats.totalFreed + freed, cleans: s.stats.cleans + 1, lastCleanAt: Date.now() } })
}
