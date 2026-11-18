/**
 * Recovery (experimental): bring back deleted files and repair damaged ones.
 *
 * Everything here is additive — originals are never overwritten. Restores go back to
 * their original path (or "name (restored).ext" if something is already there), and
 * repairs are written as a copy next to the damaged file.
 */
import { promises as fsp, type Dirent } from 'node:fs'
import path from 'node:path'
import type { BinItem, DamagedFile, DamageScanProgress, HiddenItem, LostFile, RecoveryResult, RepairOutcome, ShadowCopy } from '../shared/types'
import { listDrives } from './system'
import { isAdmin, ps, psJson, psq, run, runElevated } from './shell'

/* ---------------------------------------------------------------- helpers */

const SYSTEM_DRIVE = (process.env.SystemDrive || 'C:').toUpperCase()
/** Absolute System32 paths — a stray whoami/attrib earlier on PATH (Git, Cygwin) must not win. */
const sys32 = (exe: string) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', exe)

/** A path that doesn't exist yet: "a.txt" → "a (restored).txt" → "a (restored 2).txt" … */
async function freePath(target: string, tag = 'restored'): Promise<string> {
  const exists = (p: string) => fsp.lstat(p).then(() => true, () => false)
  if (!(await exists(target))) return target
  const dir = path.dirname(target)
  const ext = path.extname(target)
  const base = path.basename(target, ext)
  for (let i = 1; i < 1000; i++) {
    const p = path.join(dir, `${base} (${tag}${i > 1 ? ` ${i}` : ''})${ext}`)
    if (!(await exists(p))) return p
  }
  throw new Error('No free name')
}

const reason = (e: unknown) => {
  const code = (e as NodeJS.ErrnoException)?.code
  if (code === 'EPERM' || code === 'EACCES') return 'Access denied'
  if (code === 'EBUSY') return 'In use'
  if (code === 'ENOENT') return 'Not found'
  if (code === 'EIO') return 'Read error (bad sector?)'
  return (e as Error)?.message ?? 'Failed'
}

const fileTimeToMs = (ft: bigint) => Number(ft / 10000n) - 11644473600000

/* ------------------------------------------------------------ Recycle Bin */

let sidCache: string | null = null
async function currentSid(): Promise<string | null> {
  if (sidCache) return sidCache
  const r = await run(sys32('whoami.exe'), ['/user', '/fo', 'csv', '/nh'], 5000)
  const m = /"(S-1-[\d-]+)"/.exec(r.stdout)
  sidCache = m ? m[1] : null
  return sidCache
}

/** Parses a $I… metadata file (Vista+ v1 and Windows 10+ v2 formats). */
function parseInfo(buf: Buffer): { bytes: number; deletedAt: number; original: string } | null {
  if (buf.length < 28) return null
  const version = buf.readBigInt64LE(0)
  const bytes = Number(buf.readBigInt64LE(8))
  const deletedAt = fileTimeToMs(buf.readBigInt64LE(16))
  let original = ''
  if (version === 1n) original = buf.toString('utf16le', 24, Math.min(buf.length, 24 + 520))
  else if (version === 2n) {
    const chars = buf.readUInt32LE(24)
    original = buf.toString('utf16le', 28, Math.min(buf.length, 28 + chars * 2))
  } else return null
  original = original.replace(/\0[\s\S]*$/, '')
  return original ? { bytes, deletedAt, original } : null
}

const BIN_ITEM = /^[A-Za-z]:\\\$Recycle\.Bin\\S-1-[\d-]+\\\$R[^\\]+$/i

