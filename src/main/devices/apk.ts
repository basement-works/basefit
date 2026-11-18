/**
 * Reads an installed app's icon and label straight from its APK on the phone, without
 * pulling the whole file: only the zip directory, AndroidManifest.xml, resources.arsc and
 * the icon files themselves cross the wire. Results are cached on disk per app version.
 */
import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { execFile } from 'node:child_process'


/* ---------- Remote byte ranges over adb ---------- */

function exec(bin: string, args: string[], timeout = 60_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, timeout, windowsHide: true }, (err, stdout) => {
      if (err && !stdout?.length) reject(err)
      else resolve(stdout)
    })
  })
}

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

class RemoteFile {
  constructor(private adb: string, private serial: string, public path: string, public size: number) {}
  read(offset: number, length: number): Promise<Buffer> {
    if (length <= 0) return Promise.resolve(Buffer.alloc(0))
    return exec(this.adb, ['-s', this.serial, 'exec-out', `tail -c +${offset + 1} ${q(this.path)} | head -c ${length}`])
  }
}

/* ---------- Zip ---------- */

interface ZipEntry {
  name: string
  method: number
  compSize: number
  size: number
  localOffset: number
}

async function zipEntries(f: RemoteFile): Promise<Map<string, ZipEntry>> {
  const tailLen = Math.min(f.size, 65_557)
  const tail = await f.read(f.size - tailLen, tailLen)
  let eocd = -1
  for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('no zip directory')
  const cdSize = tail.readUInt32LE(eocd + 12)
  const cdOffset = tail.readUInt32LE(eocd + 16)
  const cd = cdOffset >= f.size - tailLen ? tail.subarray(cdOffset - (f.size - tailLen), cdOffset - (f.size - tailLen) + cdSize) : await f.read(cdOffset, cdSize)
  const out = new Map<string, ZipEntry>()
  let p = 0
  while (p + 46 <= cd.length && cd.readUInt32LE(p) === 0x02014b50) {
    const method = cd.readUInt16LE(p + 10)
    const compSize = cd.readUInt32LE(p + 20)
    const size = cd.readUInt32LE(p + 24)
    const n = cd.readUInt16LE(p + 28)
    const e = cd.readUInt16LE(p + 30)
    const c = cd.readUInt16LE(p + 32)
    const localOffset = cd.readUInt32LE(p + 42)
    const name = cd.toString('utf8', p + 46, p + 46 + n)
    out.set(name, { name, method, compSize, size, localOffset })
    p += 46 + n + e + c
  }
  return out
}

async function zipRead(f: RemoteFile, e: ZipEntry): Promise<Buffer> {
  const head = await f.read(e.localOffset, 30 + 512 + e.compSize)
  const start = 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
  let data = head.subarray(start, start + e.compSize)
  if (data.length < e.compSize) data = Buffer.concat([data, await f.read(e.localOffset + start + data.length, e.compSize - data.length)])
  return e.method === 8 ? inflateRawSync(data) : data
}

/* ---------- String pools ---------- */

class StringPool {
  private cache = new Map<number, string>()
  private offsets: number[] = []
  private utf8: boolean
  private stringsStart: number
  constructor(private buf: Buffer, private at: number) {
    const headerSize = buf.readUInt16LE(at + 2)
    const count = buf.readUInt32LE(at + 8)
    this.utf8 = (buf.readUInt32LE(at + 16) & 0x100) !== 0
    this.stringsStart = at + buf.readUInt32LE(at + 20)
    for (let i = 0; i < count; i++) this.offsets.push(buf.readUInt32LE(at + headerSize + i * 4))
  }
  get(i: number): string {
    if (i < 0 || i >= this.offsets.length) return ''
    const hit = this.cache.get(i)
    if (hit !== undefined) return hit
    let p = this.stringsStart + this.offsets[i]
    let s: string
    if (this.utf8) {
      p += this.buf[p] & 0x80 ? 2 : 1 // utf-16 length, unused
      let len = this.buf[p]
      if (len & 0x80) len = ((len & 0x7f) << 8) | this.buf[p + 1], p += 2
      else p += 1
      s = this.buf.toString('utf8', p, p + len)
    } else {
      let len = this.buf.readUInt16LE(p)
      if (len & 0x8000) len = ((len & 0x7fff) << 16) | this.buf.readUInt16LE(p + 2), p += 4
      else p += 2
      s = this.buf.toString('utf16le', p, p + len * 2)
    }
    this.cache.set(i, s)
    return s
  }
}

