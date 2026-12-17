import { execFile } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { getTeamHubSnapshot } from './team-hub-board-client'
import { MODEL_CMD_ENV } from './team-hub-models-discovery'

const execFileAsync = promisify(execFile)
const HOME = homedir()
const TEAM_REPO_FILE = join(HOME, '.orca', 'team-repo')
const TEAM_QUEUE_FILE = join(HOME, '.orca', 'team-queue.json')
const ORCHESTRATION_DB_FILE = join(
  HOME,
  'Library',
  'Application Support',
  'orca',
  'orchestration.db'
)
const ORCA_BIN = process.env.ORCA?.trim() || '/opt/homebrew/bin/orca'

export type TaskWorktreeMergeInfo = {
  taskId: string
  mergedSha: string | null
  mergedAt: string | null
}

export type OrcaWorktreeRow = {
  path?: string
  displayName?: string
  isMainWorktree?: boolean
  branch?: string
}

export type RawGitWorktree = {
  path: string
  head: string
  branch: string | null
  prunable: boolean
}

export async function pathExists(p: string): Promise<boolean> {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

export async function runGit(
  cwd: string,
  args: string[],
  timeout = 10_000
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync('git', ['-C', cwd, ...args], {
      env: MODEL_CMD_ENV,
      timeout,
      maxBuffer: 4 * 1024 * 1024
    })
    return { ok: true, stdout, stderr }
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string }
    return { ok: false, stdout: e.stdout || '', stderr: e.stderr || e.message || '' }
  }
}

export async function resolvePrimaryBranch(repoPath: string): Promise<string> {
  const cur = await runGit(repoPath, ['symbolic-ref', '--short', '-q', 'HEAD'])
  if (cur.ok && cur.stdout.trim()) {
    return cur.stdout.trim()
  }
  for (const cand of ['main', 'master']) {
    const check = await runGit(repoPath, ['show-ref', '--verify', '--quiet', `refs/heads/${cand}`])
    if (check.ok) {
      return cand
    }
  }
  return 'main'
}

export async function readTeamRepoPath(): Promise<string | null> {
  try {
    const line = (await readFile(TEAM_REPO_FILE, 'utf8')).split(/\r?\n/)[0]?.trim() || ''
    if (line && (await pathExists(line))) {
      return line
    }
  } catch {
    // ignore
  }
  return null
}

export async function fetchOrcaWorktrees(): Promise<OrcaWorktreeRow[]> {
  try {
    const { stdout } = await execFileAsync(ORCA_BIN, ['worktree', 'list', '--json'], {
      env: MODEL_CMD_ENV,
      timeout: 8000,
      maxBuffer: 6 * 1024 * 1024
    })
    const idx = stdout.indexOf('{')
    if (idx === -1) {
      return []
    }
    const parsed = JSON.parse(stdout.slice(idx)) as { result?: { worktrees?: OrcaWorktreeRow[] } }
    return Array.isArray(parsed.result?.worktrees) ? parsed.result.worktrees : []
  } catch {
    return []
  }
}

