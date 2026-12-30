import { existsSync, linkSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ data: '', trash: (_p: string): void => {} }))
vi.mock('electron', () => ({
  app: { getPath: () => env.data, isPackaged: false, getVersion: () => '0.0.0', getAppPath: () => '.' },
  shell: { trashItem: async (p: string) => env.trash(p) },
  Menu: {}, nativeImage: {}, Notification: {}, powerMonitor: {}, Tray: class {}
}))

import { baseline, compare, NOTABLE, type Snapshot } from '../src/main/changes'
import { dockerBytes, shrinkScript, stripPrefix } from '../src/main/devdisks'
import { DUPLICATE_MIN, findDuplicates, findLarge, keeperFirst, skipDir, trashFound } from '../src/main/finder'
import { removePaths } from '../src/main/fsutil'
import { isExcluded, protectedReason, setExcluded } from '../src/main/guard'
import { listHistory, record, tidyItems } from '../src/main/history'
import { scanProjects } from '../src/main/projects'
import { getSettings, saveSettings } from '../src/main/system'
import { moveToBin } from '../src/main/trash'
import { isLow, nextWarning } from '../src/main/watch'

const GB = 1024 ** 3
const DAY = 864e5
const quiet = () => {}
let tmp: string
let bin: string

const put = (rel: string, fill: string, bytes = DUPLICATE_MIN + 10) => {
  const p = path.join(tmp, 'files', rel)
  mkdirSync(path.dirname(p), { recursive: true })
  writeFileSync(p, Buffer.alloc(bytes, fill))
  return p
}
beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'basefit-feat-'))
  bin = path.join(tmp, 'bin')
  env.data = path.join(tmp, 'data')
  mkdirSync(bin)
  mkdirSync(path.join(tmp, 'files'))
  // Stand-in for the Recycle Bin, so tests never fill the real one.
  env.trash = (p) => renameSync(p, path.join(bin, path.basename(p)))
})
afterEach(() => {
  setExcluded([])
  rmSync(tmp, { recursive: true, force: true })
})
const files = () => path.join(tmp, 'files')

describe('excluded folders', () => {
  it('are refused everywhere, along with what is in them and above them', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(quiet)
    const a = put('keep/a.bin', 'a')
    const b = put('other/b.bin', 'b')
    setExcluded([path.dirname(a)])
    expect(isExcluded(a)).toBe(true)
    expect(isExcluded(a.toUpperCase())).toBe(true)
    expect(isExcluded(path.join(files(), 'keep-not'))).toBe(false)
    expect(protectedReason(files())).toMatch(/excluded/)
    const r = await removePaths([a, path.dirname(a), files(), b])
    expect(r.blocked).toEqual([a, path.dirname(a), files()])
    expect(existsSync(a)).toBe(true)
    expect(existsSync(b)).toBe(false)
    expect(await moveToBin(a)).toMatchObject({ ok: false, reason: 'excluded' })
    warn.mockRestore()
  })
  it('are skipped by scans, and cover a whole drive', async () => {
    put('p1/node_modules/x.js', 'x')
    put('p2/node_modules/x.js', 'x')
    setExcluded([path.join(files(), 'p1')])
    expect((await scanProjects([files()], quiet)).map((a) => a.project)).toEqual(['p2'])
    setExcluded(['E:\\'])
    expect(isExcluded('E:\\photos\\a.jpg')).toBe(true)
    expect(protectedReason('E:\\photos')).toMatch(/excluded/)
  })
})

describe('Recycle Bin', () => {
  it('never falls back to deleting', async () => {
    const a = put('a.bin', 'a')
    env.trash = () => {
      throw new Error('no bin here')
    }
    expect(await moveToBin(a)).toMatchObject({ ok: false, reason: 'no-bin' })
    expect(existsSync(a)).toBe(true)
    expect(await moveToBin(process.env.SystemRoot!)).toMatchObject({ reason: 'protected' })
  })
})

