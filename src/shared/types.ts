export type Safety = 'safe' | 'review'
export type CategoryGroup = 'system' | 'browsers' | 'apps' | 'developer' | 'review'

export interface ScanItem {
  id: string
  label: string
  detail?: string
  path?: string
  bytes: number
  count: number
  /** Optional app icon (data URL) for app-based items. */
  icon?: string
}

export interface ScanCategory {
  id: string
  name: string
  description: string
  group: CategoryGroup
  safety: Safety
  requiresAdmin: boolean
  defaultSelected: boolean
  /** Running apps that may hold files open (display names). */
  runningApps: string[]
  /** Review items go to the Recycle Bin instead of being removed outright. */
  disposal: 'delete' | 'trash' | 'special'
  /** Items are shown for insight but can only be cleaned together. */
  atomic?: boolean
  /** Short explanation shown with the category. */
  note?: string
  items: ScanItem[]
  bytes: number
}

export type ScanProgress =
  | { kind: 'category-start'; id: string; name: string; group: CategoryGroup }
  | { kind: 'category-done'; category: ScanCategory }

export interface CleanRequest {
  scope: string
  /** categoryId -> selected item ids */
  selection: Record<string, string[]>
}

export interface CleanProgress {
  done: number
  total: number
  label: string
  freed: number
}

export interface CleanResult {
  freed: number
  removed: number
  skipped: number
  skippedSamples: string[]
  durationMs: number
}

export interface Drive {
  letter: string
  label: string
  fileSystem: string
  total: number
  free: number
  kind: 'fixed' | 'removable' | 'usb' | 'network' | 'other'
}

export interface LensEntry {
  name: string
  path: string
  isDir: boolean
  bytes: number
  files: number
  modified: number
  pending: boolean
  /** Protected or excluded: can be looked at, not removed. */
  locked?: boolean
}

export interface LensUpdate {
  token: number
  path: string
  entry: LensEntry
}

export interface ProjectArtifact {
  id: string
  project: string
  projectPath: string
  kind: string
  path: string
  bytes: number
  lastTouched: number
}

export interface AndroidDevice {
  serial: string
  state: 'device' | 'unauthorized' | 'offline' | string
  model: string
  manufacturer: string
  android: string
  wireless: boolean
  storage?: { total: number; used: number }
  battery?: number
}

export interface PortableDevice {
  id: string
  name: string
  manufacturer: string
  kind: 'iphone' | 'android-mtp' | 'camera' | 'other'
}

export interface BluetoothDevice {
  id: string
  name: string
  connected: boolean | null
  kind: 'phone' | 'audio' | 'input' | 'other'
}

export interface DeviceSnapshot {
  adbAvailable: boolean
  adbPath: string | null
  android: AndroidDevice[]
  removable: Drive[]
  portable: PortableDevice[]
  bluetooth: BluetoothDevice[]
}

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  downloadsAgeDays: number
  projectRoots: string[]
  adbPath: string
  deepClean: boolean
  onboarded: boolean
  /** Stay in the tray, start with Windows and warn when a drive runs low. */
  watch: boolean
  watchAsked: boolean
  /** Folders Basefit never removes anything from. */
  excluded: string[]
  stats: { totalFreed: number; cleans: number; lastCleanAt: number | null }
}

export interface SystemInfo {
  isAdmin: boolean
  user: string
  host: string
  os: string
}

/* ---------- Storage insight ---------- */

export type StorageKind = 'system' | 'apps' | 'appdata' | 'documents' | 'media' | 'downloads' | 'developer' | 'swap' | 'bin' | 'folder' | 'other'

export interface StorageSegment {
  id: string
  label: string
  kind: StorageKind
  bytes: number
  /** Plain-language reason this takes space. */
  why: string
  /** Where the user can act on it. */
  action?: { view: 'clean' | 'lens' | 'apps' | 'projects'; label: string; path?: string }
  paths: string[]
  pending: boolean
}

export interface StorageReport {
  drive: string
  total: number
  free: number
  segments: StorageSegment[]
  done: boolean
  /** Missing until there is an earlier measurement to compare with. */
  changes?: StorageChanges
}

export interface StorageChange {
  label: string
  /** Which part of the drive it belongs to. */
  area: string
  path?: string
  delta: number
}

export interface StorageChanges {
  since: number
  net: number
  items: StorageChange[]
}

/* ---------- History ---------- */

export interface HistoryItem {
  label: string
  path?: string
  bytes: number
}

export interface HistoryEntry {
  id: string
  at: number
  title: string
  bytes: number
  /** Moved to the Recycle Bin: can come back, and still uses space. */
  bin: boolean
  items: HistoryItem[]
}

