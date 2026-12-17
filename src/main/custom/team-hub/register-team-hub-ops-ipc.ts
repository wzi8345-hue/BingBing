import { ipcMain } from 'electron'
import type {
  TeamHubBoardSnapshot,
  TeamHubCreateSyncPresetInput,
  TeamHubDirectLaunchInput,
  TeamHubEscalateDirectInput,
  TeamHubPatrolConfig,
  TeamHubTakeoverInput,
  TeamHubTakeoverSessionRef
} from '../../../shared/custom/team-hub/team-hub-types'
import { getTeamHubSnapshot } from './team-hub-board-client'
import { getWorktreeStructuredDiff } from './team-hub-diff'
import {
  escalateDirectSessionToTeam,
  launchDirectAgentSession,
  listDirectAgentSessions
} from './team-hub-direct-launch'
import { getAppInstallParity, pruneOldStageBundles } from './team-hub-install-parity'
import { fireInterventionNotification } from './team-hub-notify'
import { getPatrolConfig, runTeamHubPatrolNow, savePatrolConfig } from './team-hub-patrol'
import { buildTaskReceipt, listTaskReceipts, upsertTaskReceipt } from './team-hub-receipts'
import {
  createCustomSyncPreset,
  deleteCustomSyncPreset,
  verifySyncPreset
} from './team-hub-sync-ops'
import {
  clearSyncQueue,
  enqueueSyncPreset,
  removeQueuedSyncPreset,
  setSyncAutoRelay
} from './team-hub-sync-queue'
import {
  executeSessionTakeover,
  inspectTakeoverSession,
  listTakeoverHistory
} from './team-hub-takeover'

export function registerTeamHubOpsIpcHandlers(options: {
  getLatestSnapshot: () => TeamHubBoardSnapshot | null
  onSelectTask: (taskId: string) => void
}): void {
  ipcMain.handle(
    'custom:teamHub:createCustomSyncPreset',
    async (_event, input: TeamHubCreateSyncPresetInput) => createCustomSyncPreset(input)
  )

  ipcMain.handle('custom:teamHub:deleteCustomSyncPreset', async (_event, presetId: string) =>
    deleteCustomSyncPreset(String(presetId || ''))
  )

  ipcMain.handle('custom:teamHub:verifySyncPreset', async (_event, presetId: string) =>
    verifySyncPreset(String(presetId || ''))
  )

  ipcMain.handle('custom:teamHub:setSyncAutoRelay', async (_event, enabled: boolean) =>
    setSyncAutoRelay(Boolean(enabled))
  )

  ipcMain.handle('custom:teamHub:enqueueSyncPreset', async (_event, presetId: string) =>
    enqueueSyncPreset(String(presetId || ''))
  )

  ipcMain.handle('custom:teamHub:removeQueuedSyncPreset', async (_event, presetId: string) =>
    removeQueuedSyncPreset(String(presetId || ''))
  )

  ipcMain.handle('custom:teamHub:clearSyncQueue', async () => clearSyncQueue())

  ipcMain.handle('custom:teamHub:getAppInstallParity', async () => getAppInstallParity())

  ipcMain.handle('custom:teamHub:pruneOldStageBundles', async (_event, keepCount?: number) =>
    pruneOldStageBundles(typeof keepCount === 'number' ? keepCount : 2)
  )

  ipcMain.handle(
    'custom:teamHub:getWorktreeDiff',
    async (_event, worktreePath: string, baseRef?: string) =>
      getWorktreeStructuredDiff(String(worktreePath || ''), baseRef)
  )

  ipcMain.handle(
    'custom:teamHub:launchDirectAgent',
    async (_event, input: TeamHubDirectLaunchInput) => launchDirectAgentSession(input)
  )

  ipcMain.handle('custom:teamHub:listDirectSessions', async () => listDirectAgentSessions())

  ipcMain.handle(
    'custom:teamHub:escalateDirectSession',
    async (_event, input: TeamHubEscalateDirectInput) => {
      const res = await escalateDirectSessionToTeam(input)
      if (res.ok && res.taskId) {
        options.onSelectTask(res.taskId)
      }
      return res
    }
  )

  ipcMain.handle('custom:teamHub:getPatrolConfig', async () => getPatrolConfig())

  ipcMain.handle(
    'custom:teamHub:savePatrolConfig',
    async (_event, patch: Partial<TeamHubPatrolConfig>) => savePatrolConfig(patch || {})
  )

  ipcMain.handle('custom:teamHub:runPatrolNow', async () =>
    runTeamHubPatrolNow(options.getLatestSnapshot(), (t, b) => {
      fireInterventionNotification(t, b)
    })
  )

  ipcMain.handle('custom:teamHub:listTaskReceipts', async () => listTaskReceipts())

  ipcMain.handle(
    'custom:teamHub:saveCurrentTaskReceipt',
    async (_event, taskId?: string, projectName?: string) => {
      const snap = taskId ? await getTeamHubSnapshot(taskId) : options.getLatestSnapshot()
      if (!snap) {
        return listTaskReceipts()
      }
      const receipt = buildTaskReceipt(snap, projectName || 'default-project')
      if (!receipt) {
        return listTaskReceipts()
      }
      return upsertTaskReceipt(receipt)
    }
  )

  ipcMain.handle(
    'custom:teamHub:inspectTakeoverSession',
    async (_event, session: TeamHubTakeoverSessionRef) => inspectTakeoverSession(session)
  )

  ipcMain.handle(
    'custom:teamHub:takeoverAgentSession',
    async (_event, input: TeamHubTakeoverInput) => {
      const res = await executeSessionTakeover(input)
      if (res.ok && res.taskId) {
        options.onSelectTask(res.taskId)
      }
      return res
    }
  )

  ipcMain.handle('custom:teamHub:listTakeoverHistory', async () => listTakeoverHistory())
}