/* ---------- Binary XML (AXML) ---------- */

interface XmlValue {
  type: number
  data: number
  raw: string | null
}
interface XmlNode {
  name: string
  attrs: Map<number | string, XmlValue>
  children: XmlNode[]
}

const T_REF = 0x01
const T_STRING = 0x03
const T_FLOAT = 0x04
const T_DIMEN = 0x05
const T_INT_DEC = 0x10
const T_COLOR_MIN = 0x1c
const T_COLOR_MAX = 0x1f

function parseXml(buf: Buffer): XmlNode | null {
  if (buf.readUInt16LE(0) !== 0x0003) return null
  let pool: StringPool | null = null
  let resMap: number[] = []
  const root: XmlNode = { name: '#root', attrs: new Map(), children: [] }
  const stack: XmlNode[] = [root]
  let p = buf.readUInt16LE(2)
  while (p + 8 <= buf.length) {
    const type = buf.readUInt16LE(p)
    const headerSize = buf.readUInt16LE(p + 2)
    const size = buf.readUInt32LE(p + 4)
    if (size <= 0) break
    if (type === 0x0001) pool = new StringPool(buf, p)
    else if (type === 0x0180) {
      resMap = []
      for (let i = p + headerSize; i < p + size; i += 4) resMap.push(buf.readUInt32LE(i))
    } else if (type === 0x0102 && pool) {
      const ext = p + headerSize
      const name = pool.get(buf.readInt32LE(ext + 4))
      const attrStart = buf.readUInt16LE(ext + 8)
      const attrSize = buf.readUInt16LE(ext + 10)
      const attrCount = buf.readUInt16LE(ext + 12)
      const node: XmlNode = { name, attrs: new Map(), children: [] }
      for (let i = 0; i < attrCount; i++) {
        const a = ext + attrStart + i * attrSize
        const nameIdx = buf.readInt32LE(a + 4)
        const rawIdx = buf.readInt32LE(a + 8)
        const v: XmlValue = { type: buf[a + 15], data: buf.readUInt32LE(a + 16), raw: rawIdx >= 0 ? pool.get(rawIdx) : null }
        if (v.type === T_STRING && v.raw === null) v.raw = pool.get(v.data)
        const id = resMap[nameIdx]
        node.attrs.set(id ?? pool.get(nameIdx), v)
        node.attrs.set(pool.get(nameIdx), v)
      }
      stack[stack.length - 1].children.push(node)
      stack.push(node)
    } else if (type === 0x0103) stack.pop()
    p += size
  }
  return root.children[0] ?? null
}

/* ---------- resources.arsc ---------- */

interface ResValue {
  type: number
  data: number
  density: number
  locale: string
}

