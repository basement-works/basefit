import { create } from 'zustand'
import type { CleanProgress, CleanResult, Drive, ScanCategory, Settings, SystemInfo, UpdateState } from '@shared/types'
import { api } from './api'
import { defaultSelection, type Selection } from '@/components/Results'

export type View = 'overview' | 'storage' | 'clean' | 'apps' | 'lens' | 'projects' | 'devices' | 'recovery' | 'settings'

interface AppState {
  view: View
  go: (v: View, lensPath?: string) => void
  lensStart: string | null
  /** Bumps on every go('lens', path), so a mounted Space Lens reopens even the same path. */
  lensReq: number
  info: SystemInfo | null
  settings: Settings | null
  drives: Drive[]
  deviceCount: number
  load: () => Promise<void>
  refreshDrives: () => Promise<void>
  updateSettings: (p: Partial<Settings>) => Promise<void>
  setDeviceCount: (n: number) => void
  tour: boolean
  update: UpdateState | null
  setTour: (v: boolean) => void
  /** Recovery jobs in flight (scans, repairs) — drives the sidebar dot. */
  recoveryJobs: string[]
  setRecoveryJob: (id: string, on: boolean) => void

  // PC clean flow lives in the store so it survives switching tabs.
  phase: 'idle' | 'scanning' | 'results' | 'cleaning' | 'done'
  scanning: { id: string; name: string }[]
  categories: ScanCategory[]
  selection: Selection
  progress: CleanProgress | null
  result: CleanResult | null
  lastScanAt: number | null
  scan: () => Promise<void>
  cancelScan: () => void
  setSelection: (s: Selection) => void
  clean: (opts?: { closeApps: boolean }) => Promise<void>
  reset: () => void
}

export const useApp = create<AppState>((set, get) => ({
  view: 'overview',
  lensStart: null,
  lensReq: 0,
  go: (view, lensPath) => set(lensPath ? { view, lensStart: lensPath, lensReq: get().lensReq + 1 } : { view }),
  info: null,
  settings: null,
  drives: [],
  deviceCount: 0,
  async load() {
    api.update.onState((update) => set({ update }))
    api.onGo((view) => set({ view }))
    api.update.state().then((update) => set({ update }))
    // Each piece renders as soon as it arrives; drives (PowerShell) are the slowest.
    await Promise.all([
      api.settings.get().then((settings) => set({ settings })),
      api.sys.info().then((info) => set({ info })),
      api.sys.drives().then((drives) => set({ drives }))
    ])
  },
  async refreshDrives() {
    set({ drives: await api.sys.drives() })
  },
  async updateSettings(p) {
    set({ settings: await api.settings.set(p) })
  },
  setDeviceCount: (deviceCount) => set({ deviceCount }),
  tour: false,
  update: null,
  setTour: (tour) => set({ tour }),
  recoveryJobs: [],
  setRecoveryJob: (id, on) => set((s) => ({ recoveryJobs: on ? [...new Set([...s.recoveryJobs, id])] : s.recoveryJobs.filter((x) => x !== id) })),

  phase: 'idle',
  scanning: [],
  categories: [],
  selection: {},
  progress: null,
  result: null,
  lastScanAt: null,
  async scan() {
    set({ phase: 'scanning', categories: [], scanning: [], result: null })
    const off = api.junk.onProgress((p) => {
      if (p.kind === 'category-start') set((s) => ({ scanning: [...s.scanning, { id: p.id, name: p.name }] }))
      else
        set((s) => ({
          scanning: s.scanning.filter((x) => x.id !== p.category.id),
          categories: p.category.bytes > 0 ? [...s.categories, p.category] : s.categories
        }))
    })
    try {
      const cats = await api.junk.scan()
      if (get().phase !== 'scanning') return
      set({ phase: 'results', categories: cats, selection: defaultSelection(cats), lastScanAt: Date.now() })
    } finally {
      off()
    }
  },
  cancelScan() {
    api.junk.cancel()
    set({ phase: 'idle', scanning: [], categories: [] })
  },
  setSelection: (selection) => set({ selection }),
  async clean(opts = { closeApps: false }) {
    set({ phase: 'cleaning', progress: null })
    const off = api.onCleanProgress((progress) => set({ progress }))
    try {
      const result = await api.junk.clean(get().selection, opts)
      set({ phase: 'done', result, categories: [] })
      get().refreshDrives()
      set({ settings: await api.settings.get() })
    } finally {
      off()
    }
  },
  reset: () => set({ phase: 'idle', result: null, categories: [], selection: {} })
}))
