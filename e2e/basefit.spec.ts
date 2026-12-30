import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, openLens, test } from './app'

const VIEWS = ['Storage', 'Clean up', 'Apps', 'Space Lens', 'Projects', 'Devices', 'Recovery', 'Settings', 'Overview']

test('greets a new user once', async ({ launch }) => {
  const first = await launch()
  await expect(first.page.getByText('Welcome to Basefit')).toBeVisible()
  await first.page.keyboard.press('Escape')
  await expect(first.page.getByText('Welcome to Basefit')).toBeHidden()
  await first.app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  const again = await launch()
  await expect(again.page.getByText('Welcome to Basefit')).toBeHidden()
})

for (const theme of ['light', 'dark'])
  test(`opens every page without errors (${theme})`, async ({ launch }) => {
    const b = await launch({ theme })
    await expect(b.page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const v of VIEWS) await b.go(v)
    expect(b.errors).toEqual([])
  })

test('window buttons follow the theme, even when it can’t be saved', async ({ launch, dir }) => {
  const b = await launch({ theme: 'dark' })
  await b.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    const real = w.setTitleBarOverlay.bind(w)
    w.setTitleBarOverlay = (o) => {
      ;(globalThis as Record<string, unknown>).overlay = o.color
      real(o)
    }
    // As on a full disk.
    process.getBuiltinModule('node:fs').promises.writeFile = async () => {
      throw new Error('ENOSPC')
    }
  })
  await b.go('Settings')
  for (const [name, theme] of [['Light', 'light'], ['Dark', 'dark'], ['Light', 'light']]) {
    await b.page.getByRole('radio', { name }).click()
    await expect(b.page.locator('html')).toHaveAttribute('data-theme', theme)
    const bg = await b.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
    expect(await b.app.evaluate(() => (globalThis as Record<string, unknown>).overlay)).toBe(bg)
  }
  expect(JSON.parse(readFileSync(path.join(path.dirname(dir), 'profile', 'settings.json'), 'utf8')).theme).toBe('dark')
})

test('Space Lens moves things to the Recycle Bin and logs it', async ({ launch, put, bin }) => {
  const old = put('old.iso', 'o', 5 * 1024 ** 2)
  const keep = put('keep.txt', 'k')
  const b = await launch({})
  await openLens(b)
  await b.page.getByText('old.iso').last().hover()
  await b.page.getByTitle('Remove…').first().click()
  await b.page.getByRole('dialog').getByRole('button', { name: 'Move to Recycle Bin' }).click()
  await expect(b.page.getByText('old.iso moved to the Recycle Bin')).toBeVisible()
  expect(existsSync(old)).toBe(false)
  expect(readdirSync(bin)).toEqual(['old.iso'])
  expect(existsSync(keep)).toBe(true)
  await b.go('Overview')
  await b.page.getByRole('button', { name: /Cleaned with Basefit/ }).click()
  await expect(b.page.getByRole('dialog').getByText('old.iso')).toBeVisible()
})

test('deletes for good only when the bin can’t take it and you say so', async ({ launch, put }) => {
  const file = put('huge.iso', 'h')
  const b = await launch({})
  await b.app.evaluate(({ shell }) => {
    shell.trashItem = async () => {
      throw new Error('no bin on this drive')
    }
  })
  await openLens(b)
  await b.page.getByText('huge.iso').last().hover()
  await b.page.getByTitle('Remove…').first().click()
  const dialog = b.page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Move to Recycle Bin' }).click()
  await expect(dialog.getByRole('heading', { name: 'Delete permanently?' })).toBeVisible()
  expect(existsSync(file)).toBe(true)
  await dialog.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(b.page.getByText(/huge\.iso deleted/)).toBeVisible()
  expect(existsSync(file)).toBe(false)
})

test('a folder on the “Never touch” list can’t be removed', async ({ launch, put, dir }) => {
  const file = put('private/diary.txt', 'd')
  const b = await launch({ excluded: [path.join(dir, 'private')] })
  await openLens(b)
  await expect(b.page.getByTitle('Protected. Basefit leaves this alone.')).toHaveCount(1)
  await expect(b.page.getByTitle('Remove…')).toHaveCount(0)
  // Even a page that asks anyway is refused.
  const api = (p: string) => b.page.evaluate((p) => (window as unknown as { basefit: { lens: Record<'trash' | 'remove', (p: string) => Promise<{ ok: boolean }>> } }).basefit.lens.remove(p), p)
  expect(await api(path.join(dir, 'private'))).toMatchObject({ ok: false, reason: 'excluded' })
  expect(existsSync(file)).toBe(true)
})

