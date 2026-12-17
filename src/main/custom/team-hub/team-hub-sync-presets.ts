import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  TeamHubFrameworkSyncItem,
  TeamHubFrameworkSyncOverview,
  TeamHubFrameworkSyncPreset,
  TeamHubLaunchSyncInput,
  TeamHubLaunchSyncResult,
  TeamHubTaskCard,
  TeamHubUpdateSyncPresetInput
} from '../../../shared/custom/team-hub/team-hub-types'
import { getTeamHubSnapshot } from './team-hub-board-client'
import { createNewTeamHubTask } from './team-hub-projects'
import {
  buildDefaultFrameworkSyncPresets,
  buildFrameworkSyncPrompt
} from './team-hub-sync-defaults'
import { inspectFrameworkSyncPreset } from './team-hub-sync-inspect'
import {
  classifyTaskRunState,
  enqueueSyncPreset,
  markSyncQueueRunning,
  readSyncQueueState
} from './team-hub-sync-queue'

const DEFAULT_CONFIG_FILE = join(homedir(), '.orca', 'team-sync-presets.json')

type StoredPresetsPayload = {
  version: number
  presets: TeamHubFrameworkSyncPreset[]
}

function normPath(p: string): string {
  return p.trim().replace(/\/+$/, '')
}

function mergeWithBuiltInDefaults(
  saved: TeamHubFrameworkSyncPreset[]
): TeamHubFrameworkSyncPreset[] {
  const defaults = buildDefaultFrameworkSyncPresets()
  const savedById = new Map(saved.map((item) => [item.id, item]))
  const merged: TeamHubFrameworkSyncPreset[] = defaults.map((def) => {
    const existing = savedById.get(def.id)
    if (!existing) {
      return def
    }
    return {
      ...def,
      kind: existing.kind === 'custom-sop' ? 'custom-sop' : 'framework-sync',
      name: existing.name?.trim() || def.name,
      subtitle: existing.subtitle?.trim() || def.subtitle,
      projectPath: normPath(existing.projectPath || def.projectPath),
      sourceRepoPath: normPath(existing.sourceRepoPath || def.sourceRepoPath),
      sourceBranch: existing.sourceBranch?.trim() || def.sourceBranch,
      targetRepoPath: normPath(existing.targetRepoPath || def.targetRepoPath),
      targetBranch: existing.targetBranch?.trim() || def.targetBranch,
      lastSyncedSourceSha:
        existing.lastSyncedSourceSha === undefined
          ? def.lastSyncedSourceSha
          : existing.lastSyncedSourceSha,
      lastTriggeredAt: existing.lastTriggeredAt ?? null,
      lastTaskId: existing.lastTaskId ?? null,
      extraRules: typeof existing.extraRules === 'string' ? existing.extraRules : def.extraRules,
      promptTemplate: existing.promptTemplate ?? def.promptTemplate
    }
  })

  for (const extra of saved) {
    if (!defaults.some((d) => d.id === extra.id) && extra.id?.trim()) {
      merged.push({
        ...extra,
        kind: extra.kind === 'framework-sync' ? 'framework-sync' : 'custom-sop',
        builtIn: false
      })
    }
  }
  return merged
}

