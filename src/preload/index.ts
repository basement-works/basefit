import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type {
  CleanProgress,
  CleanResult,
  DeviceSnapshot,
  Drive,
  LensEntry,
  LensUpdate,
  ProjectArtifact,
  ScanCategory,
  ScanProgress,
  Settings,
  SystemInfo,
  AndroidInfo,
  UpdateState,
  StorageReport,
  InstalledApp,
  AppDetail,
  AppFolder,
  BinItem,
  ShadowCopy,
  LostFile,
  DamagedFile,
  DamageScanProgress,
  HiddenItem,
  RepairOutcome,
  RecoveryResult,
  RemoveReply,
  FinderProgress,
  FoundFile,
  DuplicateGroup,
  TrashResult,
  HistoryEntry,
  DevSpace,
  ShrinkResult
} from '../shared/types'

const on =
  <T>(channel: string) =>
  (fn: (payload: T) => void) => {
    const h = (_e: IpcRendererEvent, p: T) => fn(p)
    ipcRenderer.on(channel, h)
    return () => {
      ipcRenderer.removeListener(channel, h)
    }
  }

const api = {
  update: {
    state: (): Promise<UpdateState> => ipcRenderer.invoke('update:state'),
    check: (): Promise<UpdateState> => ipcRenderer.invoke('update:check'),
    download: (): Promise<UpdateState> => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    onState: on<UpdateState>('update:state')
  },
  sys: {
    info: (): Promise<SystemInfo> => ipcRenderer.invoke('sys:info'),
    drives: (): Promise<Drive[]> => ipcRenderer.invoke('sys:drives'),
    reveal: (p: string) => ipcRenderer.invoke('sys:reveal', p),
    open: (url: string) => ipcRenderer.invoke('sys:open', url),
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke('sys:pickFolder'),
    relaunchAdmin: (): Promise<boolean> => ipcRenderer.invoke('sys:relaunchAdmin')
  },
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    set: (patch: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:set', patch)
  },
  junk: {
    scan: (): Promise<ScanCategory[]> => ipcRenderer.invoke('junk:scan'),
    cancel: () => ipcRenderer.invoke('junk:cancel'),
    clean: (selection: Record<string, string[]>, opts: { closeApps: boolean }): Promise<CleanResult & { closedApps: string[] }> => ipcRenderer.invoke('junk:clean', selection, opts),
    onProgress: on<ScanProgress>('junk:progress')
  },
  onCleanProgress: on<CleanProgress>('clean:progress'),
  lens: {
    open: (dir: string): Promise<{ token: number; entries: LensEntry[] }> => ipcRenderer.invoke('lens:open', dir),
    cancel: () => ipcRenderer.invoke('lens:cancel'),
    trash: (p: string): Promise<RemoveReply> => ipcRenderer.invoke('lens:trash', p),
    remove: (p: string): Promise<RemoveReply> => ipcRenderer.invoke('lens:remove', p),
    onUpdate: on<LensUpdate>('lens:update')
  },
  finder: {
    large: (dir: string): Promise<FoundFile[]> => ipcRenderer.invoke('finder:large', dir),
    duplicates: (dir: string): Promise<DuplicateGroup[]> => ipcRenderer.invoke('finder:duplicates', dir),
    cancel: () => ipcRenderer.invoke('finder:cancel'),
    trash: (mode: 'large' | 'duplicates', paths: string[]): Promise<TrashResult> => ipcRenderer.invoke('finder:trash', mode, paths),
    onProgress: on<FinderProgress>('finder:progress')
  },
  history: {
    list: (): Promise<HistoryEntry[]> => ipcRenderer.invoke('history:list'),
    clear: (): Promise<HistoryEntry[]> => ipcRenderer.invoke('history:clear')
  },
  dev: {
    space: (): Promise<DevSpace> => ipcRenderer.invoke('dev:space'),
    clearCache: (): Promise<{ ok: boolean; freed: number }> => ipcRenderer.invoke('dev:clearCache'),
    shrink: (file: string): Promise<ShrinkResult> => ipcRenderer.invoke('dev:shrink', file)
  },
  onGo: on<'clean'>('nav:go'),
  projects: {
    scan: (roots: string[]): Promise<ProjectArtifact[]> => ipcRenderer.invoke('projects:scan', roots),
    cancel: () => ipcRenderer.invoke('projects:cancel'),
    purge: (ids: string[]): Promise<{ freed: number; removed: number; skipped: number }> => ipcRenderer.invoke('projects:purge', ids),
    onFound: on<ProjectArtifact>('projects:found')
  },
  devices: {
    snapshot: (): Promise<DeviceSnapshot> => ipcRenderer.invoke('devices:snapshot'),
    androidInfo: (serial: string): Promise<AndroidInfo | null> => ipcRenderer.invoke('devices:androidInfo', serial),
    scanAndroid: (serial: string): Promise<ScanCategory[]> => ipcRenderer.invoke('devices:scanAndroid', serial),
    cleanAndroid: (serial: string, sel: Record<string, string[]>): Promise<CleanResult> => ipcRenderer.invoke('devices:cleanAndroid', serial, sel),
    scanDrive: (letter: string): Promise<ScanCategory[]> => ipcRenderer.invoke('devices:scanDrive', letter),
    cleanDrive: (letter: string, sel: Record<string, string[]>): Promise<CleanResult> => ipcRenderer.invoke('devices:cleanDrive', letter, sel),
    pair: (hostPort: string, code: string): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('devices:pair', hostPort, code),
    connect: (hostPort: string): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('devices:connect', hostPort),
    disconnect: (serial: string) => ipcRenderer.invoke('devices:disconnect', serial)
  },
  storage: {
    analyze: (drive: string, refresh?: boolean): Promise<StorageReport> => ipcRenderer.invoke('storage:analyze', drive, refresh),
    onUpdate: on<StorageReport>('storage:update')
  },
  apps: {
    list: (): Promise<InstalledApp[]> => ipcRenderer.invoke('apps:list'),
    icon: (p: string): Promise<string | null> => ipcRenderer.invoke('apps:icon', p),
    icons: (paths: string[]): Promise<Record<string, string | null>> => ipcRenderer.invoke('apps:icons', paths),
    detail: (id: string): Promise<AppDetail> => ipcRenderer.invoke('apps:detail', id),
    clearCache: (id: string): Promise<{ freed: number; skipped: number }> => ipcRenderer.invoke('apps:clearCache', id),
    uninstall: (id: string): Promise<{ started: boolean; message?: string }> => ipcRenderer.invoke('apps:uninstall', id),
    force: (id: string): Promise<{ ok: boolean; message?: string }> => ipcRenderer.invoke('apps:force', id),
    isGone: (id: string): Promise<boolean> => ipcRenderer.invoke('apps:isGone', id),
    leftovers: (id: string): Promise<AppFolder[]> => ipcRenderer.invoke('apps:leftovers', id),
    removeLeftovers: (paths: string[]): Promise<{ freed: number; failed: number }> => ipcRenderer.invoke('apps:removeLeftovers', paths),
    reset: (id: string): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('apps:reset', id),
    android: (serial: string, system: boolean): Promise<InstalledApp[]> => ipcRenderer.invoke('apps:android', serial, system),
    androidMeta: (serial: string, pkg: string, version: string): Promise<{ label: string | null; icon: string | null }> => ipcRenderer.invoke('apps:androidMeta', serial, pkg, version),
    androidAction: (serial: string, pkg: string, action: 'cache' | 'data' | 'uninstall'): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('apps:androidAction', serial, pkg, action)
  },
  recovery: {
    bin: (): Promise<BinItem[]> => ipcRenderer.invoke('recovery:bin'),
    restoreBin: (ids: string[]): Promise<RecoveryResult> => ipcRenderer.invoke('recovery:restoreBin', ids),
    shadows: (): Promise<{ admin: boolean; shadows: ShadowCopy[] }> => ipcRenderer.invoke('recovery:shadows'),
    findLost: (folder: string): Promise<LostFile[]> => ipcRenderer.invoke('recovery:findLost', folder),
    cancelLost: () => ipcRenderer.invoke('recovery:cancelLost'),
    restoreLost: (files: { device: string; rel: string }[], toFolder?: string | null): Promise<RecoveryResult> => ipcRenderer.invoke('recovery:restoreLost', files, toFolder),
    scanDamaged: (folder: string): Promise<DamagedFile[]> => ipcRenderer.invoke('recovery:scanDamaged', folder),
    cancelDamaged: () => ipcRenderer.invoke('recovery:cancelDamaged'),
    repairDamaged: (items: { path: string; fix: 'rename' | 'patch'; realExt?: string }[]): Promise<RecoveryResult> => ipcRenderer.invoke('recovery:repairDamaged', items),
    checkDrive: (letter: string, mode: 'scan' | 'repair'): Promise<RepairOutcome> => ipcRenderer.invoke('recovery:checkDrive', letter, mode),
    scanHidden: (letter: string): Promise<HiddenItem[]> => ipcRenderer.invoke('recovery:scanHidden', letter),
    fixHidden: (letter: string, picks: { path: string; action: 'unhide' | 'delete' }[]): Promise<RecoveryResult> => ipcRenderer.invoke('recovery:fixHidden', letter, picks),
    repairWindows: (mode: 'scan' | 'repair'): Promise<RepairOutcome> => ipcRenderer.invoke('recovery:repairWindows', mode),
    winfrInstalled: (): Promise<boolean> => ipcRenderer.invoke('recovery:winfrInstalled'),
    launchWinfr: (source: string, dest: string, mode: 'regular' | 'extensive', filters: string[]): Promise<{ ok: boolean; message: string }> =>
      ipcRenderer.invoke('recovery:launchWinfr', source, dest, mode, filters),
    onProgress: on<DamageScanProgress>('recovery:progress')
  }
}

export type BasefitApi = typeof api
contextBridge.exposeInMainWorld('basefit', api)
