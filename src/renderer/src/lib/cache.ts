/**
 * Tiny persistent cache for "show last known, refresh in background" rendering.
 * Per-viewer convenience only: every read/write is guarded and the app works without it.
 */
const PREFIX = 'basefit:'

export function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Quota or disabled storage: drop the oldest folder snapshots and try once more.
    try {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX + 'lens:'))
      keys.slice(0, Math.ceil(keys.length / 2)).forEach((k) => localStorage.removeItem(k))
      localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {}
  }
}