class ResTable {
  private strings: StringPool
  /** resId -> values across configurations */
  private entries = new Map<number, ResValue[]>()
  constructor(buf: Buffer) {
    let p = buf.readUInt16LE(2)
    let strings: StringPool | null = null
    while (p + 8 <= buf.length) {
      const type = buf.readUInt16LE(p)
      const size = buf.readUInt32LE(p + 4)
      if (size <= 0) break
      if (type === 0x0001 && !strings) strings = new StringPool(buf, p)
      else if (type === 0x0200) this.readPackage(buf, p, size)
      p += size
    }
    this.strings = strings!
  }
  private readPackage(buf: Buffer, at: number, size: number) {
    const pkgId = buf.readUInt32LE(at + 8)
    let p = at + buf.readUInt16LE(at + 2)
    while (p + 8 <= at + size) {
      const type = buf.readUInt16LE(p)
      const headerSize = buf.readUInt16LE(p + 2)
      const chunk = buf.readUInt32LE(p + 4)
      if (chunk <= 0) break
      if (type === 0x0201) {
        const typeId = buf[p + 8]
        const flags = buf[p + 9]
        const count = buf.readUInt32LE(p + 12)
        const entriesStart = p + buf.readUInt32LE(p + 16)
        const cfg = p + 20
        const lang = buf.toString('latin1', cfg + 8, cfg + 10).replace(/\0/g, '')
        const density = buf.readUInt16LE(cfg + 14)
        const sparse = (flags & 0x01) !== 0
        const off16 = (flags & 0x02) !== 0
        const idx = p + headerSize
        const add = (entryIndex: number, offset: number) => {
          const e = entriesStart + offset
          if (e + 8 > buf.length) return
          const eFlags = buf.readUInt16LE(e + 2)
          let vType: number
          let vData: number
          if (eFlags & 0x0008) {
            // compact entry (aapt2, Android 14+): flags hi byte = data type, data inline
            vType = eFlags >> 8
            vData = buf.readUInt32LE(e + 4)
          } else {
            if (eFlags & 0x0001) return // complex/bag entry: not a simple value
            const eSize = buf.readUInt16LE(e)
            vType = buf[e + eSize + 3]
            vData = buf.readUInt32LE(e + eSize + 4)
          }
          const id = ((pkgId & 0xff) << 24) | (typeId << 16) | entryIndex
          const list = this.entries.get(id >>> 0) ?? []
          list.push({ type: vType, data: vData, density, locale: lang })
          this.entries.set(id >>> 0, list)
        }
        if (sparse) {
          for (let i = 0; i < count; i++) add(buf.readUInt16LE(idx + i * 4), buf.readUInt16LE(idx + i * 4 + 2) * 4)
        } else if (off16) {
          for (let i = 0; i < count; i++) {
            const o = buf.readUInt16LE(idx + i * 2)
            if (o !== 0xffff) add(i, o * 4)
          }
        } else {
          for (let i = 0; i < count; i++) {
            const o = buf.readUInt32LE(idx + i * 4)
            if (o !== 0xffffffff) add(i, o)
          }
        }
      }
      p += chunk
    }
  }
  values(id: number, depth = 0): ResValue[] {
    const list = this.entries.get(id >>> 0) ?? []
    if (depth > 6) return list
    return list.flatMap((v) => (v.type === T_REF && v.data ? this.values(v.data, depth + 1).map((x) => ({ ...x, density: v.density || x.density })) : [v]))
  }
  string(v: ResValue): string {
    return this.strings.get(v.data)
  }
  label(id: number): string | null {
    const vals = this.values(id).filter((v) => v.type === T_STRING)
    const pick = vals.find((v) => v.locale === '') ?? vals.find((v) => v.locale === 'en') ?? vals[0]
    return pick ? this.string(pick) : null
  }
}

/* ---------- Icon rendering ---------- */

const A = {
  label: 0x01010001,
  icon: 0x01010002,
  roundIcon: 0x0101052c,
  drawable: 0x01010199,
  viewportWidth: 0x01010402,
  viewportHeight: 0x01010403,
  fillColor: 0x01010404,
  pathData: 0x01010405,
  strokeColor: 0x01010406,
  strokeWidth: 0x01010407,
  fillAlpha: 0x010104cc,
  strokeAlpha: 0x010104cb,
  translateX: 0x0101045a,
  translateY: 0x0101045b,
  scaleX: 0x01010324,
  scaleY: 0x01010325,
  rotation: 0x01010326,
  pivotX: 0x010101b5,
  pivotY: 0x010101b6,
  fillType: 0x0101051e,
  color: 0x010101a5,
  inset: 0x010104b5
}

const DENSITY_ORDER = [640, 480, 0xfffe, 320, 240, 160, 0, 0xffff, 120]

