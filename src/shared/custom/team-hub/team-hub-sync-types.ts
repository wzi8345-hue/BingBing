import type { TeamHubSyncQueueState } from './team-hub-ops-types'
import type { TeamHubCreateTaskResult, TeamHubTaskMode } from './team-hub-project-types'
import type { TeamHubAgentId } from './team-hub-types'

export type TeamHubFrameworkSyncId = 'local-dev' | 'ts-port' | string
export type TeamHubPresetKind = 'framework-sync' | 'custom-sop'
export type TeamHubPresetTaskStatus = 'none' | 'running' | 'done' | 'idle' | 'error'

export type TeamHubFrameworkSyncPreset = {
  id: TeamHubFrameworkSyncId
  kind: TeamHubPresetKind
  name: string
  subtitle: string
  badge: string
  accent: TeamHubAgentId
  shortNamePrefix: string
  projectPath: string
  sourceRepoPath: string
  sourceBranch: string
  targetRepoPath: string
  targetBranch: string
  lastSyncedSourceSha: string | null
  lastTriggeredAt: string | null
  lastTaskId: string | null
  scopeSummary: string[]
  verifyCommands: string[]
  extraRules: string
  promptTemplate?: string
  builtIn: boolean
}

export type TeamHubFrameworkSyncCommit = {
  sha: string
  date: string
  subject: string
}

export type TeamHubFrameworkSyncLiveState = {
  sourceExists: boolean
  sourceIsGit: boolean
  sourceBranchActual: string | null
  sourceHeadSha: string | null
  sourceHeadSubject: string | null
  sourceDirtyCount: number
  targetExists: boolean
  targetIsGit: boolean
  targetBranchActual: string | null
  targetHeadSha: string | null
  targetHeadSubject: string | null
  targetDirtyCount: number
  detectedBaselineSha: string | null
  pendingSourceCount: number | null
  pendingSourceCommits: TeamHubFrameworkSyncCommit[]
  readyToRun: boolean
  lastTaskStatus: TeamHubPresetTaskStatus
  lastTaskStage: string | null
  warnings: string[]
}

export type TeamHubFrameworkSyncItem = {
  preset: TeamHubFrameworkSyncPreset
  live: TeamHubFrameworkSyncLiveState
}

export type TeamHubFrameworkSyncOverview = {
  configFile: string
  scannedAt: string
  queue: TeamHubSyncQueueState
  items: TeamHubFrameworkSyncItem[]
}

export type TeamHubUpdateSyncPresetInput = {
  id: string
  name?: string
  subtitle?: string
  projectPath?: string
  sourceRepoPath?: string
  sourceBranch?: string
  targetRepoPath?: string
  targetBranch?: string
  lastSyncedSourceSha?: string | null
  extraRules?: string
  promptTemplate?: string
}

export type TeamHubCreateSyncPresetInput = {
  kind: TeamHubPresetKind
  name: string
  subtitle?: string
  badge?: string
  accent?: TeamHubAgentId
  projectPath: string
  sourceRepoPath?: string
  sourceBranch?: string
  targetRepoPath?: string
  targetBranch?: string
  scopeSummary?: string[]
  verifyCommands?: string[]
  extraRules?: string
  promptTemplate?: string
}

export type TeamHubLaunchSyncInput = {
  presetId: string
  extraNote?: string
  mode?: TeamHubTaskMode
  enqueueIfBusy?: boolean
}

export type TeamHubLaunchSyncResult = TeamHubCreateTaskResult & {
  presetId: string
  queued?: boolean
  promptPreview?: string
}
