import type {
  TeamHubAgentOutputUsage,
  TeamHubEventItem,
  TeamHubGateItem,
  TeamHubKiroSession,
  TeamHubWorkerCard
} from './team-hub-aux-types'

export type { TeamHubAgentLogResult, TeamHubApi } from './team-hub-api-types'

export type {
  TeamHubBatchRemoveWorktreesInput,
  TeamHubBranchActionResult,
  TeamHubBranchCommitItem,
  TeamHubBranchCounts,
  TeamHubBranchOverview,
  TeamHubBranchRepoOption,
  TeamHubBranchStatusKind,
  TeamHubBranchWorktreeItem,
  TeamHubRemoveWorktreeInput
} from './team-hub-branch-types'

export type {
  TeamHubAgentModelCatalog,
  TeamHubAgentModelSelection,
  TeamHubLiveSwitchResult,
  TeamHubModelConfigSnapshot,
  TeamHubModelEffortChoice,
  TeamHubModelOption,
  TeamHubSaveModelConfigInput
} from './team-hub-model-types'

export type {
  TeamHubAttachmentResult,
  TeamHubCreateTaskInput,
  TeamHubCreateTaskResult,
  TeamHubProjectItem,
  TeamHubProjectRuleItem,
  TeamHubProjectRulesSnapshot,
  TeamHubProjectsOverview,
  TeamHubTaskMode
} from './team-hub-project-types'

export type * from './team-hub-sync-types'
export type * from './team-hub-ops-types'
export type * from './team-hub-takeover-types'

export type {
  TeamHubAgentOutputUsage,
  TeamHubAutoStartStatus,
  TeamHubCliResult,
  TeamHubConversationTurn,
  TeamHubEventItem,
  TeamHubFeishuApproval,
  TeamHubFeishuSnapshot,
  TeamHubFeishuTaskItem,
  TeamHubFeishuTeamInfo,
  TeamHubGateItem,
  TeamHubKiroSession,
  TeamHubKiroStep,
  TeamHubKiroTurn,
  TeamHubPlanBundle,
  TeamHubPlanDocument,
  TeamHubUpstreamUpdatePhase,
  TeamHubUpstreamUpdateStatus,
  TeamHubWorkerCard,
  TeamHubWorkerMail
} from './team-hub-aux-types'

export type TeamHubAgentId = 'kiro' | 'antigravity' | 'codex' | 'cursor'
export type TeamHubThemeMode = 'light' | 'dark'

export type TeamHubAgentStripEntry = {
  agent: TeamHubAgentId
  status: string
  label: string
  waitingOn: string | null
  taskId: string | null
  taskTitle: string | null
  taskName: string | null
  stage: string | null
  handle?: string | null
  dispatchId?: string | null
  workerState?: string | null
  lastAction: string
  at: string | null
  since: string
  others?: {
    taskId: string
    name: string
    title: string
    handle?: string | null
    status: string
    label: string
  }[]
}

export type TeamHubPipelineStage = {
  id: 'coord' | 'plan' | 'exec' | 'review' | string
  title: string
  actor: string
  subtitle: string
  status: string
  note: string | null
  quotaExhausted?: boolean
  taskId?: string | null
  dispatchId?: string | null
}

export type TeamHubAgentBudget = {
  agent: TeamHubAgentId
  measurable: boolean
  decision: string
  blocked: boolean
  unit?: string
  usedDay?: number | null
  limitDay?: number | null
  usedPercentTighter?: number | null
  warnPercent?: number | null
  windowUsedPercent?: number | null
  windowIncrement?: number | null
  workdayPoints?: number | null
  creditsBalance?: number | null
  resetsAtLabel?: string | null
  totalPercentUsed?: number | null
  workdayIncrement?: number | null
  displayMessage?: string | null
  dailyCapApplies?: boolean
  line: string
  note?: string | null
  source?: string | null
  groups?: {
    groupId: string
    groupName: string
    usedPercent: number
    workdayIncrement: number
    resetTimeLabel?: string | null
    exhausted: boolean
    blocked: boolean
    decision: string
  }[]
}

