export type TeamHubBranchStatusKind =
  | 'active'
  | 'unmerged'
  | 'dirty'
  | 'merged'
  | 'squash-merged'
  | 'prunable'
  | 'detached'

export type TeamHubBranchCommitItem = {
  sha: string
  subject: string
  relativeTime: string
  author: string
}

export type TeamHubBranchWorktreeItem = {
  path: string
  folderName: string
  displayName: string
  orcaManaged: boolean
  branch: string | null
  headSha: string
  status: TeamHubBranchStatusKind
  isActiveLocked: boolean
  activeReason: string | null
  aheadCount: number
  unappliedCount: number
  behindCount: number
  dirtyCount: number
  dirtyFiles: string[]
  recentCommits: TeamHubBranchCommitItem[]
  changedFilesCount: number
  changedFiles: string[]
  canSafeMerge: boolean
  canSafeRemove: boolean
  taskId?: string | null
  taskMerged?: boolean
  taskMergedSha?: string | null
  isExternalWorktree?: boolean
}

export type TeamHubBranchRepoOption = {
  path: string
  name: string
  baseBranch: string
  isTeamRepo: boolean
}

export type TeamHubBranchCounts = {
  total: number
  unmerged: number
  dirty: number
  merged: number
  prunable: number
  detached: number
  active: number
}

export type TeamHubBranchOverview = {
  repoPath: string
  repoName: string
  baseBranch: string
  baseHeadSha: string
  baseDirtyCount: number
  baseDirtyFiles: string[]
  repos: TeamHubBranchRepoOption[]
  counts: TeamHubBranchCounts
  items: TeamHubBranchWorktreeItem[]
  scannedAt: string
  scanMs: number
  error: string | null
}

export type TeamHubRemoveWorktreeInput = {
  repoPath: string
  worktreePath: string
  branch: string | null
  orcaManaged: boolean
  deleteBranch: boolean
  force?: boolean
  squashMerged?: boolean
}

export type TeamHubBatchRemoveWorktreesInput = {
  repoPath: string
  items: Omit<TeamHubRemoveWorktreeInput, 'repoPath'>[]
}

export type TeamHubBranchActionResult = {
  ok: boolean
  message: string
  detail?: string
  conflictFiles?: string[]
  removedCount?: number
  failedItems?: { path: string; error: string }[]
}