export async function listBin(): Promise<BinItem[]> {
  const sid = await currentSid()
  if (!sid) return []
  const drives = (await listDrives()).filter((d) => d.kind !== 'network')
  const items: BinItem[] = []
  await Promise.all(
    drives.map(async (d) => {
      const dir = path.join(`${d.letter}\\`, '$Recycle.Bin', sid)
      const names = await fsp.readdir(dir).catch(() => [] as string[])
      await Promise.all(
        names
          .filter((n) => /^\$I/i.test(n))
          .map(async (n) => {
            const info = await fsp.readFile(path.join(dir, n)).then(parseInfo, () => null)
            if (!info) return
            const payload = path.join(dir, '$R' + n.slice(2))
            const st = await fsp.lstat(payload).catch(() => null)
            if (!st) return
            items.push({
              id: payload,
              name: path.win32.basename(info.original),
              original: info.original,
              bytes: info.bytes,
              deletedAt: info.deletedAt,
              isDir: st.isDirectory()
            })
          })
      )
    })
  )
  return items.sort((a, b) => b.deletedAt - a.deletedAt)
}

export async function restoreBin(ids: string[]): Promise<RecoveryResult> {
  const out: RecoveryResult = { done: 0, failed: [], written: [] }
  for (const id of ids) {
    try {
      if (!BIN_ITEM.test(id)) throw new Error('Not a Recycle Bin item')
      const infoPath = path.join(path.dirname(id), '$I' + path.basename(id).slice(2))
      const info = parseInfo(await fsp.readFile(infoPath))
      if (!info) throw new Error('Unreadable Recycle Bin record')
      await fsp.mkdir(path.dirname(info.original), { recursive: true })
      const target = await freePath(info.original)
      try {
        await fsp.rename(id, target)
      } catch (e) {
        // Different volume (the original drive letter changed) — copy, then remove.
        if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
        await fsp.cp(id, target, { recursive: true, preserveTimestamps: true })
        await fsp.rm(id, { recursive: true, force: true })
      }
      await fsp.rm(infoPath, { force: true }).catch(() => {})
      out.done++
      out.written!.push(target)
    } catch (e) {
      out.failed.push({ path: id, reason: reason(e) })
    }
  }
  return out
}

/* ------------------------------------------------- Previous versions (VSS) */

export async function listShadows(): Promise<{ admin: boolean; shadows: ShadowCopy[] }> {
  if (!(await isAdmin())) return { admin: false, shadows: [] }
  const rows = await psJson<{ device: string; drive: string | null; at: number }>(
    `$vols=@{}; Get-CimInstance Win32_Volume | ForEach-Object { if ($_.DriveLetter) { $vols[$_.DeviceID]=$_.DriveLetter } }; ` +
      `Get-CimInstance Win32_ShadowCopy | ForEach-Object { [pscustomobject]@{ device=$_.DeviceObject; drive=$vols[$_.VolumeName]; at=([DateTimeOffset]$_.InstallDate).ToUnixTimeMilliseconds() } }`,
    60_000
  )
  return {
    admin: true,
    shadows: rows
      .filter((r) => r.device && r.drive)
      .map((r) => ({ device: r.device, drive: r.drive!.toUpperCase(), createdAt: r.at }))
      .sort((a, b) => b.createdAt - a.createdAt)
  }
}

const SHADOW_DEVICE = /^\\\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy\d+$/i
const SKIP_DIRS = new Set(['node_modules', '.git', '$recycle.bin', 'system volume information', 'windows', 'appdata', 'program files', 'program files (x86)', 'programdata'])
let lostAbort: AbortController | null = null

export function cancelLost() {
  lostAbort?.abort()
}

/**
 * Compares a folder with every snapshot Windows kept of it and lists the files that
 * existed back then but are gone (or emptied) now. Newest snapshot wins per file.
 */
