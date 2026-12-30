import { lstatSync, realpathSync } from 'node:fs'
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

const HOST = os.hostname().toLowerCase()

/**
 * One spelling per place, for comparing: no `\\?\` prefix, this PC's own admin shares
 * (`\\localhost\C$`) as drives, no `..`, and none of the trailing dots and spaces Win32 ignores.
 */
function plain(p: string): string {
  const s = p
    .replace(/\//g, '\\')
    .replace(/^\\\\[?.]\\UNC\\/i, '\\\\')
    .replace(/^\\\\[?.]\\/, '')
    .replace(/^\\\\([^\\]+)\\(?:([a-z])|admin)\$(?=\\|$)/i, (all, host: string, drive?: string) =>
      host === '.' || /^(localhost|127(\.\d+){3}|--1\.ipv6-literal\.net)$/i.test(host) || host.toLowerCase() === HOST ? (drive ? `${drive}:\\` : WINDIR) : all
    )
  if (!win.isAbsolute(s)) return s
  const full = win.resolve(s)
  const parts = full.split('\\').map((x) => x.replace(/[. ]+$/, '')).filter(Boolean)
  return (full.startsWith('\\\\') ? '\\\\' : '') + parts.join('\\')
}

const key = (p: string) => plain(p).toLowerCase()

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

/** Everyone's profile folder sits directly in here (unless home is somewhere unusual). */
const USERS = key(win.dirname(HOME))

/** Nothing inside these is ever removed by Basefit, nor a folder above one of them. */
const SUBTREE = [
  win.join(WINDIR, 'System32'),
  win.join(WINDIR, 'SysWOW64'),
  win.join(WINDIR, 'WinSxS'),
  win.join(WINDIR, 'Boot'),
  win.join(WINDIR, 'Fonts'),
  ...['Boot', 'EFI', 'Recovery', 'bootmgr', 'BOOTNXT'].map((f) => win.join(win.parse(WINDIR).root, f)),
  win.join(PF, 'WindowsApps'),
  // Basefit's own install folder.
  win.dirname(process.execPath)
].map(key)

const under = (p: string, root: string) => p === root || p.startsWith(root + '\\')

let excluded: string[] = []
/** Folders the person told Basefit to leave alone (Settings). Kept here so every delete honours them. */
export function setExcluded(paths: string[]) {
  excluded = paths.map(key)
}
/** Inside an excluded folder, or a folder that holds one. */
const touchesExcluded = (k: string) => excluded.some((x) => under(k, x) || under(x, k))
/** Inside an excluded folder, so scans can walk past it. */
export const isExcluded = (p: string) => excluded.length > 0 && excluded.some((x) => under(key(p), x))

function check(p: string, strict: boolean): string | null {
  const k = p && key(p)
  if (!k || !/^([a-z]:(\\|$)|\\\\)/.test(k)) return 'not an absolute path'
  if (k.indexOf(':', 2) !== -1) return 'not a plain file or folder'
  const parts = k.split('\\').filter(Boolean)
  if (parts.length < 2) return 'a drive or network root'
  if (/^\\\\[^\\]+\\[^\\]+$/.test(k)) return 'a network share root'
  if (parts[1] === 'system volume information') return 'a system folder'
  if (parts.length === 2 && /^(\$recycle\.bin|recovery|boot)$/i.test(parts[1])) return 'a system folder'
  if (/^[a-z]:\\(pagefile|hiberfil|swapfile)\.sys$/.test(k)) return 'a system file'
  for (const e of EXACT) if (under(e, k)) return 'a protected system or user folder'
  for (const s of SUBTREE) if (under(k, s) || under(s, k)) return 'a protected system folder'
  if (USERS.includes('\\') && win.dirname(k) === USERS) return 'a user profile'
  if (touchesExcluded(k)) return 'a folder you excluded'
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
  // When the path itself can't be resolved (missing or locked), judge it by its nearest folder that can.
  let rest = ''
  for (let at = win.resolve(p); ; ) {
    try {
      const real = win.join(realpathSync.native(at), rest)
      return key(real) === key(p) ? null : check(real, strict)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && isLink(at)) return 'a link that can’t be resolved'
    }
    const up = win.dirname(at)
    if (up === at) return null
    rest = win.join(win.basename(at), rest)
    at = up
  }
}

function isLink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}

export const isDeletable = (p: string, opts?: { strict?: boolean }) => protectedReason(p, opts) === null