export type TeamHubBudgetSummary = {
  ok: boolean
  date?: string
  isWorkday?: boolean
  dailyCapApplies?: boolean
  weekendPolicy?: string
  overall: string
  overallLine: string
  canStartNewTask?: boolean
  canBriefKiro?: boolean
  kiroTight?: boolean
  continueAllowed?: boolean
  disabledAgents: string[]
  banners: string[]
  recommendations: string[]
  pairPause: { plan_coord: boolean; exec_review: boolean }
  agents: Partial<Record<TeamHubAgentId, TeamHubAgentBudget>>
}

export type TeamHubAgentOutputItem = {
  id: TeamHubAgentId
  agent: TeamHubAgentId
  title: string
  subtitle: string
  status: string
  live: boolean
  handle: string | null
  dispatchId: string | null
  taskId: string | null
  workerState: string | null
  lastAction: string
  lastOutputAt: string | null
  liveScreen: string
  transcript: string
  truncated: boolean
  usageLine: string
  usage?: TeamHubAgentOutputUsage | null
  source: string | null
  note: string | null
  sessionEnded?: boolean
  trustPrompt?: boolean
  endedReason?: string | null
}

export type TeamHubTaskChildItem = {
  id: string
  idShort: string
  title: string
  status: string
  createdAt?: string | null
  completedAt?: string | null
}

export type TeamHubTaskCard = {
  id: string
  idShort: string
  name: string | null
  title: string
  status: string
  createdAt?: string | null
  completedAt?: string | null
  resultPreview?: string | null
  runId?: string | null
  current: boolean
  children: TeamHubTaskChildItem[]
  agents: Partial<
    Record<
      TeamHubAgentId,
      { status: string; live?: boolean; lastAction?: string; dispatchId?: string | null }
    >
  >
}

export type TeamHubInterventionKind =
  | 'plan_gate'
  | 'quota_both'
  | 'exec_block'
  | 'feishu_approval'
  | 'watchdog_stall'

export type TeamHubIntervention = {
  id: string
  kind: TeamHubInterventionKind
  severity: 'high' | 'medium'
  sourceAgent: TeamHubAgentId | 'feishu'
  title: string
  summary: string
  taskId: string | null
  suggestedActions: {
    id: string
    label: string
    cliCommand?: string
    tone: 'primary' | 'warn' | 'neutral' | 'danger'
  }[]
}

export type TeamHubBoardSnapshot = {
  connected: boolean
  streamConnected?: boolean
  boardUrl: string
  boardVersion: string | null
  generatedAt: string
  error: string | null
  orcaReachable: boolean
  orcaAppRunning: boolean
  stateTaskId: string | null
  selectedTaskId: string | null
  sendTarget: {
    taskId: string
    idShort: string
    title: string
    name: string | null
    runId: string
  } | null
  run: {
    id: string
    objective: string | null
    coordinatorHandle: string | null
    bound: boolean
    current: boolean
    taskCount: number
  } | null
  coordinator: {
    role: string
    handle: string | null
    bound: boolean
    connected: boolean
    live: string
    idle: boolean
    busy: boolean
    agentWait: string | null
    worktreePath: string | null
    branch: string | null
    preview: string
    liveScreen?: string
    sessionEnded?: boolean
    trustPrompt?: boolean
    endedReason?: string | null
  } | null
  agentStrip: TeamHubAgentStripEntry[]
  agentOutputs: TeamHubAgentOutputItem[]
  pipeline: TeamHubPipelineStage[]
  budget: TeamHubBudgetSummary | null
  gates: TeamHubGateItem[]
  events: TeamHubEventItem[]
  tasks: TeamHubTaskCard[]
  workers: TeamHubWorkerCard[]
  queueItems: { id: string; title: string; repo?: string; branch?: string; status?: string }[]
  interventions: TeamHubIntervention[]
  kiroSession: TeamHubKiroSession | null
}