export async function findLost(folder: string, onProgress: (p: DamageScanProgress) => void): Promise<LostFile[]> {
  lostAbort?.abort()
  const ctl = (lostAbort = new AbortController())
  const abs = path.resolve(folder)
  const drive = abs.slice(0, 2).toUpperCase()
  const relRoot = abs.slice(3)
  const { shadows } = await listShadows()
  const found = new Map<string, LostFile>()
  let scanned = 0
  const LIMIT = 150_000

  for (const s of shadows.filter((x) => x.drive === drive).slice(0, 12)) {
    const walk = async (rel: string, depth: number): Promise<void> => {
      if (ctl.signal.aborted || scanned > LIMIT || depth > 24) return
      let entries: Dirent[]
      try {
        entries = await fsp.readdir(path.join(s.device + '\\', rel), { withFileTypes: true })
      } catch {
        return
      }
      for (const e of entries) {
        if (ctl.signal.aborted) return
        const childRel = rel ? path.join(rel, e.name) : e.name
        if (e.isDirectory()) {
          if (!SKIP_DIRS.has(e.name.toLowerCase())) await walk(childRel, depth + 1)
          continue
        }
        if (!e.isFile()) continue
        scanned++
        if (scanned % 400 === 0) onProgress({ scanned, found: found.size, current: childRel })
        const key = childRel.toLowerCase()
        if (found.has(key)) continue
        const live = await fsp.stat(path.join(`${drive}\\`, childRel)).catch(() => null)
        if (live && !(live.size === 0)) continue
        const snap = await fsp.stat(path.join(s.device + '\\', childRel)).catch(() => null)
        if (!snap || (live && snap.size === 0)) continue
        found.set(key, {
          rel: childRel,
          original: path.join(`${drive}\\`, childRel),
          bytes: snap.size,
          modifiedAt: snap.mtimeMs,
          device: s.device,
          snapshotAt: s.createdAt,
          state: live ? 'emptied' : 'missing'
        })
      }
    }
    await walk(relRoot, 0)
  }
  onProgress({ scanned, found: found.size, current: '' })
  return [...found.values()].sort((a, b) => a.rel.localeCompare(b.rel))
}

export async function restoreLost(files: { device: string; rel: string }[], toFolder?: string | null): Promise<RecoveryResult> {
  const out: RecoveryResult = { done: 0, failed: [], written: [] }
  for (const f of files) {
    try {
      if (!SHADOW_DEVICE.test(f.device) || f.rel.split(/[\\/]/).includes('..')) throw new Error('Invalid snapshot path')
      const drive = (await listShadows()).shadows.find((s) => s.device === f.device)?.drive
      if (!drive) throw new Error('Snapshot no longer exists')
      const src = path.join(f.device + '\\', f.rel)
      const original = path.join(`${drive}\\`, f.rel)
      const dest = toFolder ? path.join(toFolder, path.basename(f.rel)) : original
      await fsp.mkdir(path.dirname(dest), { recursive: true })
      // An emptied original is replaced only via a sibling copy — never overwritten.
      const target = await freePath(dest)
      await fsp.copyFile(src, target)
      const st = await fsp.stat(src)
      await fsp.utimes(target, st.atime, st.mtime).catch(() => {})
      out.done++
      out.written!.push(target)
    } catch (e) {
      out.failed.push({ path: f.rel, reason: reason(e) })
    }
  }
  return out
}

/* ---------------------------------------------------------- Damaged files */

interface Sig {
  type: string
  exts: string[]
  test: (h: Buffer) => boolean
}

const at = (h: Buffer, off: number, bytes: number[] | string) => {
  const b = typeof bytes === 'string' ? Buffer.from(bytes, 'latin1') : Buffer.from(bytes)
  return h.length >= off + b.length && h.subarray(off, off + b.length).equals(b)
}

