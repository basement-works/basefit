import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isDeletable, protectedReason } from '../src/main/guard'

// Nothing here deletes a real folder: the guard only answers questions. Links and
// throwaway files live in this suite's own temp folder.
const HOME = os.homedir()
const WINDIR = process.env.SystemRoot!
const SYS = WINDIR.slice(0, 2)
const LOCAL = process.env.LOCALAPPDATA!
const PF = process.env.ProgramFiles!
const USERS = path.dirname(HOME)

const refused = (p: string, strict = false) => expect(protectedReason(p, { strict }), p).not.toBeNull()
const allowed = (p: string, strict = false) => expect(protectedReason(p, { strict }), p).toBeNull()

let tmp: string
beforeAll(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'basefit-guard-'))
})
// rmSync removes links themselves and never follows them.
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

describe('refuses', () => {
  it('empty and relative paths', () => {
    for (const p of ['', '.', '..', 'node_modules', '.\\x\\y', 'C:', 'C:foo\\bar']) refused(p)
  })

  it('drive and network roots', () => {
    for (const p of [`${SYS}\\`, `${SYS}/`, 'Z:\\', '\\\\server\\share', '\\\\server\\share\\']) refused(p)
  })

  it('Windows, program and user folders', () => {
    for (const p of [
      WINDIR,
      PF,
      process.env['ProgramFiles(x86)']!,
      process.env.ProgramData!,
      USERS,
      HOME,
      path.join(HOME, 'AppData'),
      LOCAL,
      process.env.APPDATA!,
      path.join(LOCAL, 'Temp'),
      path.join(LOCAL, 'Programs'),
      ...['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos'].map((f) => path.join(HOME, f))
    ])
      refused(p)
  })

  it('other people’s profiles', () => {
    for (const n of ['Public', 'Default', 'SomeoneElse']) refused(path.join(USERS, n))
  })

  it('everything inside core Windows folders', () => {
    for (const p of ['System32', 'System32\\drivers\\etc\\hosts', 'SysWOW64\\x.dll', 'WinSxS\\x', 'Fonts\\arial.ttf']) refused(path.join(WINDIR, p))
  })

  it('boot, recovery and paging files', () => {
    for (const p of ['Boot', 'Boot\\BCD', 'Recovery', 'Recovery\\WindowsRE\\Winre.wim', 'EFI\\Microsoft', 'bootmgr', 'pagefile.sys', 'hiberfil.sys', 'swapfile.sys', '$Recycle.Bin', 'System Volume Information', 'System Volume Information\\x'])
      refused(`${SYS}\\${p}`)
    refused('E:\\System Volume Information\\tracking.log')
  })

  it('Basefit’s own folder, what is in it, and the folders above it', () => {
    const own = path.dirname(process.execPath)
    refused(own)
    refused(process.execPath)
    if (path.dirname(own) !== path.parse(own).root) refused(path.dirname(own))
  })

  it('protected folders however they are spelled', () => {
    const sys32 = path.join(WINDIR, 'System32')
    for (const p of [
      WINDIR.toUpperCase(),
      WINDIR.toLowerCase(),
      WINDIR + '\\',
      WINDIR + '\\\\',
      WINDIR.replaceAll('\\', '/'),
      path.join(WINDIR, 'Temp') + '\\..',
      `${LOCAL}\\Temp\\..\\..\\..`,
      // Win32 drops trailing dots and spaces, so these all open the real folder.
      WINDIR + '.',
      WINDIR + ' ',
      `${WINDIR}.\\System32`,
      `\\\\?\\${WINDIR}`,
      `\\\\.\\${WINDIR}`,
      `\\\\?\\${sys32}\\missing.dll`,
      `\\\\localhost\\${SYS[0]}$\\Windows`,
      `\\\\127.0.0.1\\${SYS[0]}$\\Windows\\System32`,
      `\\\\${os.hostname()}\\${SYS[0]}$`,
      `\\\\?\\UNC\\localhost\\${SYS[0]}$\\Users`,
      '\\\\localhost\\ADMIN$\\System32',
      `${WINDIR}::$INDEX_ALLOCATION`,
      '\\\\?\\GLOBALROOT\\Device\\HarddiskVolume1\\Windows'
    ])
      refused(p)
  })

  it('junctions that lead to a protected folder', () => {
    const link = path.join(tmp, 'to-windows')
    symlinkSync(WINDIR, link, 'junction')
    refused(link)
    refused(path.join(link, 'System32'))
    // The last part does not exist, but the folder it is in is still System32.
    refused(path.join(link, 'System32', 'basefit-missing.dll'))
    const home = path.join(tmp, 'to-home')
    symlinkSync(HOME, home, 'junction')
    refused(path.join(home, 'Documents'))
  })

  it('a link whose target cannot be resolved', () => {
    const a = path.join(tmp, 'loop-a')
    const b = path.join(tmp, 'loop-b')
    symlinkSync(b, a, 'junction')
    symlinkSync(a, b, 'junction')
    refused(a)
  })
})

describe('strict mode', () => {
  it('keeps all of Windows, while cleanup targets stay allowed otherwise', () => {
    for (const p of ['Temp', 'SoftwareDistribution\\Download', 'Logs\\CBS\\CBS.log', 'Prefetch\\X.pf']) {
      refused(path.join(WINDIR, p), true)
      allowed(path.join(WINDIR, p))
    }
  })
  it('does not reach folders that only look like Windows', () => {
    allowed(`${SYS}\\Windows.old`, true)
    allowed(`${SYS}\\WindowsApps-backup`, true)
  })
})

describe('allows', () => {
  it('ordinary junk and project folders', () => {
    for (const p of [
      path.join(LOCAL, 'Temp', 'abc.tmp'),
      path.join(LOCAL, 'SomeApp', 'Cache'),
      path.join(LOCAL, 'Programs', 'SomeApp'),
      path.join(HOME, 'Downloads', 'setup.exe'),
      path.join(HOME, 'Documents', 'project', 'node_modules'),
      path.join(PF, 'SomeApp'),
      'E:\\stuff',
      'E:\\$RECYCLE.BIN\\S-1-5-21-1\\$Rabc.txt',
      'E:\\Recovery\\photos'
    ]) {
      allowed(p)
      expect(isDeletable(p)).toBe(true)
    }
  })
  it('real files, and links that lead somewhere harmless', () => {
    const dir = path.join(tmp, 'plain')
    mkdirSync(dir)
    writeFileSync(path.join(dir, 'a.txt'), 'x')
    symlinkSync(dir, path.join(tmp, 'harmless'), 'junction')
    allowed(dir)
    allowed(path.join(dir, 'a.txt'))
    allowed(path.join(tmp, 'harmless'))
    const gone = path.join(tmp, 'dangling')
    symlinkSync(path.join(tmp, 'nowhere'), gone, 'junction')
    allowed(gone)
  })
})
