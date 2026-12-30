import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { childrenOlderThan, exists, removePaths, sizeOf, sizeOfMany } from '../src/main/fsutil'
import { psq } from '../src/main/shell'

let tmp: string
const put = (rel: string, bytes: number) => {
  const p = path.join(tmp, rel)
  mkdirSync(path.dirname(p), { recursive: true })
  writeFileSync(p, Buffer.alloc(bytes))
  return p
}
beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'basefit-fs-'))
})
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

describe('sizeOf', () => {
  it('adds up nested files, and handles files, links and missing paths', async () => {
    put('d/a.bin', 1000)
    const b = put('d/deep/er/b.bin', 234)
    const other = put('other/big.bin', 9999)
    symlinkSync(path.dirname(other), path.join(tmp, 'd', 'link'), 'junction')
    expect(await sizeOf(path.join(tmp, 'd'))).toEqual({ bytes: 1234, files: 2 })
    expect(await sizeOf(b)).toEqual({ bytes: 234, files: 1 })
    expect(await sizeOf(path.join(tmp, 'd', 'link'))).toEqual({ bytes: 0, files: 0 })
    expect(await sizeOf(path.join(tmp, 'nope'))).toEqual({ bytes: 0, files: 0 })
    expect(await sizeOfMany([b, other])).toEqual({ bytes: 10233, files: 2 })
  })
})

describe('childrenOlderThan', () => {
  it('keeps recent entries', async () => {
    const old = put('old.log', 1)
    put('new.log', 1)
    const t = Date.now() / 1000 - 48 * 3600
    utimesSync(old, t, t)
    expect(await childrenOlderThan(tmp, 24 * 3600_000)).toEqual([old])
    expect(await childrenOlderThan(tmp)).toHaveLength(2)
  })
})

describe('removePaths', () => {
  it('removes what it may, reports what it freed, and refuses protected folders', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const a = put('junk/a.bin', 500)
    // A relative path is always refused, so this never touches a real folder.
    const r = await removePaths([path.dirname(a), 'relative-path'])
    expect(r).toMatchObject({ freed: 500, removed: 1, skipped: 1, failed: [], blocked: ['relative-path'] })
    expect(await exists(path.dirname(a))).toBe(false)
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('removes a junction inside a folder without touching what it points at', async () => {
    const keep = put('keep/photo.jpg', 10)
    put('junk/x.tmp', 5)
    symlinkSync(path.dirname(keep), path.join(tmp, 'junk', 'link'), 'junction')
    await removePaths([path.join(tmp, 'junk')])
    expect(existsSync(path.join(tmp, 'junk'))).toBe(false)
    expect(existsSync(keep)).toBe(true)
  })
})

describe('psq', () => {
  it('escapes single quotes for PowerShell', () => {
    expect(psq("C:\\it's here")).toBe("'C:\\it''s here'")
    expect(psq("'; Remove-Item x; '")).toBe("'''; Remove-Item x; '''")
  })
})