const SIGS: Sig[] = [
  { type: 'jpg', exts: ['jpg', 'jpeg', 'jfif', 'jpe'], test: (h) => at(h, 0, [0xff, 0xd8, 0xff]) },
  { type: 'png', exts: ['png'], test: (h) => at(h, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  { type: 'gif', exts: ['gif'], test: (h) => at(h, 0, 'GIF87a') || at(h, 0, 'GIF89a') },
  { type: 'webp', exts: ['webp'], test: (h) => at(h, 0, 'RIFF') && at(h, 8, 'WEBP') },
  { type: 'bmp', exts: ['bmp'], test: (h) => at(h, 0, 'BM') && h.length > 14 },
  { type: 'tif', exts: ['tif', 'tiff'], test: (h) => at(h, 0, [0x49, 0x49, 0x2a, 0x00]) || at(h, 0, [0x4d, 0x4d, 0x00, 0x2a]) },
  { type: 'heic', exts: ['heic', 'heif'], test: (h) => at(h, 4, 'ftyp') && /^(heic|heix|mif1|msf1|hevc)/.test(h.toString('latin1', 8, 12)) },
  { type: 'pdf', exts: ['pdf'], test: (h) => h.subarray(0, 1024).includes('%PDF-') },
  { type: 'zip', exts: ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'apk', 'jar', 'xapk'], test: (h) => at(h, 0, 'PK\x03\x04') || at(h, 0, 'PK\x05\x06') },
  { type: 'ole', exts: ['doc', 'xls', 'ppt', 'msg'], test: (h) => at(h, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) },
  { type: 'rar', exts: ['rar'], test: (h) => at(h, 0, 'Rar!\x1a\x07') },
  { type: '7z', exts: ['7z'], test: (h) => at(h, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]) },
  { type: 'mp4', exts: ['mp4', 'm4v', 'm4a', 'mov', '3gp'], test: (h) => at(h, 4, 'ftyp') || at(h, 4, 'moov') || at(h, 4, 'mdat') || at(h, 4, 'wide') || at(h, 4, 'free') },
  { type: 'mkv', exts: ['mkv', 'webm'], test: (h) => at(h, 0, [0x1a, 0x45, 0xdf, 0xa3]) },
  { type: 'avi', exts: ['avi'], test: (h) => at(h, 0, 'RIFF') && at(h, 8, 'AVI ') },
  { type: 'wav', exts: ['wav'], test: (h) => at(h, 0, 'RIFF') && at(h, 8, 'WAVE') },
  { type: 'mp3', exts: ['mp3'], test: (h) => at(h, 0, 'ID3') || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0) },
  { type: 'flac', exts: ['flac'], test: (h) => at(h, 0, 'fLaC') },
  { type: 'exe', exts: ['exe', 'dll'], test: (h) => at(h, 0, 'MZ') }
]

const BY_EXT = new Map<string, Sig>()
for (const s of SIGS) for (const e of s.exts) BY_EXT.set(e, s)

/** The extension to give a file whose content is really `type`, keeping the office family where it can. */
function extFor(type: string, currentExt: string): string {
  const office: Record<string, Record<string, string>> = {
    ole: { docx: 'doc', xlsx: 'xls', pptx: 'ppt' },
    zip: { doc: 'docx', xls: 'xlsx', ppt: 'pptx' }
  }
  return office[type]?.[currentExt] ?? (type === 'ole' ? 'doc' : type === 'mp4' ? (currentExt === 'mov' ? 'mov' : 'mp4') : type)
}

