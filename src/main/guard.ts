import { realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Last line of defence for every permanent delete. Whatever the UI or a scan hands us,
 * these folders (and anything that contains them) are never removed.
 */
const win = path.win32
const env = (k: string, fallback: string) => process.env[k] || fallback

const HOME = os.homedir()
const LOCAL = env('LOCALAPPDATA', win.join(HOME, 'AppData', 'Local'))
const ROAMING = env('APPDATA', win.join(HOME, 'AppData', 'Roaming'))
const WINDIR = env('SystemRoot', 'C:\\Windows')
const PF = env('ProgramFiles', 'C:\\Program Files')
const PF86 = env('ProgramFiles(x86)', 'C:\\Program Files (x86)')
const PROGRAMDATA = env('ProgramData', 'C:\\ProgramData')
const PUBLIC = env('PUBLIC', 'C:\\Users\\Public')

const key = (p: string) => win.resolve(p).replace(/[\\/]+$/, '').toLowerCase()

/** Removing one of these, or a folder above one of them, is refused. */
const EXACT = [
  WINDIR,
  PF,
  PF86,
  win.join(PF, 'Common Files'),
  win.join(PF86, 'Common Files'),
  win.join(PF, 'WindowsApps'),
  PROGRAMDATA,
  win.join(PROGRAMDATA, 'Microsoft'),
  win.join(PROGRAMDATA, 'Microsoft', 'Windows', 'Start Menu'),
  win.dirname(HOME),
  HOME,
  PUBLIC,
  win.join(HOME, 'AppData'),
  LOCAL,
  ROAMING,
  win.join(HOME, 'AppData', 'LocalLow'),
  win.join(LOCAL, 'Programs'),
  win.join(LOCAL, 'Packages'),
  win.join(LOCAL, 'Microsoft'),
  win.join(LOCAL, 'Temp'),
  win.join(ROAMING, 'Microsoft'),
  win.join(ROAMING, 'Microsoft', 'Windows', 'Start Menu'),
  ...['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos', 'OneDrive', 'Favorites', 'Contacts', 'Links', 'Saved Games', 'Searches'].map((f) =>
    win.join(HOME, f)
  ),
  process.env.OneDrive
].filter((p): p is string => !!p).map(key)

/** Nothing inside these is ever removed by Basefit. */
const SUBTREE = [
  win.join(WINDIR, 'System32'),
  win.join(WINDIR, 'SysWOW64'),
  win.join(WINDIR, 'WinSxS'),
  win.join(WINDIR, 'Boot'),
  win.join(WINDIR, 'Fonts'),
  win.join(PF, 'WindowsApps'),
  // Basefit's own install folder.
  win.dirname(process.execPath)
].map(key)

const under = (p: string, root: string) => p === root || p.startsWith(root + '\\')

function check(p: string, strict: boolean): string | null {
  if (!p || !win.isAbsolute(p)) return 'not an absolute path'
  const k = key(p)
  const parts = k.split('\\').filter(Boolean)
  if (parts.length < 2) return 'a drive or network root'
  if (/^\\\\[^\\]+\\[^\\]+$/.test(k)) return 'a network share root'
  if (parts.length === 2 && /^(system volume information|\$recycle\.bin|recovery|boot)$/i.test(parts[1])) return 'a system folder'
  if (/^[a-z]:\\(pagefile|hiberfil|swapfile)\.sys$/.test(k)) return 'a system file'
  for (const e of EXACT) if (under(e, k)) return 'a protected system or user folder'
  for (const s of SUBTREE) if (under(k, s)) return 'inside a protected system folder'
  if (strict && under(k, key(WINDIR))) return 'inside the Windows folder'
  return null
}

/**
 * Why `p` must not be deleted, or null when it may be. Links are resolved, so a junction
 * pointing at a protected folder is judged by its target too.
 * `strict` is for paths a person picked by hand: it also keeps everything under Windows.
 */
export function protectedReason(p: string, opts: { strict?: boolean } = {}): string | null {
  const strict = !!opts.strict
  const direct = check(p, strict)
  if (direct) return direct
  let real: string | undefined
  try {
    real = realpathSync.native(p)
  } catch {
    return null
  }
  return key(real) === key(p) ? null : check(real, strict)
}

export const isDeletable = (p: string, opts?: { strict?: boolean }) => protectedReason(p, opts) === null
