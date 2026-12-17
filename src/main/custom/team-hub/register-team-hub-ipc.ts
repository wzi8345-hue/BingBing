import { ipcMain, type BrowserWindow } from 'electron'
import type {
  TeamHubAgentId,
  TeamHubBatchRemoveWorktreesInput,
  TeamHubCreateTaskInput,
  TeamHubLaunchSyncInput,
  TeamHubProjectRuleItem,
  TeamHubRemoveWorktreeInput,
  TeamHubSaveModelConfigInput,
  TeamHubUpdateSyncPresetInput
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  ensureTeamBoardRunning,
  getTeamHubAgentLog,
  getTeamHubPlanBundle,
  getTeamHubSnapshot,
  runTeamHubCli,
  selectTeamHubTask
} from './team-hub-board-client'
import {
  getAutoStartStatus,
  getFeishuGatewaySnapshot,
  setAutoStartEnabled
} from './team-hub-feishu-client'
import { saveTeamHubPastedImage } from './team-hub-attachments'
import {
  batchRemoveTeamHubWorktrees,
  mergeTeamHubWorktreeBranch,
  pruneTeamHubStaleWorktrees,
  removeTeamHubWorktreeBranch
} from './team-hub-branches-ops'
import { getTeamHubBranchOverview } from './team-hub-branches-scan'
import { getTeamHubModelConfig, saveTeamHubModelConfig } from './team-hub-models'
import { fireInterventionNotification } from './team-hub-notify'
import {
  createNewTeamHubTask,
  listTeamHubProjects,
  setActiveTeamHubProject
} from './team-hub-projects'
import { pickAndAddTeamHubProject, pickDirectoryForSync } from './team-hub-projects-dialog'
import {
  getTeamHubProjectRules,
  saveTeamHubProjectRules,
  toggleArchivedTaskId
} from './team-hub-rules'
import {
  getFrameworkSyncOverview,
  launchFrameworkSyncTask,
  updateFrameworkSyncPreset
} from './team-hub-sync-presets'
import { registerTeamHubOpsIpcHandlers } from './register-team-hub-ops-ipc'
import { startTeamHubRuntimeLoop, type TeamHubRuntimeLoopHandle } from './team-hub-runtime-loop'
import {
  checkUpstreamUpdate,
  getUpstreamUpdateStatus,
  rollbackUpstreamUpdate,
  startUpstreamUpdate,
  startUpstreamUpdateAutoMonitor
} from './team-hub-updater'

let runtimeLoop: TeamHubRuntimeLoopHandle | null = null
let activeViewedTaskId: string | undefined