describe('duplicates', () => {
  it('finds true copies only', async () => {
    const orig = put('docs/film.mp4', 'v')
    const copy = put('Downloads/film (1).mp4', 'v')
    put('docs/same-size.mp4', 'w')
    // Same size, same start and end, different middle.
    const near = Buffer.alloc(DUPLICATE_MIN + 10, 'v')
    near[DUPLICATE_MIN / 2] = 0
    writeFileSync(path.join(files(), 'docs', 'near.mp4'), near)
    linkSync(orig, path.join(files(), 'docs', 'hardlink.mp4'))
    put('.git/film.mp4', 'v')
    put('AppData/film.mp4', 'v')
    put('small.txt', 'v', 100)
    put('small2.txt', 'v', 100)
    const g = await findDuplicates(files(), quiet)
    expect(g).toHaveLength(1)
    expect(g[0].files).toHaveLength(2)
    expect(g[0].files[1].path).toBe(copy)
  })

  it('always keeps one copy, whatever was picked', async () => {
    const all = [put('a/x.bin', 'x'), put('b/x2.bin', 'x'), put('c/x3.bin', 'x')]
    await findDuplicates(files(), quiet)
    const r = await trashFound('duplicates', all)
    expect(r.moved).toHaveLength(0)
    expect(r.failed.map((f) => f.reason)).toEqual(['last-copy', 'last-copy', 'last-copy'])
    const two = await trashFound('duplicates', all.slice(1))
    expect(two.moved.map((f) => f.path)).toEqual(all.slice(1))
    expect(existsSync(all[0])).toBe(true)
    // The survivor is not a duplicate any more, so it can't go either.
    await trashFound('duplicates', [all[0]])
    expect(existsSync(all[0])).toBe(true)
  })

  it('keeps the picked copy when the other one is gone or changed since the scan', async () => {
    const a = put('a/x.bin', 'x')
    const b = put('b/x2.bin', 'x')
    await findDuplicates(files(), quiet)
    writeFileSync(a, 'edited')
    expect((await trashFound('duplicates', [b])).failed).toEqual([{ path: b, reason: 'last-copy' }])
    expect(existsSync(b)).toBe(true)
  })

  it('refuses files it never offered', async () => {
    const a = put('a/x.bin', 'x')
    await findDuplicates(files(), quiet)
    expect((await trashFound('duplicates', [a])).failed).toEqual([{ path: a, reason: 'changed' }])
    expect(existsSync(a)).toBe(true)
  })

  it('suggests keeping the original', () => {
    const f = (p: string, modified: number) => ({ path: p, name: path.basename(p), dir: path.dirname(p), bytes: 1, modified })
    const order = keeperFirst([f('C:\\U\\Downloads\\a.zip', 1), f('D:\\x\\a - Copy.zip', 2), f('D:\\x\\a.zip', 9), f('D:\\y\\a.zip', 5)])
    expect(order.map((x) => x.path)).toEqual(['D:\\y\\a.zip', 'D:\\x\\a.zip', 'D:\\x\\a - Copy.zip', 'C:\\U\\Downloads\\a.zip'])
  })
})

describe('large files', () => {
  it('lists only big ones and leaves app and system folders out', async () => {
    put('small.bin', 's')
    expect(await findLarge(files(), quiet)).toEqual([])
    expect(skipDir('C:\\', 'Windows')).toBe(true)
    expect(skipDir('C:\\', 'Program Files')).toBe(true)
    expect(skipDir('D:\\stuff', 'Windows')).toBe(false)
    expect(skipDir('C:\\Users\\me', 'AppData')).toBe(true)
    expect(skipDir('C:\\Users\\me', 'Videos')).toBe(false)
  })
})

describe('what changed', () => {
  const snap = (daysAgo: number, used: number, parts: [string, number][] = [], now = 100 * DAY): Snapshot => ({ at: now - daysAgo * DAY, used, parts: parts.map(([p, bytes]) => ({ path: p, area: 'App data', bytes })) })
  it('compares with about a week ago, never with earlier today', () => {
    const now = 100 * DAY
    expect(baseline([snap(0.1, 1)], now)).toBeNull()
    expect(baseline([snap(30, 1), snap(8, 2), snap(2, 3), snap(0.1, 4)], now)?.used).toBe(2)
    expect(baseline([snap(1, 5)], now)?.used).toBe(5)
  })
  it('names what grew and shrank, and skips the noise', () => {
    const c = compare(snap(7, 50 * GB, [['C:\\A', GB], ['C:\\Gone', 2 * GB], ['C:\\B', GB], ['swap', 4 * GB]]), snap(0, 60 * GB, [['C:\\A', 15 * GB], ['C:\\B', GB + NOTABLE - 1], ['swap', 5 * GB]]))
    expect(c.net).toBe(10 * GB)
    expect(c.items.map((i) => [i.label, i.delta, i.path])).toEqual([['A', 14 * GB, 'C:\\A'], ['Gone', -2 * GB, undefined], ['App data', GB, undefined]])
  })
})