async function inspect(file: string, size: number): Promise<DamagedFile | null> {
  const ext = path.extname(file).slice(1).toLowerCase()
  const sig = BY_EXT.get(ext)
  if (!sig) return null
  const base = { path: file, name: path.basename(file), bytes: size }
  if (size === 0) return { ...base, problem: 'empty', detail: 'The file is 0 bytes — its content is gone.', fix: null }

  let head: Buffer
  let tail: Buffer
  const fh = await fsp.open(file, 'r').catch((e) => e as Error)
  if (fh instanceof Error) return (fh as NodeJS.ErrnoException).code === 'EIO' ? { ...base, problem: 'unreadable', detail: 'Windows can’t read it — likely bad sectors.', fix: null } : null
  try {
    head = Buffer.alloc(Math.min(size, 4096))
    await fh.read(head, 0, head.length, 0)
    const tl = Math.min(size, 66_000)
    tail = Buffer.alloc(tl)
    await fh.read(tail, 0, tl, size - tl)
  } catch (e) {
    return { ...base, problem: 'unreadable', detail: `Read failed: ${reason(e)}`, fix: null }
  } finally {
    await fh.close().catch(() => {})
  }

  if (head.subarray(0, Math.min(512, head.length)).every((b) => b === 0))
    return { ...base, problem: 'zeroed', detail: 'The start of the file is blank (all zeros) — the data was lost.', fix: null }

  if (!sig.test(head)) {
    const real = SIGS.find((s) => s.test(head))
    if (real && real.type !== sig.type) {
      const realExt = extFor(real.type, ext)
      return { ...base, problem: 'mismatch', detail: `It’s actually a .${realExt} file with the wrong extension.`, fix: 'rename', realExt }
    }
    if (sig.type === 'mp3' || sig.type === 'mp4') return null // too many valid variants to judge
    return { ...base, problem: 'unknown', detail: `Doesn’t look like a real .${ext} file — the header is damaged.`, fix: null }
  }

  const last = tail.subarray(Math.max(0, tail.length - 64))
  switch (sig.type) {
    case 'jpg':
      if (!last.includes(Buffer.from([0xff, 0xd9]))) return { ...base, problem: 'truncated', detail: 'The photo was cut off — the end is missing. A repaired copy shows what survived.', fix: 'patch' }
      break
    case 'gif':
      if (!last.includes(0x3b)) return { ...base, problem: 'truncated', detail: 'The animation was cut off. A repaired copy shows what survived.', fix: 'patch' }
      break
    case 'png':
      if (!last.includes('IEND')) return { ...base, problem: 'truncated', detail: 'The image was cut off — the end is missing.', fix: null }
      break
    case 'pdf':
      if (!tail.subarray(Math.max(0, tail.length - 2048)).includes('%%EOF')) return { ...base, problem: 'truncated', detail: 'The PDF was cut off — some pages may be missing.', fix: null }
      break
    case 'zip':
      if (!tail.includes('PK\x05\x06')) return { ...base, problem: 'truncated', detail: 'The archive was cut off — its index is missing.', fix: null }
      break
    case 'webp':
    case 'avi':
    case 'wav': {
      const declared = head.readUInt32LE(4) + 8
      if (declared > size + 1) return { ...base, problem: 'truncated', detail: `Cut off: ${Math.round((size / declared) * 100)}% of the file is here.`, fix: null }
      break
    }
  }
  return null
}

let damageAbort: AbortController | null = null
export function cancelDamage() {
  damageAbort?.abort()
}

export async function scanDamaged(folder: string, onProgress: (p: DamageScanProgress) => void): Promise<DamagedFile[]> {
  damageAbort?.abort()
  const ctl = (damageAbort = new AbortController())
  const out: DamagedFile[] = []
  let scanned = 0
  const queue: string[] = [path.resolve(folder)]
  while (queue.length && !ctl.signal.aborted && scanned < 300_000) {
    const dir = queue.pop()!
    const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => [] as Dirent[])
    const files: string[] = []
    for (const e of entries) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name.toLowerCase()) && !e.name.startsWith('$')) queue.push(p)
      } else if (e.isFile() && BY_EXT.has(path.extname(e.name).slice(1).toLowerCase())) files.push(p)
    }
    // Small batches keep the disk busy without opening thousands of handles at once.
    for (let i = 0; i < files.length && !ctl.signal.aborted; i += 16) {
      const batch = files.slice(i, i + 16)
      const results = await Promise.all(
        batch.map(async (f) => {
          const st = await fsp.stat(f).catch(() => null)
          return st ? inspect(f, st.size).catch(() => null) : null
        })
      )
      for (const r of results) if (r) out.push(r)
      scanned += batch.length
      onProgress({ scanned, found: out.length, current: batch[batch.length - 1] })
    }
  }
  return out
}

export async function repairDamaged(items: { path: string; fix: 'rename' | 'patch'; realExt?: string }[]): Promise<RecoveryResult> {
  const out: RecoveryResult = { done: 0, failed: [], written: [] }
  for (const it of items) {
    try {
      const st = await fsp.stat(it.path)
      const d = await inspect(it.path, st.size)
      if (!d || d.fix !== it.fix) throw new Error('File changed since the scan')
      if (it.fix === 'rename') {
        const ext = path.extname(it.path)
        const target = await freePath(it.path.slice(0, it.path.length - ext.length) + '.' + d.realExt, 'renamed')
        await fsp.rename(it.path, target)
        out.written!.push(target)
      } else {
        const ext = path.extname(it.path).toLowerCase()
        const trailer = ext === '.gif' ? Buffer.from([0x3b]) : Buffer.from([0xff, 0xd9])
        const target = await freePath(it.path.slice(0, it.path.length - ext.length) + ext, 'repaired')
        await fsp.copyFile(it.path, target)
        await fsp.appendFile(target, trailer)
        out.written!.push(target)
      }
      out.done++
    } catch (e) {
      out.failed.push({ path: it.path, reason: reason(e) })
    }
  }
  return out
}