export async function loadFrameworkSyncPresets(
  configFile = DEFAULT_CONFIG_FILE
): Promise<TeamHubFrameworkSyncPreset[]> {
  try {
    const raw = await readFile(configFile, 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoredPresetsPayload>
    if (Array.isArray(parsed.presets)) {
      return mergeWithBuiltInDefaults(parsed.presets)
    }
  } catch {
    // First-time load: fall back to verified built-in defaults
  }
  return buildDefaultFrameworkSyncPresets()
}

export async function saveFrameworkSyncPresets(
  presets: TeamHubFrameworkSyncPreset[],
  configFile = DEFAULT_CONFIG_FILE
): Promise<void> {
  await mkdir(dirname(configFile), { recursive: true })
  const payload: StoredPresetsPayload = { version: 2, presets }
  await writeFile(configFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

async function loadBoardTasksSafe(boardTasks?: TeamHubTaskCard[]): Promise<TeamHubTaskCard[]> {
  if (boardTasks) {
    return boardTasks
  }
  try {
    const snap = await getTeamHubSnapshot()
    return snap.connected ? snap.tasks : []
  } catch {
    return []
  }
}

export async function getFrameworkSyncOverview(
  configFile = DEFAULT_CONFIG_FILE,
  boardTasks?: TeamHubTaskCard[]
): Promise<TeamHubFrameworkSyncOverview> {
  const [presets, tasks, queueRaw] = await Promise.all([
    loadFrameworkSyncPresets(configFile),
    loadBoardTasksSafe(boardTasks),
    readSyncQueueState()
  ])
  const items: TeamHubFrameworkSyncItem[] = await Promise.all(
    presets.map(async (preset) => ({
      preset,
      live: await inspectFrameworkSyncPreset(preset, tasks)
    }))
  )
  const activeItem = items.find((i) => i.live.lastTaskStatus === 'running')
  const queue = {
    ...queueRaw,
    runningPresetId: activeItem?.preset.id ?? queueRaw.runningPresetId,
    runningTaskId: activeItem?.preset.lastTaskId ?? queueRaw.runningTaskId
  }
  if (!activeItem && queueRaw.runningTaskId) {
    const st = classifyTaskRunState(tasks.find((t) => t.id === queueRaw.runningTaskId))
    if (st.status !== 'running') {
      queue.runningPresetId = null
      queue.runningTaskId = null
    }
  }
  return {
    configFile,
    scannedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    queue,
    items
  }
}

export async function updateFrameworkSyncPreset(
  input: TeamHubUpdateSyncPresetInput,
  configFile = DEFAULT_CONFIG_FILE
): Promise<TeamHubFrameworkSyncOverview> {
  const presets = await loadFrameworkSyncPresets(configFile)
  const idx = presets.findIndex((p) => p.id === input.id)
  if (idx === -1) {
    throw new Error(`未找到固定任务预设：${input.id}`)
  }
  const prev = presets[idx]
  const nextSource =
    input.sourceRepoPath !== undefined ? normPath(input.sourceRepoPath) : prev.sourceRepoPath
  presets[idx] = {
    ...prev,
    name: input.name !== undefined ? input.name.trim() || prev.name : prev.name,
    subtitle: input.subtitle !== undefined ? input.subtitle.trim() : prev.subtitle,
    projectPath:
      input.projectPath !== undefined ? normPath(input.projectPath) || nextSource : nextSource,
    sourceRepoPath: nextSource,
    sourceBranch:
      input.sourceBranch !== undefined
        ? input.sourceBranch.trim() || prev.sourceBranch
        : prev.sourceBranch,
    targetRepoPath:
      input.targetRepoPath !== undefined ? normPath(input.targetRepoPath) : prev.targetRepoPath,
    targetBranch:
      input.targetBranch !== undefined
        ? input.targetBranch.trim() || prev.targetBranch
        : prev.targetBranch,
    lastSyncedSourceSha:
      input.lastSyncedSourceSha !== undefined
        ? input.lastSyncedSourceSha?.trim() || null
        : prev.lastSyncedSourceSha,
    extraRules: input.extraRules !== undefined ? input.extraRules : prev.extraRules,
    promptTemplate: input.promptTemplate !== undefined ? input.promptTemplate : prev.promptTemplate
  }
  await saveFrameworkSyncPresets(presets, configFile)
  return getFrameworkSyncOverview(configFile, [])
}

export async function launchFrameworkSyncTask(
  input: TeamHubLaunchSyncInput,
  configFile = DEFAULT_CONFIG_FILE
): Promise<TeamHubLaunchSyncResult> {
  const [presets, tasks, queue] = await Promise.all([
    loadFrameworkSyncPresets(configFile),
    loadBoardTasksSafe(),
    readSyncQueueState()
  ])
  const idx = presets.findIndex((p) => p.id === input.presetId)
  if (idx === -1) {
    return { ok: false, presetId: input.presetId, error: `未找到固定任务：${input.presetId}` }
  }
  const preset = presets[idx]
  const live = await inspectFrameworkSyncPreset(preset, tasks)
  if (!live.readyToRun) {
    return {
      ok: false,
      presetId: preset.id,
      error: `目录不存在：${!live.sourceExists ? preset.sourceRepoPath : preset.targetRepoPath}`
    }
  }
  const anotherRunning = presets.some(
    (p) =>
      p.id !== preset.id &&
      p.lastTaskId &&
      classifyTaskRunState(tasks.find((t) => t.id === p.lastTaskId)).status === 'running'
  )
  if ((input.enqueueIfBusy || queue.autoRelay) && anotherRunning) {
    await enqueueSyncPreset(preset.id)
    return {
      ok: true,
      presetId: preset.id,
      queued: true,
      output: `检测到另一项固定任务正在运行，已将「${preset.name}」加入自动接力队列`
    }
  }
  const prompt = buildFrameworkSyncPrompt(preset, live, input.extraNote)
  const shaSuffix = live.sourceHeadSha ? `-${live.sourceHeadSha.slice(0, 7)}` : ''
  const result = await createNewTeamHubTask({
    projectPath: preset.projectPath || preset.sourceRepoPath,
    shortName: `${preset.shortNamePrefix}${shaSuffix}`,
    mode: input.mode || 'standard',
    targetCwd: preset.kind === 'framework-sync' ? preset.targetRepoPath : undefined,
    prompt
  })
  if (result.ok) {
    presets[idx] = {
      ...preset,
      lastTriggeredAt: new Date().toISOString(),
      lastTaskId: result.taskId ?? preset.lastTaskId
    }
    await saveFrameworkSyncPresets(presets, configFile).catch(() => undefined)
    await markSyncQueueRunning(preset.id, result.taskId ?? null).catch(() => undefined)
  }
  return { ...result, presetId: preset.id, promptPreview: prompt }
}