function cssColor(argb: number): string {
  const a = ((argb >>> 24) & 0xff) / 255
  return `rgba(${(argb >>> 16) & 0xff},${(argb >>> 8) & 0xff},${argb & 0xff},${a.toFixed(3)})`
}

function floatOf(v: XmlValue | undefined, fallback: number): number {
  if (!v) return fallback
  if (v.type === T_FLOAT) {
    const b = Buffer.alloc(4)
    b.writeUInt32LE(v.data)
    return b.readFloatLE(0)
  }
  if (v.type === T_INT_DEC) return v.data | 0
  if (v.type === T_DIMEN) return (v.data >> 8) * [1, 1 / 128, 1 / 32768, 1 / 8388608][(v.data >> 4) & 3]
  return fallback
}

interface Ctx {
  f: RemoteFile
  zip: Map<string, ZipEntry>
  res: ResTable
}

const attr = (n: XmlNode, id: number, name: string) => n.attrs.get(id) ?? n.attrs.get(name)

/** Solid colour from a value: literal, @color reference, or a colour selector XML. */
async function colorOf(ctx: Ctx, v: XmlValue | undefined, depth = 0): Promise<string | null> {
  if (!v || depth > 5) return null
  if (v.type >= T_COLOR_MIN && v.type <= T_COLOR_MAX) return cssColor(v.data)
  if (v.type === T_REF) {
    const vals = ctx.res.values(v.data)
    const c = vals.find((x) => x.type >= T_COLOR_MIN && x.type <= T_COLOR_MAX)
    if (c) return cssColor(c.data)
    const file = vals.find((x) => x.type === T_STRING)
    const entry = file && ctx.zip.get(ctx.res.string(file))
    if (entry) {
      const node = parseXml(await zipRead(ctx.f, entry))
      if (node?.name === 'selector') {
        // The stateless item (usually last) is the default colour.
        const items = node.children.filter((i) => i.name === 'item')
        const plain = items.find((i) => [...i.attrs.keys()].every((k) => typeof k !== 'string' || !k.startsWith('state_'))) ?? items[items.length - 1]
        if (plain) return colorOf(ctx, attr(plain, A.color, 'color'), depth + 1)
      }
    }
  }
  return null
}

let gradientSeq = 0

/** <gradient> (from a drawable resource or an inline aapt:attr) → SVG gradient def, returns the url(). */
async function gradientOf(ctx: Ctx, g: XmlNode, defs: string[]): Promise<string | null> {
  if (g.name !== 'gradient') return null
  const id = `g${++gradientSeq}`
  const num = (n: string, d: number) => floatOf(g.attrs.get(n), d)
  const stops: string[] = []
  const items = g.children.filter((c) => c.name === 'item')
  if (items.length) {
    for (const it of items) {
      const c = await colorOf(ctx, attr(it, A.color, 'color'))
      if (c) stops.push(`<stop offset="${floatOf(it.attrs.get('offset'), 0)}" stop-color="${c}"/>`)
    }
  } else {
    const s = await colorOf(ctx, g.attrs.get('startColor'))
    const m = await colorOf(ctx, g.attrs.get('centerColor'))
    const e = await colorOf(ctx, g.attrs.get('endColor'))
    if (s) stops.push(`<stop offset="0" stop-color="${s}"/>`)
    if (m) stops.push(`<stop offset="0.5" stop-color="${m}"/>`)
    if (e) stops.push(`<stop offset="1" stop-color="${e}"/>`)
  }
  if (!stops.length) return null
  const type = g.attrs.get('type')?.data ?? 0
  if (type === 1 || type === 2) {
    defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${num('centerX', 0)}" cy="${num('centerY', 0)}" r="${num('gradientRadius', 1)}">${stops.join('')}</radialGradient>`)
  } else {
    defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${num('startX', 0)}" y1="${num('startY', 0)}" x2="${num('endX', 0)}" y2="${num('endY', 0)}">${stops.join('')}</linearGradient>`)
  }
  return `url(#${id})`
}

