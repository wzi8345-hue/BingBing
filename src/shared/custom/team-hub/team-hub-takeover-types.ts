import type { TeamHubAgentId, TeamHubTaskMode } from './team-hub-types'

export type TeamHubTakeoverContextMode = 'focused' | 'full'
export type TeamHubTakeoverTargetMode = 'team' | 'direct'

export type TeamHubTakeoverPreviewMessage = {
  role: string
  text: string
  timestamp?: string | null
}

export type TeamHubTakeoverSessionRef = {
  id: string
  agent: string
  agentLabel?: string
  sessionId: string
  title: string
  cwd: string | null
  branch: string | null
  model: string | null
  filePath: string
  modifiedAt: string
  messageCount: number
  totalTokens: number
  firstUserPrompt?: string | null
  lastUserPrompt?: string | null
  resumeCommand?: string | null
  antigravityArtifactPath?: string | null
  previewMessages: TeamHubTakeoverPreviewMessage[]
}

export type TeamHubTakeoverArtifact = {
  name: string
  path: string
  sizeBytes: number
}

export type TeamHubTakeoverInspection = {
  rawFileExists: boolean
  rawFileSizeBytes: number
  fullTranscriptPath: string | null
  previewOnly: boolean
  cwdExists: boolean
  cwdBranch: string | null
  cwdDirtyCount: number
  artifacts: TeamHubTakeoverArtifact[]
  firstUserPrompt: string | null
}

export type TeamHubTakeoverInput = {
  session: TeamHubTakeoverSessionRef
  projectPath: string
  targetMode: TeamHubTakeoverTargetMode
  directAgent?: TeamHubAgentId
  taskMode?: TeamHubTaskMode
  contextMode: TeamHubTakeoverContextMode
  instruction?: string
}

export type TeamHubTakeoverBundleInfo = {
  bundleDir: string
  briefPath: string
  transcriptPath: string | null
  rawSourcePath: string | null
  fullTranscriptPath: string | null
  extractedTurns: number
  transcriptTruncated: boolean
  artifacts: TeamHubTakeoverArtifact[]
  gitBranch: string | null
  gitHeadSha: string | null
  gitDirtyCount: number
}

export type TeamHubTakeoverResult = {
  ok: boolean
  targetMode: TeamHubTakeoverTargetMode
  taskId?: string | null
  directSessionId?: string | null
  bundle?: TeamHubTakeoverBundleInfo
  message?: string
  error?: string
}

export type TeamHubTakeoverHistoryItem = {
  id: string
  createdAt: string
  sourceAgent: string
  sourceTitle: string
  sourceSessionId: string
  projectPath: string
  targetMode: TeamHubTakeoverTargetMode
  contextMode: TeamHubTakeoverContextMode
  taskId: string | null
  directSessionId: string | null
  bundleDir: string
}
