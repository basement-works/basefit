import path from 'node:path'
import { promises as fsp } from 'node:fs'
import type { HistoryItem, ProjectArtifact } from '../shared/types'
import { isExcluded } from './guard'
import { exists, readDir, removePaths, sizeOf } from './fsutil'

/** Build artifacts that are always safe to regenerate, with the manifest that proves it. */
const RULES: { dir: string; kind: string; needs?: string[] }[] = [
  { dir: 'node_modules', kind: 'node_modules' },
  { dir: '.next', kind: 'Next.js build', needs: ['package.json'] },
  { dir: '.nuxt', kind: 'Nuxt build', needs: ['package.json'] },
  { dir: '.svelte-kit', kind: 'SvelteKit build', needs: ['package.json'] },
  { dir: '.turbo', kind: 'Turbo cache', needs: ['package.json'] },
  { dir: '.parcel-cache', kind: 'Parcel cache', needs: ['package.json'] },
  { dir: '.angular', kind: 'Angular cache', needs: ['angular.json'] },
  { dir: 'target', kind: 'Rust target', needs: ['Cargo.toml'] },
  { dir: 'vendor', kind: 'Composer vendor', needs: ['composer.json'] },
  { dir: '.gradle', kind: 'Gradle cache', needs: ['build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts'] },
  { dir: 'build', kind: 'Gradle build', needs: ['build.gradle', 'build.gradle.kts'] },
  { dir: '__pycache__', kind: 'Python bytecode' },
  { dir: '.pytest_cache', kind: 'pytest cache' },
  { dir: 'bin', kind: '.NET bin', needs: ['*.csproj'] },
  { dir: 'obj', kind: '.NET obj', needs: ['*.csproj'] }
]
const RULE_BY_DIR = new Map(RULES.map((r) => [r.dir, r]))
const SKIP = new Set(['.git', '.svn', '.hg', '.idea', '.vscode', 'AppData', '$RECYCLE.BIN', 'System Volume Information', 'Windows', 'Program Files', 'Program Files (x86)'])

let controller: AbortController | null = null
let last = new Map<string, string>()

async function hasManifest(dir: string, needs: string[], names: Set<string>): Promise<boolean> {
  for (const n of needs) {
    if (n.startsWith('*')) {
      const ext = n.slice(1)
      for (const name of names) if (name.endsWith(ext)) return true
    } else if (names.has(n)) return true
  }
  return false
}

async function lastTouched(projectDir: string, names: string[]): Promise<number> {
  let latest = 0
  for (const n of names) {
    if (RULE_BY_DIR.has(n) || n === '.git') continue
    try {
      const st = await fsp.stat(path.join(projectDir, n))
      if (st.mtimeMs > latest) latest = st.mtimeMs
    } catch {}
  }
  return latest
}

export async function scanProjects(roots: string[], emit: (a: ProjectArtifact) => void): Promise<ProjectArtifact[]> {
  controller?.abort()
  controller = new AbortController()
  const signal = controller.signal
  const found: ProjectArtifact[] = []
  const map = new Map<string, string>()

  const visit = async (dir: string, depth: number): Promise<void> => {
    if (signal.aborted || depth > 7 || isExcluded(dir)) return
    const entries = await readDir(dir)
    const names = new Set(entries.map((e) => e.name))
    const subdirs: string[] = []
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue
      const rule = RULE_BY_DIR.get(e.name)
      if (rule && !isExcluded(path.join(dir, e.name)) && (!rule.needs || (await hasManifest(dir, rule.needs, names)))) {
        const full = path.join(dir, e.name)
        const size = await sizeOf(full, signal)
        if (size.bytes < 1024 * 1024 && rule.dir !== 'node_modules') continue
        const a: ProjectArtifact = {
          id: full,
          project: path.basename(dir),
          projectPath: dir,
          kind: rule.kind,
          path: full,
          bytes: size.bytes,
          lastTouched: await lastTouched(dir, [...names])
        }
        found.push(a)
        map.set(a.id, full)
        emit(a)
        continue
      }
      if (SKIP.has(e.name) || (e.name.startsWith('.') && e.name !== '.config')) continue
      subdirs.push(path.join(dir, e.name))
    }
    await Promise.all(subdirs.map((d) => visit(d, depth + 1)))
  }

  for (const root of roots) if (await exists(root)) await visit(root, 0)
  if (!signal.aborted) last = map
  return found
}

export function cancelProjects() {
  controller?.abort()
}

export async function purgeProjects(ids: string[], onProgress: (done: number, freed: number) => void) {
  const paths = ids.map((id) => last.get(id)).filter((p): p is string => !!p)
  let done = 0
  let freed = 0
  let skipped = 0
  const items: HistoryItem[] = []
  for (const p of paths) {
    const r = await removePaths([p])
    freed += r.freed
    if (r.freed) items.push({ label: `${path.basename(path.dirname(p))} · ${path.basename(p)}`, path: p, bytes: r.freed })
    skipped += r.skipped
    onProgress(++done, freed)
  }
  return { freed, removed: done, skipped, items }
}
