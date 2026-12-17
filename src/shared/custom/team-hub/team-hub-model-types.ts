import type { TeamHubAgentId } from './team-hub-types'

export type TeamHubModelEffortChoice = {
  value: string
  label: string
}

export type TeamHubModelOption = {
  id: string
  label: string
  description?: string | null
  isDefault?: boolean
  defaultEffort?: string | null
  efforts: TeamHubModelEffortChoice[]
  rateMultiplier?: number | null
}

export type TeamHubAgentModelSelection = {
  model: string
  effort: string
}

export type TeamHubAgentModelCatalog = {
  agent: TeamHubAgentId
  models: TeamHubModelOption[]
  cliDefaultModel: string | null
  cliDefaultEffort: string | null
  applyMode: 'worker-start' | 'kiro-settings'
  applyHint: string
  fetchedAt: string | null
  error: string | null
}

export type TeamHubLiveSwitchResult = {
  applied: boolean
  detail: string
}

export type TeamHubModelConfigSnapshot = {
  configPath: string
  updatedAt: string | null
  agents: Record<TeamHubAgentId, TeamHubAgentModelSelection>
  taskOverrides: Record<string, Partial<Record<TeamHubAgentId, TeamHubAgentModelSelection>>>
  catalogs: Record<TeamHubAgentId, TeamHubAgentModelCatalog>
  liveSwitch?: TeamHubLiveSwitchResult | null
}

export type TeamHubSaveModelConfigInput = {
  scope: 'global' | 'task'
  taskId?: string | null
  agent: TeamHubAgentId
  model: string
  effort: string
  clearTaskOverride?: boolean
  liveTerminalHandle?: string | null
  agentBusy?: boolean
  applyLive?: boolean
}
