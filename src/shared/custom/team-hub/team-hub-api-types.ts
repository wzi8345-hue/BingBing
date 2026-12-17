import type {
  TeamHubAutoStartStatus,
  TeamHubCliResult,
  TeamHubFeishuSnapshot,
  TeamHubPlanBundle,
  TeamHubUpstreamUpdateStatus
} from './team-hub-aux-types'
import type {
  TeamHubBatchRemoveWorktreesInput,
  TeamHubBranchActionResult,
  TeamHubBranchOverview,
  TeamHubRemoveWorktreeInput
} from './team-hub-branch-types'
import type {
  TeamHubModelConfigSnapshot,
  TeamHubSaveModelConfigInput
} from './team-hub-model-types'
import type {
  TeamHubAttachmentResult,
  TeamHubCreateTaskInput,
  TeamHubCreateTaskResult,
  TeamHubProjectRuleItem,
  TeamHubProjectRulesSnapshot,
  TeamHubProjectsOverview
} from './team-hub-project-types'
import type {
  TeamHubCreateSyncPresetInput,
  TeamHubFrameworkSyncOverview,
  TeamHubLaunchSyncInput,
  TeamHubLaunchSyncResult,
  TeamHubUpdateSyncPresetInput
} from './team-hub-sync-types'
import type {
  TeamHubAppInstallParity,
  TeamHubDirectLaunchInput,
  TeamHubDirectLaunchResult,
  TeamHubDirectSessionRecord,
  TeamHubEscalateDirectInput,
  TeamHubEscalateDirectResult,
  TeamHubPatrolConfig,
  TeamHubPatrolRunResult,
  TeamHubPruneStagesResult,
  TeamHubSyncQueueState,
  TeamHubSyncVerificationResult,
  TeamHubTaskReceipt,
  TeamHubWorkerDiffResult
} from './team-hub-ops-types'
import type {
  TeamHubTakeoverHistoryItem,
  TeamHubTakeoverInput,
  TeamHubTakeoverInspection,
  TeamHubTakeoverResult,
  TeamHubTakeoverSessionRef
} from './team-hub-takeover-types'
import type { TeamHubAgentId, TeamHubBoardSnapshot } from './team-hub-types'

export type TeamHubAgentLogResult = {
  ok: boolean
  agent: TeamHubAgentId
  taskId: string
  dispatchId?: string | null
  transcript: string
  lines: string[]
  truncated?: boolean
  source?: string
  error?: string
}

