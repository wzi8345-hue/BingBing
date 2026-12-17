import { basename, join } from 'node:path'
import type {
  TeamHubBranchCounts,
  TeamHubBranchOverview,
  TeamHubBranchRepoOption,
  TeamHubBranchStatusKind
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  fetchOrcaWorktrees,
  mapConcurrent,
  parsePorcelainWorktrees,
  pathExists,
  readActiveAgentLocks,
  readTaskWorktreeMergeMap,
  readTeamRepoPath,
  resolvePrimaryBranch,
  runGit,
  type OrcaWorktreeRow
} from './team-hub-branches-git'
import { inspectOneWorktree } from './team-hub-branches-inspect'
import { resolveModRepoRoot } from './team-hub-release-query'

const STATUS_SORT_ORDER: Record<TeamHubBranchStatusKind, number> = {
  unmerged: 0,
  dirty: 1,
  active: 2,
  merged: 3,
  'squash-merged': 4,
  detached: 5,
  prunable: 6
}

export async function getTeamHubBranchOverview(
  requestedRepoPath?: string
): Promise<TeamHubBranchOverview> {
  const startedAt = Date.now()
  const [teamRepo, modRepo, orcaRows, activeLocks, taskMergeMap] = await Promise.all([
    readTeamRepoPath(),
    resolveModRepoRoot().catch(() => ''),
    fetchOrcaWorktrees(),
    readActiveAgentLocks(),
    readTaskWorktreeMergeMap()
  ])

  const repoPathSet = new Set<string>()
  const repoCandidates: string[] = []
  const addRepo = (p: string | null | undefined): void => {
    const clean = p?.trim().replace(/\/+$/, '') || ''
    if (clean && !repoPathSet.has(clean)) {
      repoPathSet.add(clean)
      repoCandidates.push(clean)
    }
  }
  addRepo(teamRepo)
  for (const row of orcaRows) {
    if (row.isMainWorktree && row.path) {
      addRepo(row.path)
    }
  }
  addRepo(modRepo)

  const repos: TeamHubBranchRepoOption[] = []
  for (const rp of repoCandidates) {
    if (await pathExists(join(rp, '.git'))) {
      repos.push({
        path: rp,
        name: basename(rp),
        baseBranch: await resolvePrimaryBranch(rp),
        isTeamRepo: rp === teamRepo?.replace(/\/+$/, '')
      })
    }
  }

  const targetRepo =
    (requestedRepoPath && repos.find((r) => r.path === requestedRepoPath)?.path) ||
    repos[0]?.path ||
    teamRepo ||
    ''

  const emptyCounts: TeamHubBranchCounts = {
    total: 0,
    unmerged: 0,
    dirty: 0,
    merged: 0,
    prunable: 0,
    detached: 0,
    active: 0
  }

  if (!targetRepo) {
    return {
      repoPath: '',
      repoName: '未发现 Git 仓库',
      baseBranch: 'main',
      baseHeadSha: '',
      baseDirtyCount: 0,
      baseDirtyFiles: [],
      repos,
      counts: emptyCounts,
      items: [],
      scannedAt: new Date().toLocaleTimeString(),
      scanMs: Date.now() - startedAt,
      error: '未找到有效的本地 Git 主仓库路径（~/.orca/team-repo）。'
    }
  }

  const baseBranch = await resolvePrimaryBranch(targetRepo)
  const [headRes, baseTreeRes, baseStatusRes, wtListRes] = await Promise.all([
    runGit(targetRepo, ['rev-parse', '--short', baseBranch]),
    runGit(targetRepo, ['rev-parse', `${baseBranch}^{tree}`]),
    runGit(targetRepo, ['status', '--porcelain']),
    runGit(targetRepo, ['worktree', 'list', '--porcelain'])
  ])
  const baseTreeSha = baseTreeRes.ok ? baseTreeRes.stdout.trim() : ''

  const baseDirtyFiles = baseStatusRes.ok
    ? baseStatusRes.stdout
        .split('\n')
        .map((l) => l.trimEnd())
        .filter(Boolean)
    : []

  const orcaByPath = new Map<string, OrcaWorktreeRow>()
  for (const row of orcaRows) {
    if (row.path) {
      orcaByPath.set(row.path.replace(/\/+$/, ''), row)
    }
  }

  const normTarget = targetRepo.replace(/\/+$/, '')
  const rawWorktrees = parsePorcelainWorktrees(wtListRes.stdout).filter(
    (w) => w.path.replace(/\/+$/, '') !== normTarget
  )

  const repoHasTeamTasks = rawWorktrees.some((w) => taskMergeMap.has(w.path.replace(/\/+$/, '')))
  const items = await mapConcurrent(rawWorktrees, 10, (wt) =>
    inspectOneWorktree({
      wt,
      repoPath: targetRepo,
      baseBranch,
      baseTreeSha,
      repoHasTeamTasks,
      orcaByPath,
      activeLocks,
      taskMergeMap
    })
  )

  items.sort((a, b) => {
    const extDiff = Number(Boolean(a.isExternalWorktree)) - Number(Boolean(b.isExternalWorktree))
    if (extDiff !== 0) {
      return extDiff
    }
    const rankDiff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status]
    if (rankDiff !== 0) {
      return rankDiff
    }
    return b.unappliedCount - a.unappliedCount || a.displayName.localeCompare(b.displayName)
  })

  const counts: TeamHubBranchCounts = {
    total: items.length,
    unmerged: items.filter(
      (i) => !i.isExternalWorktree && (i.status === 'unmerged' || i.unappliedCount > 0)
    ).length,
    dirty: items.filter((i) => !i.isExternalWorktree && i.dirtyCount > 0).length,
    merged: items.filter((i) => i.status === 'merged' || i.status === 'squash-merged').length,
    prunable: items.filter((i) => i.status === 'prunable').length,
    detached: items.filter((i) => i.status === 'detached').length,
    active: items.filter((i) => i.isActiveLocked).length
  }

  return {
    repoPath: targetRepo,
    repoName: basename(targetRepo),
    baseBranch,
    baseHeadSha: headRes.stdout.trim(),
    baseDirtyCount: baseDirtyFiles.length,
    baseDirtyFiles: baseDirtyFiles.slice(0, 20),
    repos,
    counts,
    items,
    scannedAt: new Date().toLocaleTimeString(),
    scanMs: Date.now() - startedAt,
    error: wtListRes.ok ? null : wtListRes.stderr.trim() || '读取 git worktree 失败'
  }
}
