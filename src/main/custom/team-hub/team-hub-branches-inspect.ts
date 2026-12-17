import { basename } from 'node:path'
import type {
  TeamHubBranchCommitItem,
  TeamHubBranchStatusKind,
  TeamHubBranchWorktreeItem
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  pathExists,
  runGit,
  type OrcaWorktreeRow,
  type RawGitWorktree,
  type TaskWorktreeMergeInfo
} from './team-hub-branches-git'

export async function inspectOneWorktree(params: {
  wt: RawGitWorktree
  repoPath: string
  baseBranch: string
  baseTreeSha: string
  repoHasTeamTasks: boolean
  orcaByPath: Map<string, OrcaWorktreeRow>
  activeLocks: Map<string, string>
  taskMergeMap: Map<string, TaskWorktreeMergeInfo>
}): Promise<TeamHubBranchWorktreeItem> {
  const {
    wt,
    repoPath,
    baseBranch,
    baseTreeSha,
    repoHasTeamTasks,
    orcaByPath,
    activeLocks,
    taskMergeMap
  } = params
  const normPath = wt.path.replace(/\/+$/, '')
  const orcaRow = orcaByPath.get(normPath)
  const taskInfo = taskMergeMap.get(normPath)
  const isExternalWorktree =
    !taskInfo && (repoHasTeamTasks || (!orcaRow && !normPath.includes('/orca/workspaces/')))
  const taskMerged = Boolean(taskInfo?.mergedSha)
  const taskMergedSha = taskInfo?.mergedSha ? taskInfo.mergedSha.slice(0, 7) : null
  const folderName = basename(normPath)
  const displayName = orcaRow?.displayName?.trim() || folderName
  const activeReason = activeLocks.get(normPath) ?? null
  const isActiveLocked = Boolean(activeReason)

  const dirExists = !wt.prunable && (await pathExists(wt.path))
  let dirtyFiles: string[] = []
  if (dirExists) {
    const stRes = await runGit(wt.path, ['status', '--porcelain'], 6000)
    if (stRes.ok && stRes.stdout.trim()) {
      dirtyFiles = stRes.stdout
        .split('\n')
        .map((l) => l.trimEnd())
        .filter(Boolean)
    }
  }
  const dirtyCount = dirtyFiles.length

  let aheadCount = 0
  let behindCount = 0
  let unappliedCount = 0
  let recentCommits: TeamHubBranchCommitItem[] = []
  let changedFiles: string[] = []

  if (wt.branch && !wt.prunable) {
    const lr = await runGit(repoPath, [
      'rev-list',
      '--left-right',
      '--count',
      `${baseBranch}...${wt.branch}`
    ])
    if (lr.ok) {
      const [behindStr, aheadStr] = lr.stdout.trim().split(/\s+/)
      behindCount = Number.parseInt(behindStr || '0', 10) || 0
      aheadCount = Number.parseInt(aheadStr || '0', 10) || 0
    }
    if (aheadCount > 0) {
      const cherry = await runGit(repoPath, ['cherry', baseBranch, wt.branch])
      unappliedCount = cherry.ok
        ? cherry.stdout.split('\n').filter((l) => l.startsWith('+ ')).length
        : aheadCount
      if (unappliedCount > 0 && baseTreeSha) {
        const mt = await runGit(repoPath, ['merge-tree', '--write-tree', baseBranch, wt.branch])
        const mergedTree = mt.ok ? mt.stdout.split('\n')[0]?.trim() : ''
        if (mergedTree && mergedTree === baseTreeSha) {
          unappliedCount = 0
        }
      }
      const logRes = await runGit(repoPath, [
        'log',
        '-n',
        '8',
        '--format=%h%x09%s%x09%cr%x09%an',
        `${baseBranch}..${wt.branch}`
      ])
      if (logRes.ok && logRes.stdout.trim()) {
        recentCommits = logRes.stdout
          .trim()
          .split('\n')
          .map((line) => {
            const [sha = '', subject = '', relativeTime = '', author = ''] = line.split('\t')
            return { sha, subject, relativeTime, author }
          })
      }
      const diffRes = await runGit(repoPath, [
        'diff',
        '--name-only',
        `${baseBranch}...${wt.branch}`
      ])
      if (diffRes.ok && diffRes.stdout.trim()) {
        changedFiles = diffRes.stdout.trim().split('\n').filter(Boolean)
      }
    }
  }

  let status: TeamHubBranchStatusKind = 'merged'
  if (wt.prunable || !dirExists) {
    status = 'prunable'
  } else if (isActiveLocked) {
    status = 'active'
  } else if (!wt.branch) {
    status = dirtyCount > 0 ? 'dirty' : 'detached'
  } else if (taskMerged) {
    status = dirtyCount > 0 ? 'dirty' : aheadCount > 0 ? 'squash-merged' : 'merged'
  } else if (unappliedCount > 0) {
    status = 'unmerged'
  } else if (dirtyCount > 0) {
    status = 'dirty'
  } else if (aheadCount > 0 && unappliedCount === 0) {
    status = 'squash-merged'
  } else {
    status = 'merged'
  }

  return {
    path: wt.path,
    folderName,
    displayName,
    orcaManaged: Boolean(orcaRow),
    branch: wt.branch,
    headSha: wt.head,
    status,
    isActiveLocked,
    activeReason,
    aheadCount,
    unappliedCount: taskMerged ? 0 : unappliedCount,
    behindCount,
    dirtyCount,
    dirtyFiles: dirtyFiles.slice(0, 25),
    recentCommits,
    changedFilesCount: changedFiles.length,
    changedFiles: changedFiles.slice(0, 25),
    canSafeMerge: Boolean(wt.branch && !taskMerged && unappliedCount > 0 && !wt.prunable),
    canSafeRemove:
      !isActiveLocked &&
      !isExternalWorktree &&
      dirtyCount === 0 &&
      (status === 'merged' || status === 'squash-merged' || status === 'detached'),
    taskId: taskInfo?.taskId ?? null,
    taskMerged,
    taskMergedSha,
    isExternalWorktree
  }
}