describe('drive watch', () => {
  it('knows low from fine', () => {
    expect(isLow(0.2 * GB, 174 * GB)).toBe(true)
    expect(isLow(4 * GB, 2000 * GB)).toBe(true)
    expect(isLow(27 * GB, 301 * GB)).toBe(false)
    expect(isLow(4 * GB, 32 * GB)).toBe(false)
    expect(isLow(0, 0)).toBe(false)
  })
  it('speaks once, then only after recovery or a week', () => {
    const t = 1000 * DAY
    const first = nextWarning(GB, 174 * GB, undefined, t)
    expect(first.warn).toBe(true)
    expect(nextWarning(GB, 174 * GB, first.state, t + DAY).warn).toBe(false)
    expect(nextWarning(GB, 174 * GB, first.state, t + 8 * DAY).warn).toBe(true)
    // Hovering around the limit is not a recovery.
    const wobble = nextWarning(9 * GB, 174 * GB, first.state, t + 1)
    expect(nextWarning(GB, 174 * GB, wobble.state, t + 2).warn).toBe(false)
    const fine = nextWarning(60 * GB, 174 * GB, first.state, t + 1)
    expect(nextWarning(GB, 174 * GB, fine.state, t + 2).warn).toBe(true)
  })
})

describe('settings', () => {
  it('keep working when the disk is full', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(quiet)
    // A file where the folder should be: every write fails, as on a full disk.
    writeFileSync(env.data, '')
    expect((await saveSettings({ theme: 'light' })).theme).toBe('light')
    expect((await getSettings()).theme).toBe('light')
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('history', () => {
  it('lists newest first and counts only what was really freed', async () => {
    await getSettings()
    await record('Clean up', 500, [{ label: 'Temp', bytes: 200 }, { label: 'Temp', bytes: 300 }, { label: 'Nothing', bytes: 0 }])
    await record('Duplicates', 900, [{ label: 'a', path: 'D:\\a', bytes: 900 }], { bin: true })
    await record('Empty', 0, [])
    const h = await listHistory()
    expect(h.map((e) => [e.title, e.bytes, e.bin])).toEqual([['Duplicates', 900, true], ['Clean up', 500, false]])
    expect(h[1].items).toEqual([{ label: 'Temp', bytes: 500 }])
    expect((await getSettings()).stats).toMatchObject({ totalFreed: 500, cleans: 1 })
  })
  it('folds a long list without losing bytes', () => {
    const t = tidyItems(Array.from({ length: 100 }, (_, i) => ({ label: `f${i}`, bytes: i + 1 })))
    expect(t).toHaveLength(40)
    expect(t.reduce((s, i) => s + i.bytes, 0)).toBe(5050)
  })
})

describe('Docker & WSL', () => {
  it('reads sizes and paths the way they are really written', () => {
    expect(dockerBytes('1.52GB (80%)')).toBe(1_520_000_000)
    expect(dockerBytes('512kB')).toBe(512_000)
    expect(dockerBytes('0B')).toBe(0)
    expect(dockerBytes('n/a')).toBe(0)
    expect(stripPrefix('\\\\?\\C:\\wsl')).toBe('C:\\wsl')
  })
  it('lets go of the disk even when compacting fails, and quotes names safely', () => {
    const s = shrinkScript("C:\\it's\\ext4.vhdx")
    expect(s).toContain(`'select vdisk file="C:\\it''s\\ext4.vhdx"'`)
    expect(s.indexOf('compact vdisk')).toBeLessThan(s.indexOf('detach vdisk'))
    expect(s.match(/diskpart \/s/g)).toHaveLength(2)
  })
})
