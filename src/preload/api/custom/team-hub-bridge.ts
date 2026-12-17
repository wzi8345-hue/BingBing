import { ipcRenderer } from 'electron'
import type {
  TeamHubAgentId,
  TeamHubApi,
  TeamHubBatchRemoveWorktreesInput,
  TeamHubBoardSnapshot,
  TeamHubCreateSyncPresetInput,
  TeamHubCreateTaskInput,
  TeamHubDirectLaunchInput,
  TeamHubEscalateDirectInput,
  TeamHubLaunchSyncInput,
  TeamHubPatrolConfig,
  TeamHubProjectRuleItem,
  TeamHubRemoveWorktreeInput,
  TeamHubSaveModelConfigInput,
  TeamHubTakeoverInput,
  TeamHubTakeoverSessionRef,
  TeamHubUpdateSyncPresetInput,
  TeamHubUpstreamUpdateStatus
} from '../../../shared/custom/team-hub/team-hub-types'

export const teamHubApi: TeamHubApi = {
  getSnapshot: (taskId?: string) => ipcRenderer.invoke('custom:teamHub:getSnapshot', taskId),
  getAgentLog: (taskId: string, agent: TeamHubAgentId) =>
    ipcRenderer.invoke('custom:teamHub:getAgentLog', taskId, agent),
  runCli: (line: string, dryRun?: boolean) =>
    ipcRenderer.invoke('custom:teamHub:runCli', line, dryRun),
  selectTask: (taskId: string) => ipcRenderer.invoke('custom:teamHub:selectTask', taskId),
  getPlanBundle: (taskId: string) => ipcRenderer.invoke('custom:teamHub:getPlanBundle', taskId),
  getFeishuSnapshot: () => ipcRenderer.invoke('custom:teamHub:getFeishuSnapshot'),
  getAutoStartStatus: () => ipcRenderer.invoke('custom:teamHub:getAutoStartStatus'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('custom:teamHub:setAutoStart', enabled),
  ensureBoardRunning: () => ipcRenderer.invoke('custom:teamHub:ensureBoardRunning'),
  notifyIntervention: (title: string, body: string) =>
    ipcRenderer.invoke('custom:teamHub:notifyIntervention', title, body),
  onSnapshotUpdate: (callback: (snapshot: TeamHubBoardSnapshot) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: TeamHubBoardSnapshot): void => {
      callback(snapshot)
    }
    ipcRenderer.on('custom:teamHub:snapshotUpdate', listener)
    return () => {
      ipcRenderer.removeListener('custom:teamHub:snapshotUpdate', listener)
    }
  },
  getUpstreamUpdateStatus: () => ipcRenderer.invoke('custom:teamHub:getUpstreamUpdateStatus'),
  checkUpstreamUpdate: (userInitiated?: boolean) =>
    ipcRenderer.invoke('custom:teamHub:checkUpstreamUpdate', userInitiated),
  startUpstreamUpdate: (targetTag?: string) =>
    ipcRenderer.invoke('custom:teamHub:startUpstreamUpdate', targetTag),
  rollbackUpstreamUpdate: () => ipcRenderer.invoke('custom:teamHub:rollbackUpstreamUpdate'),
  onUpstreamUpdateStatus: (callback: (status: TeamHubUpstreamUpdateStatus) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      status: TeamHubUpstreamUpdateStatus
    ): void => {
      callback(status)
    }
    ipcRenderer.on('custom:teamHub:upstreamUpdateStatus', listener)
    return () => {
      ipcRenderer.removeListener('custom:teamHub:upstreamUpdateStatus', listener)
    }
  },
  getModelConfig: (forceRefresh?: boolean) =>
    ipcRenderer.invoke('custom:teamHub:getModelConfig', forceRefresh),
  saveModelConfig: (input: TeamHubSaveModelConfigInput) =>
    ipcRenderer.invoke('custom:teamHub:saveModelConfig', input),
  getBranchOverview: (repoPath?: string) =>
    ipcRenderer.invoke('custom:teamHub:getBranchOverview', repoPath),
  mergeWorktreeBranch: (repoPath: string, branch: string) =>
    ipcRenderer.invoke('custom:teamHub:mergeWorktreeBranch', repoPath, branch),
  removeWorktreeBranch: (input: TeamHubRemoveWorktreeInput) =>
    ipcRenderer.invoke('custom:teamHub:removeWorktreeBranch', input),
  batchRemoveWorktrees: (input: TeamHubBatchRemoveWorktreesInput) =>
    ipcRenderer.invoke('custom:teamHub:batchRemoveWorktrees', input),
  pruneStaleWorktrees: (repoPath: string) =>
    ipcRenderer.invoke('custom:teamHub:pruneStaleWorktrees', repoPath),
  getProjectsOverview: () => ipcRenderer.invoke('custom:teamHub:getProjectsOverview'),
  setActiveProject: (repoPath: string) =>
    ipcRenderer.invoke('custom:teamHub:setActiveProject', repoPath),
  pickAndAddProject: () => ipcRenderer.invoke('custom:teamHub:pickAndAddProject'),
  createNewTask: (input: TeamHubCreateTaskInput) =>
    ipcRenderer.invoke('custom:teamHub:createNewTask', input),
  getProjectRules: (repoPath: string) =>
    ipcRenderer.invoke('custom:teamHub:getProjectRules', repoPath),
  saveProjectRules: (repoPath: string, rules: TeamHubProjectRuleItem[]) =>
    ipcRenderer.invoke('custom:teamHub:saveProjectRules', repoPath, rules),
  savePastedImage: (dataUrl: string, fileName?: string) =>
    ipcRenderer.invoke('custom:teamHub:savePastedImage', dataUrl, fileName),
  toggleArchiveTask: (taskId: string, archived: boolean) =>
    ipcRenderer.invoke('custom:teamHub:toggleArchiveTask', taskId, archived),
  getFrameworkSyncOverview: () => ipcRenderer.invoke('custom:teamHub:getFrameworkSyncOverview'),
  updateFrameworkSyncPreset: (input: TeamHubUpdateSyncPresetInput) =>
    ipcRenderer.invoke('custom:teamHub:updateFrameworkSyncPreset', input),
  launchFrameworkSync: (input: TeamHubLaunchSyncInput) =>
    ipcRenderer.invoke('custom:teamHub:launchFrameworkSync', input),
  pickDirectoryForSync: (defaultPath?: string) =>
    ipcRenderer.invoke('custom:teamHub:pickDirectoryForSync', defaultPath),
  createCustomSyncPreset: (input: TeamHubCreateSyncPresetInput) =>
    ipcRenderer.invoke('custom:teamHub:createCustomSyncPreset', input),
  deleteCustomSyncPreset: (presetId: string) =>
    ipcRenderer.invoke('custom:teamHub:deleteCustomSyncPreset', presetId),
  verifySyncPreset: (presetId: string) =>
    ipcRenderer.invoke('custom:teamHub:verifySyncPreset', presetId),
  setSyncAutoRelay: (enabled: boolean) =>
    ipcRenderer.invoke('custom:teamHub:setSyncAutoRelay', enabled),
  enqueueSyncPreset: (presetId: string) =>
    ipcRenderer.invoke('custom:teamHub:enqueueSyncPreset', presetId),
  removeQueuedSyncPreset: (presetId: string) =>
    ipcRenderer.invoke('custom:teamHub:removeQueuedSyncPreset', presetId),
  clearSyncQueue: () => ipcRenderer.invoke('custom:teamHub:clearSyncQueue'),
  getAppInstallParity: () => ipcRenderer.invoke('custom:teamHub:getAppInstallParity'),
  pruneOldStageBundles: (keepCount?: number) =>
    ipcRenderer.invoke('custom:teamHub:pruneOldStageBundles', keepCount),
  getWorktreeDiff: (worktreePath: string, baseRef?: string) =>
    ipcRenderer.invoke('custom:teamHub:getWorktreeDiff', worktreePath, baseRef),
  launchDirectAgent: (input: TeamHubDirectLaunchInput) =>
    ipcRenderer.invoke('custom:teamHub:launchDirectAgent', input),
  listDirectSessions: () => ipcRenderer.invoke('custom:teamHub:listDirectSessions'),
  escalateDirectSession: (input: TeamHubEscalateDirectInput) =>
    ipcRenderer.invoke('custom:teamHub:escalateDirectSession', input),
  getPatrolConfig: () => ipcRenderer.invoke('custom:teamHub:getPatrolConfig'),
  savePatrolConfig: (patch: Partial<TeamHubPatrolConfig>) =>
    ipcRenderer.invoke('custom:teamHub:savePatrolConfig', patch),
  runPatrolNow: () => ipcRenderer.invoke('custom:teamHub:runPatrolNow'),
  listTaskReceipts: () => ipcRenderer.invoke('custom:teamHub:listTaskReceipts'),
  saveCurrentTaskReceipt: (taskId?: string, projectName?: string) =>
    ipcRenderer.invoke('custom:teamHub:saveCurrentTaskReceipt', taskId, projectName),
  inspectTakeoverSession: (session: TeamHubTakeoverSessionRef) =>
    ipcRenderer.invoke('custom:teamHub:inspectTakeoverSession', session),
  takeoverAgentSession: (input: TeamHubTakeoverInput) =>
    ipcRenderer.invoke('custom:teamHub:takeoverAgentSession', input),
  listTakeoverHistory: () => ipcRenderer.invoke('custom:teamHub:listTakeoverHistory')
}