/** Fill/stroke paint: solid colour, gradient resource, or inline <aapt:attr name="android:fillColor">. */
async function paintOf(ctx: Ctx, path: XmlNode, which: 'fillColor' | 'strokeColor', defs: string[]): Promise<string | null> {
  const v = attr(path, which === 'fillColor' ? A.fillColor : A.strokeColor, which)
  const solid = await colorOf(ctx, v)
  if (solid) return solid
  if (v?.type === T_REF) {
    const file = ctx.res.values(v.data).find((x) => x.type === T_STRING)
    const entry = file && ctx.zip.get(ctx.res.string(file))
    if (entry) {
      const node = parseXml(await zipRead(ctx.f, entry))
      if (node) return gradientOf(ctx, node, defs)
    }
  }
  const inline = path.children.find((c) => c.name === 'attr' && (c.attrs.get('name')?.raw ?? '').endsWith(which))
  const g = inline?.children.find((c) => c.name === 'gradient')
  return g ? gradientOf(ctx, g, defs) : null
}

/** VectorDrawable → SVG markup (paths, groups, solid fills/strokes). */
async function vectorToSvg(ctx: Ctx, node: XmlNode): Promise<{ svg: string; w: number; h: number } | null> {
  if (node.name !== 'vector') return null
  const w = floatOf(node.attrs.get(A.viewportWidth), 108)
  const h = floatOf(node.attrs.get(A.viewportHeight), 108)
  const defs: string[] = []
  const walk = async (n: XmlNode): Promise<string> => {
    if (n.name === 'path') {
      const d = n.attrs.get(A.pathData)?.raw ?? (n.attrs.get('pathData')?.raw as string | undefined)
      if (!d) return ''
      const fill = (await paintOf(ctx, n, 'fillColor', defs)) ?? 'none'
      const stroke = await paintOf(ctx, n, 'strokeColor', defs)
      const sw = floatOf(n.attrs.get(A.strokeWidth), 0)
      const fa = floatOf(n.attrs.get(A.fillAlpha), 1)
      const evenodd = n.attrs.get(A.fillType)?.data === 1
      return `<path d="${d.replace(/"/g, '')}" fill="${fill}"${fa < 1 ? ` fill-opacity="${fa}"` : ''}${stroke && sw ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${evenodd ? ' fill-rule="evenodd"' : ''}/>`
    }
    const inner = (await Promise.all(n.children.map(walk))).join('')
    if (n.name === 'group') {
      const tx = floatOf(n.attrs.get(A.translateX), 0)
      const ty = floatOf(n.attrs.get(A.translateY), 0)
      const sx = floatOf(n.attrs.get(A.scaleX), 1)
      const sy = floatOf(n.attrs.get(A.scaleY), 1)
      const r = floatOf(n.attrs.get(A.rotation), 0)
      const px = floatOf(n.attrs.get(A.pivotX), 0)
      const py = floatOf(n.attrs.get(A.pivotY), 0)
      const t = `translate(${tx + px} ${ty + py}) rotate(${r}) scale(${sx} ${sy}) translate(${-px} ${-py})`
      return `<g transform="${t}">${inner}</g>`
    }
    return inner
  }
  const body = await walk(node)
  return { svg: (defs.length ? `<defs>${defs.join('')}</defs>` : '') + body, w, h }
}

type Layer = ({ kind: 'color'; color: string } | { kind: 'image'; href: string } | { kind: 'svg'; svg: string; w: number; h: number }) & { inset?: number }

/** android:inset as a fraction of the layer (fractions, or dp against the 108dp adaptive canvas). */
function insetOf(v: XmlValue | undefined): number {
  if (!v) return 0
  const radix = [1, 1 / 128, 1 / 32768, 1 / 8388608][(v.data >> 4) & 3]
  if (v.type === 0x06) return Math.max(0, Math.min(0.45, ((v.data | 0) >> 8) * radix))
  if (v.type === T_DIMEN) return Math.max(0, Math.min(0.45, (((v.data | 0) >> 8) * radix) / 108))
  return 0
}

