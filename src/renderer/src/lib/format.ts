const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function bytes(n: number, digits?: number): string {
  if (!n || n < 0) return '0 B'
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const v = n / 1024 ** i
  const d = digits ?? (i === 0 ? 0 : v >= 100 ? 0 : v >= 10 ? 1 : 1)
  return `${v.toFixed(d)} ${UNITS[i]}`
}

/** Splits "4.2 GB" into number and unit for typographic treatment. */
export function bytesParts(n: number): [string, string] {
  const [v, u] = bytes(n).split(' ')
  return [v, u]
}

export function count(n: number, word: string): string {
  return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`
}

export function ago(ms: number): string {
  if (!ms) return '—'
  const d = (Date.now() - ms) / 1000
  if (d < 60) return 'just now'
  if (d < 3600) return `${Math.round(d / 60)} min ago`
  if (d < 86400) return `${Math.round(d / 3600)} h ago`
  const days = Math.round(d / 86400)
  if (days < 45) return `${days} day${days === 1 ? '' : 's'} ago`
  const months = Math.round(days / 30)
  if (months < 18) return `${months} months ago`
  return `${Math.round(days / 365)} years ago`
}

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

/** "164 / 174 GB" — both numbers in the total's unit, so the ratio reads instantly. */
export function usedOf(used: number, total: number): string {
  if (!total) return '—'
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(total) / Math.log(1024)))
  const f = (n: number) => {
    const v = n / 1024 ** i
    return v >= 100 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, '')
  }
  return `${f(used)} / ${f(total)} ${UNITS[i]}`
}