/* ---------------------------------------------------- Drive repair (chkdsk) */

const LETTER = /^[A-Za-z]:$/

const tidy = (s: string) =>
  s
    .replace(/\0/g, '')
    .split(/\r?\n|\r/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() && !/^\s*\d+\s*percent|\d+%\s*(complete|selesai)?\.?\s*$/i.test(l))
    .slice(-40)
    .join('\n')

export async function checkDrive(letter: string, mode: 'scan' | 'repair'): Promise<RepairOutcome> {
  if (!LETTER.test(letter)) return { ok: false, state: 'failed', summary: 'Invalid drive', output: '' }
  const drive = (await listDrives()).find((d) => d.letter.toUpperCase() === letter.toUpperCase())
  if (!drive || drive.kind === 'network') return { ok: false, state: 'failed', summary: 'Drive not found', output: '' }
  const isSystem = drive.letter.toUpperCase() === SYSTEM_DRIVE
  const ntfs = /ntfs|refs/i.test(drive.fileSystem)
  let script: string
  if (mode === 'scan') script = `chkdsk ${drive.letter}${ntfs ? ' /scan' : ''}; "BASEFIT_EXIT:$LASTEXITCODE"`
  else if (isSystem) script = `Repair-Volume -DriveLetter ${drive.letter[0]} -OfflineScanAndFix -ErrorAction Stop | Out-String; "BASEFIT_EXIT:SCHEDULED"`
  else script = `chkdsk ${drive.letter} /f /x; "BASEFIT_EXIT:$LASTEXITCODE"`

  const r = await runElevated(script, { timeoutMs: 4 * 3_600_000 })
  if (!r.ok) return { ok: false, state: 'declined', summary: 'Administrator permission was declined.', output: '' }
  const m = /BASEFIT_EXIT:(\w+)/.exec(r.output)
  const output = tidy(r.output.replace(/BASEFIT_EXIT:\w+/, ''))
  const code = m?.[1]
  if (code === 'SCHEDULED') return { ok: true, state: 'scheduled', summary: `${drive.letter} will be checked and repaired the next time you restart Windows.`, output }
  if (code === '0') return { ok: true, state: 'clean', summary: `${drive.letter} looks healthy — no file system errors found.`, output }
  if (code === '1') return { ok: true, state: 'fixed', summary: `Errors on ${drive.letter} were found and fixed.`, output }
  if (code === '2') return { ok: true, state: 'fixed', summary: `${drive.letter} was tidied up (minor cleanup, no data loss).`, output }
  if (code === '3' && mode === 'scan')
    return { ok: true, state: 'problems', summary: `${drive.letter} has file system errors. Run Repair to fix them${isSystem ? ' (needs a restart)' : ''}.`, output }
  return { ok: false, state: 'failed', summary: `chkdsk couldn’t finish on ${drive.letter}${code ? ` (code ${code})` : ''}. Close files open on that drive and try again.`, output }
}

/* -------------------------------------- Hidden files / shortcut virus on drives */

const BENIGN_ROOT = new Set([
  'system volume information', '$recycle.bin', 'recycler', 'recovery', 'boot', 'bootmgr', 'bootnxt', 'config.msi', 'msocache',
  'pagefile.sys', 'swapfile.sys', 'hiberfil.sys', 'dumpstack.log', 'dumpstack.log.tmp', 'onedrivetemp', 'msdownld.tmp',
  'desktop.ini', 'thumbs.db', '.spotlight-v100', '.fseventsd', '.trashes', '.ds_store', 'efi', 'android', '.android_secure', 'lost.dir'
])