/** Drawables written inline inside another element (<inset>, <bitmap>, <vector>, <layer-list>, <color>). */
async function inlineLayer(ctx: Ctx, node: XmlNode): Promise<Layer | null> {
  if (node.name === 'vector') {
    const v = await vectorToSvg(ctx, node)
    return v ? { kind: 'svg', ...v } : null
  }
  if (node.name === 'color') {
    const c = await colorOf(ctx, node.attrs.get(A.color))
    return c ? { kind: 'color', color: c } : null
  }
  if (['inset', 'bitmap', 'layer-list', 'item', 'scale', 'animated-vector', 'selector', 'animated-selector', 'rotate', 'clip', 'level-list', 'nine-patch'].includes(node.name)) {
    const ref = node.attrs.get(A.drawable)
    let layer: Layer | null = null
    if (ref?.type === T_REF) layer = await drawableLayer(ctx, ref.data)
    else if (ref && ref.type >= T_COLOR_MIN && ref.type <= T_COLOR_MAX) layer = { kind: 'color', color: cssColor(ref.data) }
    else {
      for (const c of node.children) if ((layer = await inlineLayer(ctx, c))) break
    }
    if (layer && node.name === 'inset') layer = { ...layer, inset: (layer.inset ?? 0) + insetOf(node.attrs.get(A.inset)) }
    return layer
  }
  return null
}

