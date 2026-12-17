import type { TeamHubAgentId, TeamHubCreateTaskResult, TeamHubTaskMode } from './team-hub-types'

export type TeamHubSyncQueueState = {
  autoRelay: boolean
  queuedPresetIds: string[]
  runningPresetId: string | null
  runningTaskId: string | null
  updatedAt: string | null
}

export type TeamHubSyncVerificationResult = {
  presetId: string
  checkedAt: string
  sourceClean: boolean
  sourceDirtyCount: number
  sourceDirtySample: string[]
  targetHasChanges: boolean
  targetDirtyCount: number
  targetHeadSha: string | null
  targetHeadSubject: string | null
  verdict: 'pass' | 'warn' | 'fail'
  summary: string
}

export type TeamHubAppInstallParity = {
  runningAppPath: string | null
  runningVersion: string
  runningMtime: string | null
  installedAppPath: string
  installedExists: boolean
  installedVersion: string | null
  installedMtime: string | null
  upstreamTag: string | null
  latestStagedPath: string | null
  latestStagedName: string | null
  stageCount: number
  stageTotalMb: number
  isSynced: boolean
  needsInstall: boolean
  syncCommand: string | null
}

export type TeamHubPruneStagesResult = {
  ok: boolean
  removedNames: string[]
  keptNames: string[]
  freedMb: number
  error?: string
}

export type TeamHubDiffFileItem = {
  path: string
  status: 'M' | 'A' | 'D' | 'R' | '?'
  additions: number
  deletions: number
}

export type TeamHubWorkerDiffResult = {
  ok: boolean
  worktreePath: string
  branch: string | null
  mode: 'working-tree' | 'branch-range' | 'empty'
  files: TeamHubDiffFileItem[]
  totalAdditions: number
  totalDeletions: number
  patch: string
  truncated: boolean
  error?: string
}

export type TeamHubDirectLaunchInput = {
  agent: TeamHubAgentId
  projectPath: string
  prompt: string
  shortName?: string
  surface?: 'chat' | 'terminal'
}

export type TeamHubDirectSessionRecord = {
  id: string
  agent: TeamHubAgentId
  projectPath: string
  projectName: string
  shortName: string
  prompt: string
  model: string | null
  effort: string | null
  surface: 'chat' | 'terminal'
  handle: string | null
  outcomeKind: string | null
  createdAt: string
  escalatedTaskId: string | null
}

export type TeamHubDirectLaunchResult = {
  ok: boolean
  session?: TeamHubDirectSessionRecord
  message?: string
  error?: string
}

export type TeamHubPatrolConfig = {
  enabled: boolean
  intervalMinutes: number
  dailyHour: number | null
  feishuWebhookUrl: string
  notifyOnGap: boolean
  notifyOnStall: boolean
  notifyOnFinish: boolean
  lastRunAt: string | null
  lastSummary: string | null
}

export type TeamHubPatrolRunResult = {
  ok: boolean
  ranAt: string
  gapCount: number
  stallCount: number
  feishuSent: boolean
  summary: string
  details: string[]
}

export type TeamHubTaskReceiptAgentRow = {
  agent: TeamHubAgentId
  dispatches: number
  status: string
  model: string | null
}

export type TeamHubTaskReceipt = {
  taskId: string
  name: string
  title: string
  projectName: string
  status: string
  createdAt: string | null
  completedAt: string | null
  durationSec: number | null
  durationLabel: string
  turnCount: number
  reworkCount: number
  totalCredits: number | null
  diffFilesCount: number | null
  diffAdditions: number | null
  diffDeletions: number | null
  agents: TeamHubTaskReceiptAgentRow[]
  savedAt: string
}

export type TeamHubEscalateDirectInput = {
  sessionId: string
  extraNote?: string
  mode?: TeamHubTaskMode
}

export type TeamHubEscalateDirectResult = TeamHubCreateTaskResult & {
  sessionId: string
}
