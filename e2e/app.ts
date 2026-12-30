import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { _electron, test as base, expect, type ElectronApplication, type Page } from '@playwright/test'

const root = path.resolve(__dirname, '..')

/** Basefit running against a throwaway profile, with sample files of its own. */
export interface Basefit {
  app: ElectronApplication
  page: Page
  /** Everything the page complained about. */
  errors: string[]
  go: (view: string) => Promise<void>
}
interface Fixtures {
  /** This test's own folder. Tests only ever remove things in here. */
  dir: string
  put: (rel: string, fill: string, bytes?: number) => string
  /** A stand-in for the Recycle Bin, so tests never touch the real one. */
  bin: string
  launch: (settings?: Record<string, unknown>) => Promise<Basefit>
}

export const test = base.extend<Fixtures>({
  dir: async ({}, use, info) => {
    mkdirSync(info.outputDir, { recursive: true })
    const dir = path.join(realpathSync.native(info.outputDir), 'files')
    mkdirSync(dir)
    await use(dir)
  },
  put: async ({ dir }, use) => {
    await use((rel, fill, bytes = 2 * 1024 ** 2) => {
      const p = path.join(dir, rel)
      mkdirSync(path.dirname(p), { recursive: true })
      writeFileSync(p, Buffer.alloc(bytes, fill))
      return p
    })
  },
  bin: async ({ dir }, use) => {
    const bin = path.join(path.dirname(dir), 'bin')
    mkdirSync(bin)
    await use(bin)
  },
  launch: async ({ dir, bin }, use, info) => {
    const running: ElectronApplication[] = []
    const profile = path.join(path.dirname(dir), 'profile')
    await use(async (settings) => {
      mkdirSync(profile, { recursive: true })
      if (settings) writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ theme: 'light', deepClean: false, onboarded: true, watchAsked: true, projectRoots: [dir], ...settings }))
      const app = await _electron.launch({ args: [root, `--user-data-dir=${profile}`, '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] })
      running.push(app)
      // Never run against somebody's real settings.
      expect((await app.evaluate(({ app }) => app.getPath('userData'))).toLowerCase()).toBe(profile.toLowerCase())
      await app.evaluate(
        ({ shell, dialog }, { bin, dir }) => {
          const { renameSync } = process.getBuiltinModule('node:fs')
          const { basename, join, resolve, sep } = process.getBuiltinModule('node:path')
          // A fence of its own: if a bug ever aims outside this test's folder, the test fails and nothing is lost.
          const own = join(dir, '..').toLowerCase() + sep
          const inside = (p: unknown) => {
            if (!(resolve(String(p)).toLowerCase() + sep).startsWith(own)) throw new Error(`e2e: refused to remove ${String(p)}`)
          }
          const fsp = process.getBuiltinModule('node:fs').promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>
          for (const name of ['rm', 'rmdir', 'unlink']) {
            const real = fsp[name]
            fsp[name] = async (p, ...rest) => {
              inside(p)
              return real(p, ...rest)
            }
          }
          shell.trashItem = async (p) => {
            inside(p)
            renameSync(p, join(bin, basename(p)))
          }
          dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [dir] })) as typeof dialog.showOpenDialog
        },
        { bin, dir }
      )
      const page = await app.firstWindow()
      // Out of sight, so nobody mistakes it for their own Basefit and clicks in it.
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setPosition(-6000, 0))
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      await expect(page.getByText('Cleaned with Basefit')).toBeVisible()
      const go = async (view: string) => {
        await page.locator('aside, nav').first().getByRole('button', { name: view }).click()
        await expect(page.getByRole('heading', { name: view, level: 1 })).toBeVisible()
      }
      return { app, page, errors, go }
    })
    for (const app of running) {
      if (info.status !== info.expectedStatus) await app.windows()[0]?.screenshot({ path: info.outputPath('screen.png') }).catch(() => {})
      // exit, not quit: a watching Basefit stays in the tray.
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
    }
  }
})
export { expect }

/** Space Lens, opened on the test's own folder. */
export async function openLens({ page, go }: Basefit) {
  await go('Space Lens')
  await page.getByRole('button', { name: 'Choose a folder' }).click()
  await expect(page.getByText(/^\d+ items?$/)).toBeVisible()
}
