/**
 * Keeps bars and rings legible: the biggest few parts get their own colour, and everything
 * too small to see (or beyond the first few) is folded into one calm "rest" segment.
 */
export function compact<T extends { id: string; bytes: number }>(items: T[], total: number, max = 8, minShare = 0.012) {
  const keep: T[] = []
  let rest = 0
  let restCount = 0
  for (const s of [...items].sort((a, b) => b.bytes - a.bytes)) {
    if (keep.length < max && total > 0 && s.bytes / total >= minShare) keep.push(s)
    else if (s.bytes > 0) {
      rest += s.bytes
      restCount++
    }
  }
  return { keep, rest, restCount }
}