test('Up goes one folder back', async ({ launch, put }) => {
  put('a/b/deep.txt', 'd')
  const b = await launch({})
  await openLens(b)
  await b.page.locator('main, body').last().getByText('a', { exact: true }).last().click()
  await b.page.getByText('b', { exact: true }).last().click()
  await expect(b.page.getByText('deep.txt').first()).toBeVisible()
  await b.page.getByRole('button', { name: 'Up one folder' }).click()
  await expect(b.page.getByText('deep.txt')).toHaveCount(0)
  await expect(b.page.getByText('b', { exact: true }).last()).toBeVisible()
})

test('removes extra copies and always keeps one', async ({ launch, put, bin }) => {
  const original = put('Photos/trip.mp4', 't')
  const copy = put('Downloads/trip (1).mp4', 't')
  const other = put('Photos/other.mp4', 'x')
  const b = await launch({})
  await openLens(b)
  await b.page.getByRole('radio', { name: 'Duplicates' }).click()
  await expect(b.page.getByText('in extra copies of 1 file')).toBeVisible()
  await expect(b.page.getByRole('button', { name: 'Move to Recycle Bin' })).toBeDisabled()
  await b.page.getByRole('button', { name: 'Select extras' }).click()
  await b.page.getByRole('button', { name: /^Move .* to Recycle Bin$/ }).click()
  await expect(b.page.getByText('1 file moved to the Recycle Bin')).toBeVisible()
  expect(existsSync(copy)).toBe(false)
  expect(readdirSync(bin)).toEqual(['trip (1).mp4'])
  expect(existsSync(original)).toBe(true)
  expect(existsSync(other)).toBe(true)
})

test('Projects removes what can be rebuilt and nothing else', async ({ launch, put }) => {
  const manifest = put('shop/package.json', '{', 20)
  const code = put('shop/src/index.js', '/', 200)
  const dep = put('shop/node_modules/lib/index.js', '/')
  const b = await launch({})
  await b.go('Projects')
  await b.page.getByRole('button', { name: 'Find project artifacts' }).click()
  await expect(b.page.getByText('shop', { exact: true })).toBeVisible()
  const remove = b.page.getByRole('button', { name: /^Remove \d/ })
  if (await remove.isDisabled().catch(() => true)) await b.page.getByRole('checkbox').first().click()
  await remove.click()
  await b.page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect.poll(() => existsSync(dep)).toBe(false)
  expect(existsSync(manifest)).toBe(true)
  expect(existsSync(code)).toBe(true)
})

test('Storage says what changed', async ({ launch }) => {
  const b = await launch({})
  await b.app.evaluate(({ ipcMain }) => {
    const GB = 1024 ** 3
    ipcMain.removeHandler('storage:analyze')
    // Real drives are read through PowerShell, which can take a while on a busy PC.
    ipcMain.removeHandler('sys:drives')
    ipcMain.handle('sys:drives', () => [{ letter: 'C:', label: 'Windows', fileSystem: 'NTFS', total: 500 * GB, free: 200 * GB, kind: 'fixed' }])
    ipcMain.handle('storage:analyze', (_e, drive: string) => ({
      drive,
      total: 500 * GB,
      free: 200 * GB,
      segments: [],
      done: true,
      changes: { since: Date.now() - 7 * 864e5, net: 12 * GB, items: [{ label: 'Videos', area: 'Your files', path: 'C:\\Users\\me\\Videos', delta: 14 * GB }, { label: 'Temporary files', area: 'System', delta: -2 * GB }] }
    }))
  })
  await b.page.reload()
  await b.go('Storage')
  await expect(b.page.getByText('12.0 GB more in use')).toBeVisible()
  await expect(b.page.getByText('+14.0 GB')).toBeVisible()
  await expect(b.page.getByText('−2.0 GB')).toBeVisible()
  if (process.env.BASEFIT_SHOTS) await b.page.screenshot({ path: path.join(process.env.BASEFIT_SHOTS, 'changed.png'), fullPage: true })
})

test('watching is offered once and keeps Basefit in the tray', async ({ launch }) => {
  const b = await launch({ watchAsked: false })
  await b.page.getByRole('button', { name: 'Turn on' }).click()
  await expect(b.page.getByText('Want a heads-up')).toBeHidden()
  await b.page.close()
  await new Promise((r) => setTimeout(r, 1000))
  expect(await b.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(0)
  // Opening Basefit again brings the window back.
  const back = b.app.waitForEvent('window')
  await b.app.evaluate(({ app }) => void app.emit('second-instance'))
  await expect((await back).getByText('Cleaned with Basefit')).toBeVisible()
})
