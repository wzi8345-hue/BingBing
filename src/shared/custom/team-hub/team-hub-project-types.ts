export type TeamHubTaskMode = 'standard' | 'quick' | 'readonly'

export type TeamHubProjectRuleItem = {
  id: string
  text: string
  enabled: boolean
}

export type TeamHubProjectRulesSnapshot = {
  repoPath: string
  rules: TeamHubProjectRuleItem[]
  updatedAt: string | null
}

export type TeamHubAttachmentResult = {
  ok: boolean
  filePath?: string
  fileName?: string
  error?: string
}

export type TeamHubProjectItem = {
  id: string
  name: string
  repoPath: string
  kiroWorktreePath: string
  kind: 'git' | 'folder'
  isCurrentDefault: boolean
  registeredInOrca: boolean
}

export type TeamHubProjectsOverview = {
  currentRepoPath: string
  projects: TeamHubProjectItem[]
  taskProjectMap: Record<string, string>
  archivedTaskIds: string[]
}

export type TeamHubCreateTaskInput = {
  projectPath: string
  prompt: string
  shortName?: string
  mode?: TeamHubTaskMode
  targetCwd?: string
}

export type TeamHubCreateTaskResult = {
  ok: boolean
  taskId?: string | null
  projectPath?: string
  output?: string
  error?: string
}
