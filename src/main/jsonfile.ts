import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { app } from 'electron'

/** A small JSON file in Basefit's own data folder, kept in memory and written one change at a time. */
export class JsonFile<T> {
  private value: T | undefined
  private writing: Promise<void> = Promise.resolve()
  constructor(private name: string, private fallback: () => T) {}

  private file = () => path.join(app.getPath('userData'), this.name)

  async get(): Promise<T> {
    if (this.value !== undefined) return this.value
    let read: T
    try {
      read = JSON.parse(await fsp.readFile(this.file(), 'utf8')) as T
    } catch {
      read = this.fallback()
    }
    // Someone may have loaded or set it while we were reading.
    return (this.value ??= read)
  }

  async update(change: (v: T) => T): Promise<T> {
    const next = (this.value = change(await this.get()))
    this.writing = this.writing.then(async () => {
      const f = this.file()
      await fsp.mkdir(path.dirname(f), { recursive: true })
      // Write beside, then swap: a crash halfway never leaves a broken file.
      await fsp.writeFile(f + '.tmp', JSON.stringify(next))
      await fsp.rename(f + '.tmp', f)
    }).catch((e) => console.warn(`[basefit] could not save ${this.name}:`, e))
    await this.writing
    return next
  }
}
