export const CUSTOM_TEAM_HUB_RPC_METHOD_NAMES = [
  'customTeamHub.getSnapshot',
  'customTeamHub.getProjectsOverview',
  'customTeamHub.setActiveProject',
  'customTeamHub.getPlanBundle',
  'customTeamHub.runCli',
  'customTeamHub.selectTask',
  'customTeamHub.createNewTask',
  'customTeamHub.getBranchOverview',
  'customTeamHub.mergeWorktreeBranch',
  'customTeamHub.removeWorktreeBranch',
  'customTeamHub.getProjectRules',
  'customTeamHub.saveProjectRules',
  'customTeamHub.toggleArchiveTask',
  'customTeamHub.getFrameworkSyncOverview',
  'customTeamHub.launchFrameworkSync',
  'customTeamHub.getAgentLog',
  'customTeamHub.getModelConfig',
  'customTeamHub.saveModelConfig',
  'customTeamHub.getWorktreeDiff',
  'customTeamHub.listTaskReceipts',
  'customTeamHub.setSyncAutoRelay',
  'customTeamHub.enqueueSyncPreset',
  'customTeamHub.inspectTakeoverSession',
  'customTeamHub.takeoverAgentSession',
  'customTeamHub.listTakeoverHistory'
] as const

export type CustomTeamHubRpcMethodName = (typeof CUSTOM_TEAM_HUB_RPC_METHOD_NAMES)[number]
