import { shell } from 'electron'
import type { RemoveReply } from '../shared/types'
import { isExcluded, protectedReason } from './guard'
import { exists, sizeOf } from './fsutil'

/**
 * Moves something a person picked to the Recycle Bin. Windows refuses when it can't be kept
 * there (USB sticks, network drives, files bigger than the bin): that is reported as `no-bin`,
 * never turned into a permanent delete on its own.
 */
export async function moveToBin(p: string): Promise<RemoveReply> {
  if (isExcluded(p)) return { ok: false, bytes: 0, reason: 'excluded' }
  if (protectedReason(p, { strict: true })) return { ok: false, bytes: 0, reason: 'protected' }
  if (!(await exists(p))) return { ok: false, bytes: 0, reason: 'gone' }
  const { bytes } = await sizeOf(p)
  try {
    await shell.trashItem(p)
    return { ok: true, bytes }
  } catch {
    return { ok: false, bytes: 0, reason: 'no-bin' }
  }
}
