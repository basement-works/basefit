import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false, getVersion: () => '0.0.0' }, nativeImage: {}, shell: {} }))

import { safeInstallDir } from '../src/main/apps'
import { cleanDrive, scanDrive } from '../src/main/devices'

describe('safeInstallDir', () => {
  const HOME = os.homedir()
  it('accepts a real app folder', () => {
    for (const p of [path.join(process.env.ProgramFiles!, 'SomeApp'), path.join(process.env.LOCALAPPDATA!, 'Programs', 'SomeApp')]) expect(safeInstallDir(`"${p}\\"`)).toBe(p)
  })
  it('ignores shared folders a broken registry entry may point at', () => {
    for (const p of ['C:\\', process.env.ProgramFiles!, path.join(HOME, 'AppData'), path.join(HOME, 'Pictures'), path.join(HOME, 'OneDrive'), path.join(process.env.LOCALAPPDATA!, 'Packages'), path.join(process.env.LOCALAPPDATA!, 'Temp'), path.join(path.dirname(HOME), 'Public', '..', 'Default')])
      expect(safeInstallDir(p), p).toBeUndefined()
  })
})

describe('cleaning a USB drive', () => {
  let root: string
  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'basefit-usb-'))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('empties the Recycle Bin but keeps its folder, which the guard protects', async () => {
    const bin = path.join(root, '$RECYCLE.BIN')
    mkdirSync(path.join(bin, 'S-1-5-21-1'), { recursive: true })
    writeFileSync(path.join(bin, 'S-1-5-21-1', '$Rabc.txt'), Buffer.alloc(300))
    writeFileSync(path.join(root, 'holiday.jpg'), 'keep')
    const cats = await scanDrive(root)
    expect(cats.map((c) => [c.id, c.bytes])).toEqual([['bin', 300]])
    const r = await cleanDrive(root, { bin: ['all'] }, () => {})
    expect(r.freed).toBe(300)
    expect(existsSync(bin)).toBe(true)
    expect(existsSync(path.join(bin, 'S-1-5-21-1'))).toBe(false)
    expect(existsSync(path.join(root, 'holiday.jpg'))).toBe(true)
  })
})