async function drawableLayer(ctx: Ctx, resId: number): Promise<Layer | null> {
  const vals = ctx.res.values(resId)
  const color = vals.find((v) => v.type >= T_COLOR_MIN && v.type <= T_COLOR_MAX)
  if (color) return { kind: 'color', color: cssColor(color.data) }
  const files = vals
    .filter((v) => v.type === T_STRING)
    .map((v) => ({ v, file: ctx.res.string(v) }))
    .sort((a, b) => {
      const ia = DENSITY_ORDER.indexOf(a.v.density)
      const ib = DENSITY_ORDER.indexOf(b.v.density)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
  // Obfuscated APKs often drop file extensions (res/raw/ngb), so decide by content, not name.
  // XML (vector/adaptive) first: it's what modern launchers draw; bitmaps are the fallback.
  const ordered = [...files.filter((x) => !/\.(png|webp|jpe?g)$/i.test(x.file)), ...files.filter((x) => /\.(png|webp|jpe?g)$/i.test(x.file))]
  for (const { file } of ordered) {
    const entry = ctx.zip.get(file)
    if (!entry) continue
    const data = await zipRead(ctx.f, entry)
    const mime = sniff(data)
    if (mime === 'axml') {
      const node = parseXml(data)
      const layer = node ? await inlineLayer(ctx, node) : null
      if (layer) return layer
    } else if (mime) return { kind: 'image', href: `data:${mime};base64,${data.toString('base64')}` }
  }
  return null
}

function sniff(b: Buffer): 'axml' | 'image/png' | 'image/webp' | 'image/jpeg' | null {
  if (b.length < 12) return null
  if (b.readUInt16LE(0) === 0x0003) return 'axml'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  return null
}

function layerMarkup(l: Layer | null, size: number): string {
  if (!l) return ''
  const o = (l.inset ?? 0) * size
  const s = size - 2 * o
  if (l.kind === 'color') return `<rect x="${o}" y="${o}" width="${s}" height="${s}" fill="${l.color}"/>`
  if (l.kind === 'image') return `<image href="${l.href}" x="${o}" y="${o}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice"/>`
  return `<svg x="${o}" y="${o}" width="${s}" height="${s}" viewBox="0 0 ${l.w} ${l.h}">${l.svg}</svg>`
}

async function renderIcon(ctx: Ctx, resId: number): Promise<string | null> {
  const vals = ctx.res.values(resId).filter((v) => v.type === T_STRING)
  const adaptiveFile = vals.map((v) => ctx.res.string(v)).find((f) => /\.xml$/i.test(f))
  if (adaptiveFile && ctx.zip.get(adaptiveFile)) {
    const node = parseXml(await zipRead(ctx.f, ctx.zip.get(adaptiveFile)!))
    if (node?.name === 'adaptive-icon') {
      // Each layer is either a reference (android:drawable) or an inline child element.
      const layerOf = async (tag: string): Promise<Layer | null> => {
        const el = node.children.find((c) => c.name === tag)
        return el ? inlineLayer(ctx, { ...el, name: 'item' }) : null
      }
      const bg = await layerOf('background')
      const fg = await layerOf('foreground')
      if (bg || fg) {
        // Adaptive icons are 108dp with the visible area being the middle 72dp; crop to that, then round it.
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="96" height="96"><defs><clipPath id="m"><rect x="18" y="18" width="72" height="72" rx="17"/></clipPath></defs><g clip-path="url(#m)"><rect width="108" height="108" fill="#ffffff"/>${layerMarkup(bg, 108)}${layerMarkup(fg, 108)}</g></svg>`
        return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
      }
    }
  }
  const layer = await drawableLayer(ctx, resId)
  if (!layer) return null
  if (layer.kind === 'image') return layer.href
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${layerMarkup(layer, 96)}</svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

/** Last resort for apps with unusual manifests: the biggest launcher-looking bitmap in the APK. */
async function guessIcon(ctx: Ctx): Promise<string | null> {
  const score = (n: string) => (n.includes('xxxhdpi') ? 5 : n.includes('xxhdpi') ? 4 : n.includes('xhdpi') ? 3 : n.includes('hdpi') ? 2 : 1)
  const cand = [...ctx.zip.values()]
    .filter((e) => /^res\/(mipmap|drawable)[^/]*\/(ic_launcher|app_icon|ic_app|icon|launcher)[^/]*\.(png|webp)$/i.test(e.name) && !/foreground|background|monochrome|notification/i.test(e.name))
    .sort((a, b) => score(b.name) - score(a.name) || b.size - a.size)[0]
  if (!cand) return null
  const mime = /\.webp$/i.test(cand.name) ? 'image/webp' : 'image/png'
  return `data:${mime};base64,${(await zipRead(ctx.f, cand)).toString('base64')}`
}

/* ---------- Public API with disk cache ---------- */

export interface ApkMeta {
  label: string | null
  icon: string | null
}

const memo = new Map<string, Promise<ApkMeta>>()
const cacheDir = () => path.join(require('electron').app.getPath('userData'), 'android-icons')

export function apkMeta(adbBin: string, serial: string, pkg: string, version: string): Promise<ApkMeta> {
  const key = `${pkg}@${version}`
  const hit = memo.get(key)
  if (hit) return hit
  const job = (async (): Promise<ApkMeta> => {
    // The .v2 suffix invalidates icons rendered before inline layers, gradients and extensionless files were supported.
    const file = path.join(cacheDir(), `${pkg}-${version || 'x'}.v2.json`)
    try {
      return JSON.parse(await fsp.readFile(file, 'utf8')) as ApkMeta
    } catch {}
    const out = await exec(adbBin, ['-s', serial, 'shell', `p=$(pm path ${pkg} | grep base.apk | head -1 | cut -d: -f2); [ -z "$p" ] && p=$(pm path ${pkg} | head -1 | cut -d: -f2); echo "$p"; stat -c %s "$p"`], 20_000)
    const [apkPath, sizeStr] = out.toString('utf8').trim().split(/\r?\n/)
    if (!apkPath || !Number(sizeStr)) return { label: null, icon: null }
    const f = new RemoteFile(adbBin, serial, apkPath.trim(), Number(sizeStr))
    const meta: ApkMeta = { label: null, icon: null }
    try {
      const zip = await zipEntries(f)
      const manifest = zip.get('AndroidManifest.xml')
      const arsc = zip.get('resources.arsc')
      if (manifest && arsc) {
        const [mxml, table] = await Promise.all([zipRead(f, manifest), zipRead(f, arsc)])
        const res = new ResTable(table)
        const ctx: Ctx = { f, zip, res }
        const root = parseXml(mxml)
        const application = root?.children.find((c) => c.name === 'application')
        const label = application?.attrs.get(A.label)
        if (label?.type === T_REF) meta.label = res.label(label.data)
        else if (label?.raw) meta.label = label.raw
        const icon = application?.attrs.get(A.icon) ?? application?.attrs.get(A.roundIcon)
        if (icon?.type === T_REF) meta.icon = await renderIcon(ctx, icon.data).catch(() => null)
        if (!meta.icon) meta.icon = await guessIcon(ctx).catch(() => null)
      }
    } catch {
      // unreadable APK (split-only, protected): keep the monogram
    }
    if (meta.label || meta.icon) {
      await fsp.mkdir(cacheDir(), { recursive: true })
      await fsp.writeFile(file, JSON.stringify(meta)).catch(() => {})
    }
    return meta
  })()
  memo.set(key, job)
  job.catch(() => memo.delete(key))
  return job
}

/** Diagnostic: how an app's launcher icon is put together (used when tuning icon rendering). */
export async function inspectIcon(adbBin: string, serial: string, pkg: string) {
  const out = await exec(adbBin, ['-s', serial, 'shell', `p=$(pm path ${pkg} | grep base.apk | head -1 | cut -d: -f2); echo "$p"; stat -c %s "$p"`], 20_000)
  const [apkPath, sizeStr] = out.toString('utf8').trim().split(/\r?\n/)
  const f = new RemoteFile(adbBin, serial, apkPath.trim(), Number(sizeStr))
  const zip = await zipEntries(f)
  const res = new ResTable(await zipRead(f, zip.get('resources.arsc')!))
  const root = parseXml(await zipRead(f, zip.get('AndroidManifest.xml')!))
  const application = root?.children.find((c) => c.name === 'application')
  const icon = application?.attrs.get(A.icon)
  const report: unknown[] = []
  const show = async (id: number, depth = 0): Promise<void> => {
    const vals = res.values(id)
    for (const v of vals) {
      const file = v.type === T_STRING ? res.string(v) : null
      report.push({ depth, id: id.toString(16), type: v.type, density: v.density, file, data: v.data.toString(16) })
      if (file?.endsWith('.xml') && depth < 3 && zip.get(file)) {
        const n = parseXml(await zipRead(f, zip.get(file)!))
        const dump = (x: XmlNode | null, d: number): unknown => x && { name: x.name, attrs: [...x.attrs.entries()].filter(([k]) => typeof k === 'number').map(([k, a]) => [(k as number).toString(16), a.type, a.data.toString(16), a.raw]), children: d < 3 ? x.children.map((c) => dump(c, d + 1)) : x.children.length }
        report.push({ depth, xml: dump(n, 0) })
        for (const c of n?.children ?? []) {
          const r = c.attrs.get(A.drawable)
          if (r?.type === T_REF) await show(r.data, depth + 1)
        }
      }
    }
  }
  if (icon?.type === T_REF) await show(icon.data)
  return report
}

/** Names and icons already read from APKs (any version), keyed by package — free to look up. */
export async function cachedApkMeta(): Promise<Map<string, ApkMeta>> {
  const out = new Map<string, ApkMeta>()
  let files: string[] = []
  try {
    files = await fsp.readdir(cacheDir())
  } catch {
    return out
  }
  await Promise.all(
    files.map(async (f) => {
      const m = /^(.+)-([^-]+)\.v2\.json$/.exec(f)
      if (!m) return
      try {
        const meta = JSON.parse(await fsp.readFile(path.join(cacheDir(), f), 'utf8')) as ApkMeta
        if (meta.label || meta.icon) out.set(m[1], meta)
      } catch {}
    })
  )
  return out
}