export async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = Array.from({ length: items.length })
  let cursor = 0
  const worker = async (): Promise<void> => {
    while (cursor < items.length) {
      const idx = cursor
      cursor += 1
      results[idx] = await fn(items[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return results
}

export function parsePorcelainWorktrees(stdout: string): RawGitWorktree[] {
  const blocks = stdout
    .trim()
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean)
  const out: RawGitWorktree[] = []
  for (const block of blocks) {
    let path = ''
    let head = ''
    let branch: string | null = null
    let prunable = false
    for (const line of block.split('\n')) {
      if (line.startsWith('worktree ')) {
        path = line.slice(9).trim()
      } else if (line.startsWith('HEAD ')) {
        head = line.slice(5, 13).trim()
      } else if (line.startsWith('branch ')) {
        branch = line
          .slice(7)
          .trim()
          .replace(/^refs\/heads\//, '')
      } else if (line.startsWith('prunable')) {
        prunable = true
      }
    }
    if (path) {
      out.push({ path, head, branch, prunable })
    }
  }
  return out
}

export async function readActiveAgentLocks(): Promise<Map<string, string>> {
  const locks = new Map<string, string>()
  try {
    const snap = await getTeamHubSnapshot()
    if (snap.coordinator?.worktreePath && snap.coordinator.connected) {
      locks.set(snap.coordinator.worktreePath.replace(/\/+$/, ''), '钢铁侠 · Kiro 活跃总控')
    }
    for (const w of snap.workers) {
      const st = (w.workerState || w.dispatchStatus || '').toLowerCase()
      const live = st === 'working' || st === 'active' || st === 'running' || st === 'starting'
      if (live && w.worktreePath) {
        locks.set(w.worktreePath.replace(/\/+$/, ''), `${w.agent} 活跃执行中`)
      }
    }
  } catch {
    // ignore if board offline
  }
  return locks
}

type QueueWatchEntry = {
  runId?: string | null
  mergedSha?: string | null
  mergedAt?: string | null
}

/**
 * Map each Orca Team worktree path to its LATEST owning parent task and whether the
 * coordinator already merged that task into main (`team --mark-merged` / `/done`).
 */
export async function readTaskWorktreeMergeMap(): Promise<Map<string, TaskWorktreeMergeInfo>> {
  const result = new Map<string, TaskWorktreeMergeInfo>()
  let watches: Record<string, QueueWatchEntry> = {}
  try {
    const raw = JSON.parse(await readFile(TEAM_QUEUE_FILE, 'utf8')) as {
      watches?: Record<string, QueueWatchEntry>
    }
    if (raw.watches && typeof raw.watches === 'object') {
      watches = raw.watches
    }
  } catch {
    return result
  }

  if (!(await pathExists(ORCHESTRATION_DB_FILE))) {
    return result
  }

  const byRunId = new Map<string, { taskId: string; entry: QueueWatchEntry }>()
  for (const [tid, entry] of Object.entries(watches)) {
    if (entry.runId) {
      byRunId.set(entry.runId, { taskId: tid, entry })
    }
  }

  try {
    const sql =
      "SELECT wd.worktree_id || char(9) || COALESCE(t.parent_id, dc.task_id, '') || char(9) || COALESCE(dc.run_id, '') " +
      'FROM worker_dispatches wd ' +
      'JOIN dispatch_contexts dc ON dc.id = wd.dispatch_id ' +
      'LEFT JOIN tasks t ON t.id = dc.task_id ' +
      'WHERE wd.worktree_id IS NOT NULL ' +
      'ORDER BY wd.created_at ASC;'
    const { stdout } = await execFileAsync('sqlite3', ['-readonly', ORCHESTRATION_DB_FILE, sql], {
      env: MODEL_CMD_ENV,
      timeout: 5000,
      maxBuffer: 4 * 1024 * 1024
    })
    for (const line of stdout.split('\n')) {
      if (!line.trim()) {
        continue
      }
      const [wtId = '', rawParent = '', runId = ''] = line.split('\t')
      const wtPath = (wtId.includes('::') ? wtId.split('::', 2)[1] : wtId)
        .trim()
        .replace(/\/+$/, '')
      if (!wtPath) {
        continue
      }
      let parentId = rawParent.trim()
      let watch = parentId ? watches[parentId] : undefined
      if (!watch && runId && byRunId.has(runId)) {
        const hit = byRunId.get(runId)
        if (hit) {
          parentId = hit.taskId
          watch = hit.entry
        }
      }
      if (parentId) {
        result.set(wtPath, {
          taskId: parentId,
          mergedSha: watch?.mergedSha || null,
          mergedAt: watch?.mergedAt || null
        })
      }
    }
  } catch {
    // ignore if sqlite3 unavailable or db locked
  }
  return result
}