export type TeamHubApi = {
  getSnapshot: (taskId?: string) => Promise<TeamHubBoardSnapshot>
  getAgentLog: (taskId: string, agent: TeamHubAgentId) => Promise<TeamHubAgentLogResult>
  runCli: (line: string, dryRun?: boolean) => Promise<TeamHubCliResult>
  selectTask: (taskId: string) => Promise<TeamHubCliResult>
  getPlanBundle: (taskId: string) => Promise<TeamHubPlanBundle>
  getFeishuSnapshot: () => Promise<TeamHubFeishuSnapshot>
  getAutoStartStatus: () => Promise<TeamHubAutoStartStatus>
  setAutoStart: (enabled: boolean) => Promise<TeamHubAutoStartStatus>
  ensureBoardRunning: () => Promise<{ ok: boolean; url: string; error?: string }>
  notifyIntervention: (title: string, body: string) => Promise<boolean>
  onSnapshotUpdate: (callback: (snapshot: TeamHubBoardSnapshot) => void) => () => void
  getUpstreamUpdateStatus: () => Promise<TeamHubUpstreamUpdateStatus>
  checkUpstreamUpdate: (userInitiated?: boolean) => Promise<TeamHubUpstreamUpdateStatus>
  startUpstreamUpdate: (targetTag?: string) => Promise<TeamHubUpstreamUpdateStatus>
  rollbackUpstreamUpdate: () => Promise<TeamHubUpstreamUpdateStatus>
  onUpstreamUpdateStatus: (callback: (status: TeamHubUpstreamUpdateStatus) => void) => () => void
  getModelConfig: (forceRefresh?: boolean) => Promise<TeamHubModelConfigSnapshot>
  saveModelConfig: (input: TeamHubSaveModelConfigInput) => Promise<TeamHubModelConfigSnapshot>
  getBranchOverview: (repoPath?: string) => Promise<TeamHubBranchOverview>
  mergeWorktreeBranch: (repoPath: string, branch: string) => Promise<TeamHubBranchActionResult>
  removeWorktreeBranch: (input: TeamHubRemoveWorktreeInput) => Promise<TeamHubBranchActionResult>
  batchRemoveWorktrees: (
    input: TeamHubBatchRemoveWorktreesInput
  ) => Promise<TeamHubBranchActionResult>
  pruneStaleWorktrees: (repoPath: string) => Promise<TeamHubBranchActionResult>
  getProjectsOverview: () => Promise<TeamHubProjectsOverview>
  setActiveProject: (repoPath: string) => Promise<TeamHubProjectsOverview>
  pickAndAddProject: () => Promise<TeamHubProjectsOverview | null>
  createNewTask: (input: TeamHubCreateTaskInput) => Promise<TeamHubCreateTaskResult>
  getProjectRules: (repoPath: string) => Promise<TeamHubProjectRulesSnapshot>
  saveProjectRules: (
    repoPath: string,
    rules: TeamHubProjectRuleItem[]
  ) => Promise<TeamHubProjectRulesSnapshot>
  savePastedImage: (dataUrl: string, fileName?: string) => Promise<TeamHubAttachmentResult>
  toggleArchiveTask: (taskId: string, archived: boolean) => Promise<string[]>
  getFrameworkSyncOverview: () => Promise<TeamHubFrameworkSyncOverview>
  updateFrameworkSyncPreset: (
    input: TeamHubUpdateSyncPresetInput
  ) => Promise<TeamHubFrameworkSyncOverview>
  launchFrameworkSync: (input: TeamHubLaunchSyncInput) => Promise<TeamHubLaunchSyncResult>
  pickDirectoryForSync: (defaultPath?: string) => Promise<string | null>
  createCustomSyncPreset: (
    input: TeamHubCreateSyncPresetInput
  ) => Promise<TeamHubFrameworkSyncOverview>
  deleteCustomSyncPreset: (presetId: string) => Promise<TeamHubFrameworkSyncOverview>
  verifySyncPreset: (presetId: string) => Promise<TeamHubSyncVerificationResult>
  setSyncAutoRelay: (enabled: boolean) => Promise<TeamHubSyncQueueState>
  enqueueSyncPreset: (presetId: string) => Promise<TeamHubSyncQueueState>
  removeQueuedSyncPreset: (presetId: string) => Promise<TeamHubSyncQueueState>
  clearSyncQueue: () => Promise<TeamHubSyncQueueState>
  getAppInstallParity: () => Promise<TeamHubAppInstallParity>
  pruneOldStageBundles: (keepCount?: number) => Promise<TeamHubPruneStagesResult>
  getWorktreeDiff: (worktreePath: string, baseRef?: string) => Promise<TeamHubWorkerDiffResult>
  launchDirectAgent: (input: TeamHubDirectLaunchInput) => Promise<TeamHubDirectLaunchResult>
  listDirectSessions: () => Promise<TeamHubDirectSessionRecord[]>
  escalateDirectSession: (input: TeamHubEscalateDirectInput) => Promise<TeamHubEscalateDirectResult>
  getPatrolConfig: () => Promise<TeamHubPatrolConfig>
  savePatrolConfig: (patch: Partial<TeamHubPatrolConfig>) => Promise<TeamHubPatrolConfig>
  runPatrolNow: () => Promise<TeamHubPatrolRunResult>
  listTaskReceipts: () => Promise<TeamHubTaskReceipt[]>
  saveCurrentTaskReceipt: (taskId?: string, projectName?: string) => Promise<TeamHubTaskReceipt[]>
  inspectTakeoverSession: (session: TeamHubTakeoverSessionRef) => Promise<TeamHubTakeoverInspection>
  takeoverAgentSession: (input: TeamHubTakeoverInput) => Promise<TeamHubTakeoverResult>
  listTakeoverHistory: () => Promise<TeamHubTakeoverHistoryItem[]>
}