/* ---------- Large files & duplicates ---------- */

export type RemoveReason = 'protected' | 'excluded' | 'no-bin' | 'gone' | 'failed' | 'changed' | 'last-copy'

export interface RemoveReply {
  ok: boolean
  bytes: number
  reason?: RemoveReason
}

export interface FoundFile {
  path: string
  name: string
  dir: string
  bytes: number
  modified: number
}

export interface DuplicateGroup {
  id: string
  /** Size of one copy. */
  bytes: number
  /** The first is the one Basefit suggests keeping. */
  files: FoundFile[]
}

export interface FinderProgress {
  mode: 'large' | 'duplicates'
  found: number
  bytes: number
  current: string
}

export interface TrashResult {
  moved: FoundFile[]
  bytes: number
  failed: { path: string; reason: RemoveReason }[]
}

/* ---------- Docker & WSL ---------- */

export interface DevDisk {
  name: string
  kind: 'docker' | 'wsl'
  path: string
  bytes: number
}

export interface DevSpace {
  disks: DevDisk[]
  /** Docker build cache that can be cleared; 0 when Docker isn't running. */
  buildCache: number
}

export interface ShrinkResult {
  state: 'done' | 'failed' | 'declined'
  freed: number
}

/* ---------- Apps ---------- */

export interface InstalledApp {
  id: string
  name: string
  publisher: string
  version: string
  /** bytes, 0 if unknown */
  size: number
  installedAt: number | null
  source: 'win32' | 'store' | 'android'
  system?: boolean
  location?: string
  iconPath?: string
  /** Android only */
  dataBytes?: number
  cacheBytes?: number
  canUninstall: boolean
}

export interface AppFolder {
  path: string
  bytes: number
  kind: 'data' | 'cache' | 'install'
}

export interface AppDetail {
  id: string
  folders: AppFolder[]
  cacheBytes: number
  dataBytes: number
}

/* ---------- Phone details ---------- */

export interface AndroidInfo {
  name: string
  brand: string
  model: string
  codename: string
  android: { version: string; sdk: number; patch: string; build: string; skin?: string }
  cpu: { name: string; code: string; cores: number; clustersGHz: number[]; abi: string }
  gpu?: string
  gpuApi?: string
  ram: { total: number; available: number }
  storage: { total: number; used: number }
  sd?: { total: number; used: number; id: string }
  battery: {
    level: number | null
    status: string
    health: string
    tempC: number | null
    voltage: number | null
    technology: string
    capacityMah: number | null
    powered: 'AC' | 'USB' | 'Wireless' | null
  }
  display?: { width: number; height: number; dpi: number; fps: number | null }
  kernel: string
  uptimeSec: number
}

/* ---------- Updates ---------- */

export interface UpdateState {
  status: 'unsupported' | 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'
  current: string
  version?: string
  notes?: string
  releaseDate?: string
  progress?: { percent: number; transferred: number; total: number; bytesPerSecond: number }
  error?: string
  checkedAt?: number
}

/* ---------- Recovery (experimental) ---------- */

export interface BinItem {
  /** Full path of the $R… payload inside $Recycle.Bin — the restore handle. */
  id: string
  name: string
  original: string
  bytes: number
  deletedAt: number
  isDir: boolean
}

export interface ShadowCopy {
  device: string
  drive: string
  createdAt: number
}

export interface LostFile {
  /** Path relative to the drive root, e.g. Users\me\Documents\a.docx */
  rel: string
  original: string
  bytes: number
  modifiedAt: number
  device: string
  snapshotAt: number
  /** missing: gone now; emptied: exists now but is empty while the snapshot copy isn't */
  state: 'missing' | 'emptied'
}

export type DamageKind = 'empty' | 'zeroed' | 'mismatch' | 'truncated' | 'unknown' | 'unreadable'

export interface DamagedFile {
  path: string
  name: string
  bytes: number
  problem: DamageKind
  detail: string
  /** rename: give it the extension its content really has; patch: write a repaired copy */
  fix: 'rename' | 'patch' | null
  realExt?: string
}

export interface DamageScanProgress {
  scanned: number
  found: number
  current: string
}

export interface HiddenItem {
  path: string
  name: string
  isDir: boolean
  kind: 'hidden' | 'shortcut' | 'script' | 'autorun' | 'fragments'
  action: 'unhide' | 'delete'
  detail: string
}

export interface RepairOutcome {
  ok: boolean
  /** 'declined' when the UAC prompt was refused */
  state: 'clean' | 'fixed' | 'problems' | 'scheduled' | 'failed' | 'declined'
  summary: string
  output: string
}

export interface RecoveryResult {
  done: number
  failed: { path: string; reason: string }[]
  written?: string[]
}
