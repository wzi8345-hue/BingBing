export type TeamHubUpstreamUpdatePhase =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'preflight'
  | 'syncing'
  | 'building'
  | 'installing'
  | 'error'

export type TeamHubUpstreamUpdateStatus = {
  phase: TeamHubUpstreamUpdatePhase
  repoRoot: string
  currentTag: string
  latestTag: string | null
  releasesBehind: number
  isMajorRelease: boolean
  releaseTitle: string | null
  releaseNotes: string | null
  releaseUrl: string | null
  publishedAt: string | null
  checkedAt: string | null
  progressPercent: number
  stepLabel: string | null
  logLines: string[]
  errorMessage: string | null
  canRollback: boolean
  userInitiated: boolean
}

export type TeamHubKiroStep = {
  id: string
  kind: 'reasoning' | 'tool' | 'error'
  badge: string
  title: string
  detail?: string
  status: 'running' | 'done' | 'error'
  ts: string
}

export type TeamHubKiroTurn = {
  id: string
  index: number
  startedAt: string
  startedAtMs?: number | null
  endedAt: string | null
  endedAtMs?: number | null
  running: boolean
  userPrompt: string
  steps: TeamHubKiroStep[]
  assistantReply: string
  credits?: number | null
}

export type TeamHubKiroSession = {
  taskId: string
  sessionId: string
  model: string | null
  effort: string | null
  turnOpen: boolean
  turns: TeamHubKiroTurn[]
}

export type TeamHubAgentOutputUsage = {
  model?: string | null
  effort?: string | null
  contextPercent?: number | null
  sessionTotal?: number | null
  lastTurn?: number | null
  lastTurnAt?: string | null
  unitLabel?: string | null
  sessionId?: string | null
  turnOpen?: boolean
}

export type TeamHubPlanDocument = {
  name: string
  tag: string
  path: string
  content: string
}

export type TeamHubConversationTurn = {
  timestamp: string
  text: string
}

export type TeamHubPlanBundle = {
  taskId: string
  handoffPath: string | null
  handoffContent: string | null
  structurePath: string | null
  structureContent: string | null
  planCheckPath: string | null
  planCheckContent: string | null
  conversationTurns: TeamHubConversationTurn[]
  documents: TeamHubPlanDocument[]
  relatedFiles: string[]
}

export type TeamHubFeishuTeamInfo = {
  id: string
  label: string
  domainPack: string
  ownerRun: string
  repository: string
}

export type TeamHubFeishuTaskItem = {
  id: string
  source: 'team-relay' | 'direct-task' | 'message'
  team: string
  line: string
  state: string
  text: string
  reply: string | null
  createdAt: string
  updatedAt: string
}

export type TeamHubFeishuApproval = {
  token: string
  kind: string
  status: string
  createdAt: string
  expiresAt: string
}

export type TeamHubFeishuSnapshot = {
  running: boolean
  pid: number | null
  label: string
  releaseName: string
  teams: TeamHubFeishuTeamInfo[]
  recentTasks: TeamHubFeishuTaskItem[]
  pendingApprovals: TeamHubFeishuApproval[]
  recentLogLines: string[]
  updatedAt: string
  error: string | null
}

export type TeamHubAutoStartStatus = {
  supported: boolean
  enabled: boolean
  plistPath: string
  targetAppPath: string
  packagedAppExists: boolean
}

export type TeamHubCliResult = {
  ok: boolean
  output?: string
  stdout?: string
  stderr?: string
  error?: string
  hint?: string
  code?: number
}

export type TeamHubEventItem = {
  id?: string
  ts: string
  tsRaw?: string
  kind: string
  title: string
  detail: string
  from?: string | null
  to?: string | null
  priority?: string | null
  taskId?: string
  runId?: string
  agent?: string
  dispatchId?: string
}

export type TeamHubGateItem = {
  id: string
  title: string
  status: string
  kind?: string
  detail?: string
  agent?: string
  taskId?: string
}

export type TeamHubWorkerMail = {
  type?: string
  subject?: string
  body?: string
  at?: string
}

export type TeamHubWorkerCard = {
  dispatchId: string
  dispatchIdShort?: string
  taskId: string
  parentTaskId?: string | null
  agent: string
  handle?: string | null
  workerState?: string | null
  dispatchStatus?: string | null
  outcome?: string | null
  connected?: boolean | null
  branch?: string | null
  worktreePath?: string | null
  outputPreview?: string
  lastOutputAt?: string | null
  lastMail?: TeamHubWorkerMail | null
}
