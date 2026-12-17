import type {
  TeamHubCreateSyncPresetInput,
  TeamHubFrameworkSyncOverview,
  TeamHubFrameworkSyncPreset,
  TeamHubSyncVerificationResult,
  TeamHubTaskCard
} from '../../../shared/custom/team-hub/team-hub-types'
import { verifyFrameworkSyncResult } from './team-hub-diff'
import {
  getFrameworkSyncOverview,
  launchFrameworkSyncTask,
  loadFrameworkSyncPresets,
  saveFrameworkSyncPresets
} from './team-hub-sync-presets'
import {
  classifyTaskRunState,
  markSyncQueueRunning,
  readSyncQueueState,
  removeQueuedSyncPreset
} from './team-hub-sync-queue'

function normPath(p: string): string {
  return p.trim().replace(/\/+$/, '')
}

export async function createCustomSyncPreset(
  input: TeamHubCreateSyncPresetInput,
  configFile?: string
): Promise<TeamHubFrameworkSyncOverview> {
  const name = input.name.trim()
  const projectPath = normPath(input.projectPath || input.sourceRepoPath || '')
  if (!name) {
    throw new Error('请填写固定任务名称')
  }
  if (!projectPath) {
    throw new Error('请填写目标项目本地路径')
  }
  const presets = await loadFrameworkSyncPresets(configFile)
  const slug = name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '-').slice(0, 18) || 'sop'
  const id = `sop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
  const created: TeamHubFrameworkSyncPreset = {
    id,
    kind: input.kind === 'framework-sync' ? 'framework-sync' : 'custom-sop',
    name,
    subtitle: input.subtitle?.trim() || `${name}（自定义固定任务）`,
    badge: input.badge?.trim() || (input.kind === 'framework-sync' ? '框架同步' : '自定义 SOP'),
    accent: input.accent || 'cursor',
    shortNamePrefix: slug,
    projectPath,
    sourceRepoPath: normPath(input.sourceRepoPath || projectPath),
    sourceBranch: input.sourceBranch?.trim() || 'main',
    targetRepoPath: normPath(input.targetRepoPath || projectPath),
    targetBranch: input.targetBranch?.trim() || 'main',
    lastSyncedSourceSha: null,
    lastTriggeredAt: null,
    lastTaskId: null,
    scopeSummary: (input.scopeSummary || []).map((s) => s.trim()).filter(Boolean),
    verifyCommands: (input.verifyCommands || []).map((s) => s.trim()).filter(Boolean),
    extraRules: input.extraRules?.trim() || '',
    promptTemplate: input.promptTemplate?.trim() || '',
    builtIn: false
  }
  await saveFrameworkSyncPresets([...presets, created], configFile)
  return getFrameworkSyncOverview(configFile, [])
}

export async function deleteCustomSyncPreset(
  presetId: string,
  configFile?: string
): Promise<TeamHubFrameworkSyncOverview> {
  const presets = await loadFrameworkSyncPresets(configFile)
  const target = presets.find((p) => p.id === presetId)
  if (!target) {
    throw new Error(`未找到固定任务：${presetId}`)
  }
  if (target.builtIn) {
    throw new Error('内置框架同步预设不可删除，仅支持编辑本地路径与基线')
  }
  await saveFrameworkSyncPresets(
    presets.filter((p) => p.id !== presetId),
    configFile
  )
  await removeQueuedSyncPreset(presetId).catch(() => undefined)
  return getFrameworkSyncOverview(configFile, [])
}

export async function verifySyncPreset(
  presetId: string,
  configFile?: string
): Promise<TeamHubSyncVerificationResult> {
  const presets = await loadFrameworkSyncPresets(configFile)
  const preset = presets.find((p) => p.id === presetId)
  if (!preset) {
    throw new Error(`未找到固定任务：${presetId}`)
  }
  return verifyFrameworkSyncResult(preset.id, preset.sourceRepoPath, preset.targetRepoPath)
}

let relayInFlight = false

export async function tickSyncQueueRelay(
  tasks: TeamHubTaskCard[],
  onRelayed?: (presetId: string, taskId: string | null) => void
): Promise<void> {
  if (relayInFlight) {
    return
  }
  const queue = await readSyncQueueState()
  if (!queue.autoRelay || queue.queuedPresetIds.length === 0) {
    return
  }
  const presets = await loadFrameworkSyncPresets()
  const anyRunning = presets.some(
    (p) =>
      p.lastTaskId &&
      classifyTaskRunState(tasks.find((t) => t.id === p.lastTaskId)).status === 'running'
  )
  if (anyRunning) {
    return
  }
  if (queue.runningTaskId) {
    const tracked = classifyTaskRunState(tasks.find((t) => t.id === queue.runningTaskId))
    if (tracked.status === 'running') {
      return
    }
    await markSyncQueueRunning(null, null)
  }
  const nextId = queue.queuedPresetIds[0]
  if (!nextId) {
    return
  }
  relayInFlight = true
  try {
    await removeQueuedSyncPreset(nextId)
    const res = await launchFrameworkSyncTask({ presetId: nextId, mode: 'standard' })
    if (res.ok && !res.queued) {
      onRelayed?.(nextId, res.taskId ?? null)
    }
  } finally {
    relayInFlight = false
  }
}