export async function scanHidden(letter: string): Promise<HiddenItem[]> {
  if (!LETTER.test(letter) || letter.toUpperCase() === SYSTEM_DRIVE) return []
  const root = `${letter.toUpperCase()}\\`
  const rows = await psJson<{ path: string; name: string; dir: boolean; hidden: boolean; target: string | null; args: string | null }>(
    `$sh=New-Object -ComObject WScript.Shell; Get-ChildItem -LiteralPath ${psq(root)} -Force -ErrorAction SilentlyContinue | ForEach-Object { ` +
      `$t=$null; $a=$null; if ($_.Extension -ieq '.lnk') { try { $l=$sh.CreateShortcut($_.FullName); $t=$l.TargetPath; $a=$l.Arguments } catch {} }; ` +
      `[pscustomobject]@{ path=$_.FullName; name=$_.Name; dir=$_.PSIsContainer; hidden=[bool]($_.Attributes -band ([IO.FileAttributes]::Hidden -bor [IO.FileAttributes]::System)); target=$t; args=$a } }`,
    60_000
  )
  const items: HiddenItem[] = []
  for (const r of rows) {
    const lower = r.name.toLowerCase()
    if (lower.startsWith('$') && lower !== '$recycle.bin') continue
    if (BENIGN_ROOT.has(lower)) continue
    if (/\.lnk$/i.test(r.name)) {
      const cmd = `${r.target ?? ''} ${r.args ?? ''}`
      if (/\b(cmd|wscript|cscript|rundll32|powershell|mshta|regsvr32)(\.exe)?\b/i.test(cmd) || /\.(vbs|vbe|js|jse|wsf|bat|cmd|scr)\b/i.test(cmd))
        items.push({ path: r.path, name: r.name, isDir: false, kind: 'shortcut', action: 'delete', detail: `Fake shortcut that runs ${path.win32.basename(r.target ?? 'a script')} — typical of a shortcut virus.` })
      continue
    }
    if (lower === 'autorun.inf') {
      items.push({ path: r.path, name: r.name, isDir: r.dir, kind: 'autorun', action: 'delete', detail: 'Autorun file — USB drives don’t need one; malware uses it to spread.' })
      continue
    }
    if (!r.hidden) continue
    if (!r.dir && /\.(vbs|vbe|js|jse|wsf|bat|cmd|scr|pif|exe)$/i.test(r.name)) {
      items.push({ path: r.path, name: r.name, isDir: false, kind: 'script', action: 'delete', detail: 'Hidden script or program on the drive root — usually malware.' })
      continue
    }
    if (r.dir && /^found\.\d{3}$/i.test(r.name)) {
      items.push({ path: r.path, name: r.name, isDir: true, kind: 'fragments', action: 'unhide', detail: 'Pieces chkdsk recovered from damaged files (.chk). Unhide to look through them.' })
      continue
    }
    items.push({ path: r.path, name: r.name.trim() ? r.name : `“${r.name}” (blank name)`, isDir: r.dir, kind: 'hidden', action: 'unhide', detail: r.dir ? 'Hidden folder — your files are likely inside.' : 'Hidden file.' })
  }
  return items
}

export async function fixHidden(letter: string, picks: { path: string; action: 'unhide' | 'delete' }[]): Promise<RecoveryResult> {
  const out: RecoveryResult = { done: 0, failed: [] }
  const allowed = new Map((await scanHidden(letter)).map((i) => [i.path.toLowerCase(), i]))
  for (const p of picks) {
    const item = allowed.get(p.path.toLowerCase())
    if (!item || item.action !== p.action) {
      out.failed.push({ path: p.path, reason: 'Not in the latest scan' })
      continue
    }
    const a = await run(sys32('attrib.exe'), ['-h', '-s', '-r', item.path], 30_000)
    if (item.isDir && item.action === 'unhide') await run(sys32('attrib.exe'), ['-h', '-s', '-r', path.join(item.path, '*'), '/s', '/d'], 600_000)
    if (item.action === 'delete') {
      try {
        await fsp.rm(item.path, { recursive: true, force: true })
        out.done++
      } catch (e) {
        out.failed.push({ path: item.path, reason: reason(e) })
      }
    } else if (a.code === 0) out.done++
    else out.failed.push({ path: item.path, reason: a.stdout.trim() || 'attrib failed' })
  }
  return out
}

