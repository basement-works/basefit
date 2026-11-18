/**
 * Hardware and system details for a connected Android phone, gathered in a single adb
 * round-trip. Everything here is read-only.
 */
import type { AndroidInfo } from '../../shared/types'
import { findAdb } from './adb'
import { run } from '../shell'

const PROPS = [
  'ro.product.brand',
  'ro.product.manufacturer',
  'ro.product.model',
  'ro.product.marketname',
  'ro.vendor.oplus.market.name',
  'ro.oppo.market.name',
  'ro.config.marketing_name',
  'ro.product.vendor.marketname',
  'ro.product.device',
  'ro.build.version.release',
  'ro.build.version.sdk',
  'ro.build.version.security_patch',
  'ro.build.display.id',
  'ro.build.version.opporom',
  'ro.build.version.oplusrom',
  'ro.miui.ui.version.name',
  'ro.build.version.oneui',
  'ro.build.version.emui',
  'ro.soc.manufacturer',
  'ro.soc.model',
  'ro.board.platform',
  'ro.hardware',
  'ro.product.cpu.abi'
]

const SCRIPT = [
  ...PROPS.map((p) => `echo "P ${p}=$(getprop ${p})"`),
  'echo "CORES=$(nproc)"',
  'echo "FREQ=$(cat /sys/devices/system/cpu/cpu*/cpufreq/cpuinfo_max_freq 2>/dev/null | sort -un | tr "\\n" " ")"',
  'grep -E "MemTotal|MemAvailable" /proc/meminfo | sed "s/^/MEM /"',
  'echo "DATA=$(df -k /data | tail -1)"',
  'for v in /storage/*; do case "$v" in */emulated|*/self|*/persist|*/sdcard*) ;; *) echo "SD $v=$(df -k "$v" 2>/dev/null | tail -1)";; esac; done',
  'dumpsys battery | grep -E "^ +(level|status|health|temperature|voltage|technology|AC powered|USB powered|Wireless powered|Charge counter):" | sed "s/^ */BAT /"',
  'echo "SIZE=$(wm size | tail -1)"',
  'echo "DENSITY=$(wm density | tail -1)"',
  'echo "FPS=$(dumpsys display 2>/dev/null | grep -m1 -o "fps=[0-9.]*")"',
  'echo "GPU=$(dumpsys SurfaceFlinger 2>/dev/null | grep -m1 GLES)"',
  'echo "KERNEL=$(uname -r)"',
  'echo "UPTIME=$(cut -d" " -f1 /proc/uptime)"'
].join('; ')

/** Friendly names for common chip codes; anything else falls back to vendor + code. */
const CHIPS: Record<string, string> = {
  mt6765: 'MediaTek Helio P35 / G35',
  mt6762: 'MediaTek Helio P22',
  mt6768: 'MediaTek Helio G85 / G88',
  mt6769: 'MediaTek Helio G80 / G85',
  mt6771: 'MediaTek Helio P60 / P70',
  mt6785: 'MediaTek Helio G90T / G95',
  mt6789: 'MediaTek Helio G99',
  mt6833: 'MediaTek Dimensity 700',
  mt6853: 'MediaTek Dimensity 720',
  mt6873: 'MediaTek Dimensity 800',
  mt6877: 'MediaTek Dimensity 900',
  mt6893: 'MediaTek Dimensity 1200',
  mt6983: 'MediaTek Dimensity 9000',
  holi: 'Snapdragon 480',
  bengal: 'Snapdragon 662 / 665',
  trinket: 'Snapdragon 665',
  sm6150: 'Snapdragon 675',
  atoll: 'Snapdragon 720G',
  sm7150: 'Snapdragon 730',
  lito: 'Snapdragon 765G',
  blair: 'Snapdragon 695',
  msmnile: 'Snapdragon 855',
  kona: 'Snapdragon 865',
  lahaina: 'Snapdragon 888',
  taro: 'Snapdragon 8 Gen 1',
  kalama: 'Snapdragon 8 Gen 2',
  pineapple: 'Snapdragon 8 Gen 3',
  parrot: 'Snapdragon 7 Gen 1',
  crow: 'Snapdragon 7s Gen 2',
  ums512: 'Unisoc T618',
  ums9230: 'Unisoc T606'
}

function chipName(socVendor: string, socModel: string, platform: string): { name: string; vendor: string; code: string } {
  const code = (socModel || platform).toLowerCase()
  const vendor =
    socVendor ||
    (/^mt/.test(code) ? 'MediaTek' : /^(sm|msm|sdm|qcom)|^(holi|bengal|trinket|atoll|lito|kona|lahaina|taro|kalama|pineapple|parrot|crow|blair|msmnile)$/.test(code) ? 'Qualcomm' : /exynos|^s5e/.test(code) ? 'Samsung' : /^(ums|sc)\d/.test(code) ? 'Unisoc' : /^(kirin|hi)\d/.test(code) ? 'HiSilicon' : /^gs\d/.test(code) ? 'Google Tensor' : '')
  return { name: CHIPS[code] ?? [vendor, code.toUpperCase()].filter(Boolean).join(' '), vendor, code: code.toUpperCase() }
}

const dfBytes = (line: string) => {
  const c = line.trim().split(/\s+/)
  return c.length >= 4 && !isNaN(+c[1]) ? { total: +c[1] * 1024, used: +c[2] * 1024 } : null
}