export function registerCustomTeamHubIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('custom:teamHub:getSnapshot', async (_event, taskId?: string) => {
    return getTeamHubSnapshot(typeof taskId === 'string' ? taskId : activeViewedTaskId)
  })

  ipcMain.handle(
    'custom:teamHub:getAgentLog',
    async (_event, taskId: string, agent: TeamHubAgentId) => {
      return getTeamHubAgentLog(String(taskId || ''), agent)
    }
  )

  ipcMain.handle('custom:teamHub:runCli', async (_event, line: string, dryRun?: boolean) => {
    const trimmed = String(line || '').trim()
    if (trimmed.startsWith('/new')) {
      activeViewedTaskId = undefined
    }
    return runTeamHubCli(String(line || ''), Boolean(dryRun))
  })

  ipcMain.handle('custom:teamHub:selectTask', async (_event, taskId: string) => {
    activeViewedTaskId = String(taskId || '').trim() || undefined
    const res = await selectTeamHubTask(String(taskId || ''))
    runtimeLoop?.notifyTaskChanged(activeViewedTaskId)
    return res
  })

  ipcMain.handle('custom:teamHub:getPlanBundle', async (_event, taskId: string) => {
    return getTeamHubPlanBundle(String(taskId || ''))
  })

  ipcMain.handle('custom:teamHub:getFeishuSnapshot', async () => {
    return getFeishuGatewaySnapshot()
  })

  ipcMain.handle('custom:teamHub:getAutoStartStatus', async () => {
    return getAutoStartStatus()
  })

  ipcMain.handle('custom:teamHub:setAutoStart', async (_event, enabled: boolean) => {
    return setAutoStartEnabled(Boolean(enabled))
  })

  ipcMain.handle('custom:teamHub:ensureBoardRunning', async () => {
    return ensureTeamBoardRunning()
  })

  ipcMain.handle('custom:teamHub:notifyIntervention', (_event, title: string, body: string) => {
    return fireInterventionNotification(String(title || 'Orca Team 需要你介入'), String(body || ''))
  })

  ipcMain.handle('custom:teamHub:getUpstreamUpdateStatus', () => {
    return getUpstreamUpdateStatus()
  })

  ipcMain.handle('custom:teamHub:checkUpstreamUpdate', async (_event, userInitiated?: boolean) => {
    return checkUpstreamUpdate(Boolean(userInitiated))
  })

  ipcMain.handle('custom:teamHub:startUpstreamUpdate', async (_event, targetTag?: string) => {
    return startUpstreamUpdate(typeof targetTag === 'string' ? targetTag : undefined)
  })

  ipcMain.handle('custom:teamHub:rollbackUpstreamUpdate', async () => {
    return rollbackUpstreamUpdate()
  })

  ipcMain.handle('custom:teamHub:getModelConfig', async (_event, forceRefresh?: boolean) => {
    return getTeamHubModelConfig(Boolean(forceRefresh))
  })

  ipcMain.handle(
    'custom:teamHub:saveModelConfig',
    async (_event, input: TeamHubSaveModelConfigInput) => {
      return saveTeamHubModelConfig(input)
    }
  )

  ipcMain.handle('custom:teamHub:getBranchOverview', async (_event, repoPath?: string) => {
    return getTeamHubBranchOverview(typeof repoPath === 'string' ? repoPath : undefined)
  })

  ipcMain.handle(
    'custom:teamHub:mergeWorktreeBranch',
    async (_event, repoPath: string, branch: string) => {
      return mergeTeamHubWorktreeBranch(String(repoPath || ''), String(branch || ''))
    }
  )

  ipcMain.handle(
    'custom:teamHub:removeWorktreeBranch',
    async (_event, input: TeamHubRemoveWorktreeInput) => {
      return removeTeamHubWorktreeBranch(input)
    }
  )

  ipcMain.handle(
    'custom:teamHub:batchRemoveWorktrees',
    async (_event, input: TeamHubBatchRemoveWorktreesInput) => {
      return batchRemoveTeamHubWorktrees(input)
    }
  )

  ipcMain.handle('custom:teamHub:pruneStaleWorktrees', async (_event, repoPath: string) => {
    return pruneTeamHubStaleWorktrees(String(repoPath || ''))
  })

  ipcMain.handle('custom:teamHub:getProjectsOverview', async () => {
    return listTeamHubProjects()
  })

  ipcMain.handle('custom:teamHub:setActiveProject', async (_event, repoPath: string) => {
    return setActiveTeamHubProject(String(repoPath || ''))
  })

  ipcMain.handle('custom:teamHub:pickAndAddProject', async () => {
    return pickAndAddTeamHubProject(getMainWindow())
  })

  ipcMain.handle('custom:teamHub:createNewTask', async (_event, input: TeamHubCreateTaskInput) => {
    const res = await createNewTeamHubTask(input)
    if (res.ok && res.taskId) {
      activeViewedTaskId = res.taskId
      runtimeLoop?.notifyTaskChanged(activeViewedTaskId)
    }
    return res
  })

  ipcMain.handle('custom:teamHub:getProjectRules', async (_event, repoPath: string) => {
    return getTeamHubProjectRules(String(repoPath || ''))
  })

  ipcMain.handle(
    'custom:teamHub:saveProjectRules',
    async (_event, repoPath: string, rules: TeamHubProjectRuleItem[]) => {
      return saveTeamHubProjectRules(String(repoPath || ''), Array.isArray(rules) ? rules : [])
    }
  )

  ipcMain.handle(
    'custom:teamHub:savePastedImage',
    async (_event, dataUrl: string, fileName?: string) => {
      return saveTeamHubPastedImage(String(dataUrl || ''), fileName)
    }
  )

  ipcMain.handle(
    'custom:teamHub:toggleArchiveTask',
    async (_event, taskId: string, archived: boolean) => {
      return toggleArchivedTaskId(String(taskId || ''), Boolean(archived))
    }
  )

  ipcMain.handle('custom:teamHub:getFrameworkSyncOverview', async () => {
    return getFrameworkSyncOverview()
  })

  ipcMain.handle(
    'custom:teamHub:updateFrameworkSyncPreset',
    async (_event, input: TeamHubUpdateSyncPresetInput) => {
      return updateFrameworkSyncPreset(input)
    }
  )

  ipcMain.handle(
    'custom:teamHub:launchFrameworkSync',
    async (_event, input: TeamHubLaunchSyncInput) => {
      const res = await launchFrameworkSyncTask(input)
      if (res.ok && res.taskId) {
        activeViewedTaskId = res.taskId
      }
      return res
    }
  )

  ipcMain.handle('custom:teamHub:pickDirectoryForSync', async (_event, defaultPath?: string) => {
    return pickDirectoryForSync(getMainWindow(), defaultPath)
  })

  startUpstreamUpdateAutoMonitor((status) => {
    const win = getMainWindow()
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('custom:teamHub:upstreamUpdateStatus', status)
    }
  })

  if (runtimeLoop) {
    runtimeLoop.stop()
  }
  runtimeLoop = startTeamHubRuntimeLoop({
    getActiveTaskId: () => activeViewedTaskId,
    onSnapshot: (snapshot) => {
      const win = getMainWindow()
      if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('custom:teamHub:snapshotUpdate', snapshot)
      }
    },
    onNotify: (title, body) => {
      fireInterventionNotification(title, body)
    },
    onRelayedTask: (taskId) => {
      activeViewedTaskId = taskId
    }
  })

  registerTeamHubOpsIpcHandlers({
    getLatestSnapshot: () => runtimeLoop?.getLatestSnapshot() ?? null,
    onSelectTask: (taskId) => {
      activeViewedTaskId = taskId
      runtimeLoop?.notifyTaskChanged(taskId)
    }
  })
}