/* ------------------------------------------------- Windows system files */

export async function repairWindows(mode: 'scan' | 'repair'): Promise<RepairOutcome> {
  const script =
    mode === 'scan'
      ? `DISM /Online /Cleanup-Image /ScanHealth; "BASEFIT_DISM:$LASTEXITCODE"; sfc /verifyonly; "BASEFIT_SFC:$LASTEXITCODE"`
      : `DISM /Online /Cleanup-Image /RestoreHealth; "BASEFIT_DISM:$LASTEXITCODE"; sfc /scannow; "BASEFIT_SFC:$LASTEXITCODE"`
  const r = await runElevated(script, { timeoutMs: 3 * 3_600_000 })
  if (!r.ok) return { ok: false, state: 'declined', summary: 'Administrator permission was declined.', output: '' }
  const text = r.output.replace(/\0/g, '')
  const dism = /BASEFIT_DISM:(-?\d+)/.exec(text)?.[1]
  const sfc = /BASEFIT_SFC:(-?\d+)/.exec(text)?.[1]
  const output = tidy(text.replace(/BASEFIT_(DISM|SFC):-?\d+/g, ''))
  if (dism !== '0') return { ok: false, state: 'failed', summary: `DISM couldn’t ${mode === 'scan' ? 'check' : 'repair'} the Windows image (code ${dism ?? '?'}). Check your internet connection and try again.`, output }
  if (sfc === '0') return { ok: true, state: mode === 'scan' ? 'clean' : 'fixed', summary: mode === 'scan' ? 'No damaged Windows files were found.' : 'Windows files were checked and anything damaged was repaired.', output }
  return {
    ok: true,
    state: mode === 'scan' ? 'problems' : 'failed',
    summary: mode === 'scan' ? 'Windows found damaged system files. Run Repair to fix them.' : 'Some system files couldn’t be repaired. Details are in C:\\Windows\\Logs\\CBS\\CBS.log.',
    output
  }
}

/* ------------------------------------- Deep undelete (Windows File Recovery) */

export async function winfrInstalled(): Promise<boolean> {
  const r = await run(sys32('where.exe'), ['winfr'], 5000)
  return r.code === 0
}

/**
 * Opens Microsoft's Windows File Recovery in its own (elevated) console window so the
 * user can follow it and answer its prompts. Destination must be on another drive.
 */
export async function launchWinfr(source: string, dest: string, mode: 'regular' | 'extensive', filters: string[]): Promise<{ ok: boolean; message: string }> {
  if (!LETTER.test(source)) return { ok: false, message: 'Pick a drive to recover from.' }
  const destAbs = path.resolve(dest)
  if (destAbs.slice(0, 2).toUpperCase() === source.toUpperCase()) return { ok: false, message: 'Save recovered files to a different drive — writing to the same drive can overwrite what you’re trying to recover.' }
  if (!(await winfrInstalled())) return { ok: false, message: 'Windows File Recovery isn’t installed.' }
  const clean = filters.map((f) => f.trim()).filter((f) => f && !/["'`]/.test(f))
  const args = [source.toUpperCase(), destAbs, `/${mode}`, ...clean.flatMap((f) => ['/n', f])]
  const list = args.map((a) => psq(a.includes(' ') ? `"${a}"` : a)).join(',')
  const out = await ps(`try { Start-Process -FilePath 'winfr.exe' -Verb RunAs -ArgumentList ${list} -ErrorAction Stop; 'started' } catch { 'declined' }`, 60_000)
  return out.includes('started') ? { ok: true, message: 'Windows File Recovery opened in a new window. Follow it there — answer Y to start.' } : { ok: false, message: 'Administrator permission was declined.' }
}