export async function androidInfo(serial: string): Promise<AndroidInfo | null> {
  const adb = await findAdb()
  if (!adb) return null
  const r = await run(adb, ['-s', serial, 'shell', SCRIPT], 30_000)
  const lines = r.stdout.split(/\r?\n/)
  const p = new Map<string, string>()
  const bat = new Map<string, string>()
  const mem = new Map<string, number>()
  const sd: { path: string; total: number; used: number }[] = []
  const kv = new Map<string, string>()
  for (const l of lines) {
    let m
    if ((m = /^P ([\w.]+)=(.*)$/.exec(l))) p.set(m[1], m[2].trim())
    else if ((m = /^BAT ([\w ]+):\s*(.*)$/.exec(l))) bat.set(m[1].trim(), m[2].trim())
    else if ((m = /^MEM (\w+):\s*(\d+)/.exec(l))) mem.set(m[1], +m[2] * 1024)
    else if ((m = /^SD (\S+)=(.*)$/.exec(l))) {
      const d = dfBytes(m[2])
      if (d && d.total > 0) sd.push({ path: m[1], ...d })
    } else if ((m = /^([A-Z]+)=(.*)$/.exec(l))) kv.set(m[1], m[2].trim())
  }
  if (!p.size) return null

  const brand = p.get('ro.product.brand') || p.get('ro.product.manufacturer') || ''
  const model = p.get('ro.product.model') || ''
  const market =
    p.get('ro.vendor.oplus.market.name') || p.get('ro.oppo.market.name') || p.get('ro.product.marketname') || p.get('ro.product.vendor.marketname') || p.get('ro.config.marketing_name') || ''
  const skin = p.get('ro.build.version.opporom') || p.get('ro.build.version.oplusrom')
    ? `ColorOS ${p.get('ro.build.version.opporom') || p.get('ro.build.version.oplusrom')}`
    : p.get('ro.miui.ui.version.name')
      ? `MIUI ${p.get('ro.miui.ui.version.name')!.replace(/^V/, '')}`
      : p.get('ro.build.version.oneui')
        ? `One UI ${(+p.get('ro.build.version.oneui')! / 10000).toFixed(1)}`
        : p.get('ro.build.version.emui') || undefined

  const freqs = (kv.get('FREQ') ?? '')
    .split(/\s+/)
    .map(Number)
    .filter((n) => n > 0)
    .map((khz) => khz / 1e6)
  const chip = chipName(p.get('ro.soc.manufacturer') ?? '', p.get('ro.soc.model') ?? '', p.get('ro.board.platform') || p.get('ro.hardware') || '')
  const gpuRaw = (kv.get('GPU') ?? '').replace(/^GLES:\s*/, '')
  const gpuParts = gpuRaw.split(',').map((s) => s.trim())
  const size = /(\d+)x(\d+)/.exec(kv.get('SIZE') ?? '')
  const density = /(\d+)/.exec(kv.get('DENSITY') ?? '')
  const level = Number(bat.get('level') ?? NaN)
  const counter = Number(bat.get('Charge counter') ?? 0) // µAh
  const powered = bat.get('AC powered') === 'true' ? 'AC' : bat.get('USB powered') === 'true' ? 'USB' : bat.get('Wireless powered') === 'true' ? 'Wireless' : null
  const STATUS: Record<string, string> = { '1': 'Unknown', '2': 'Charging', '3': 'Discharging', '4': 'Not charging', '5': 'Full' }
  const HEALTH: Record<string, string> = { '1': 'Unknown', '2': 'Good', '3': 'Overheating', '4': 'Worn out', '5': 'Over voltage', '6': 'Failure', '7': 'Too cold' }
  const data = dfBytes(kv.get('DATA') ?? '')

  return {
    name: market || [brand, model].filter(Boolean).join(' '),
    brand,
    model,
    codename: p.get('ro.product.device') || '',
    android: {
      version: p.get('ro.build.version.release') || '',
      sdk: Number(p.get('ro.build.version.sdk') || 0),
      patch: p.get('ro.build.version.security_patch') || '',
      build: p.get('ro.build.display.id') || '',
      skin
    },
    cpu: {
      name: chip.name,
      code: chip.code,
      cores: Number(kv.get('CORES') || 0),
      clustersGHz: freqs,
      abi: p.get('ro.product.cpu.abi') || ''
    },
    gpu: gpuParts.length >= 2 ? gpuParts[1] : gpuRaw || undefined,
    gpuApi: gpuParts.find((s) => /OpenGL ES/i.test(s))?.replace(/ build.*$/, ''),
    ram: { total: mem.get('MemTotal') ?? 0, available: mem.get('MemAvailable') ?? 0 },
    storage: data ?? { total: 0, used: 0 },
    sd: sd[0] ? { total: sd[0].total, used: sd[0].used, id: sd[0].path.split('/').pop() || '' } : undefined,
    battery: {
      level: isNaN(level) ? null : level,
      status: STATUS[bat.get('status') ?? ''] ?? 'Unknown',
      health: HEALTH[bat.get('health') ?? ''] ?? 'Unknown',
      tempC: bat.get('temperature') ? Number(bat.get('temperature')) / 10 : null,
      voltage: bat.get('voltage') ? Number(bat.get('voltage')) / 1000 : null,
      technology: bat.get('technology') || '',
      // Charge counter is the current charge; dividing by level estimates full capacity.
      capacityMah: counter > 0 && level > 0 ? Math.round(counter / 1000 / (level / 100) / 100) * 100 : null,
      powered
    },
    display: size ? { width: +size[1], height: +size[2], dpi: density ? +density[1] : 0, fps: Number((kv.get('FPS') ?? '').replace('fps=', '')) || null } : undefined,
    kernel: kv.get('KERNEL') || '',
    uptimeSec: Number(kv.get('UPTIME') || 0)
  }
}
