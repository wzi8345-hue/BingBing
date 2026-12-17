import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  TeamHubPresetTaskStatus,
  TeamHubSyncQueueState,
  TeamHubTaskCard
} from '../../../shared/custom/team-hub/team-hub-types'

const DEFAULT_QUEUE_FILE = join(homedir(), '.orca', 'team-sync-queue.json')

const EMPTY_QUEUE: TeamHubSyncQueueState = {
  autoRelay: false,
  queuedPresetIds: [],
  runningPresetId: null,
  runningTaskId: null,
  updatedAt: null
}

export async function readSyncQueueState(
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  try {
    const raw = JSON.parse(await readFile(queueFile, 'utf8')) as Partial<TeamHubSyncQueueState>
    return {
      autoRelay: Boolean(raw.autoRelay),
      queuedPresetIds: Array.isArray(raw.queuedPresetIds)
        ? raw.queuedPresetIds.filter(
            (v): v is string => typeof v === 'string' && v.trim().length > 0
          )
        : [],
      runningPresetId: typeof raw.runningPresetId === 'string' ? raw.runningPresetId : null,
      runningTaskId: typeof raw.runningTaskId === 'string' ? raw.runningTaskId : null,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null
    }
  } catch {
    return { ...EMPTY_QUEUE }
  }
}

export async function writeSyncQueueState(
  state: TeamHubSyncQueueState,
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  const next: TeamHubSyncQueueState = {
    ...state,
    queuedPresetIds: [...new Set(state.queuedPresetIds.filter(Boolean))],
    updatedAt: new Date().toISOString()
  }
  await mkdir(dirname(queueFile), { recursive: true })
  await writeFile(queueFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}

export async function setSyncAutoRelay(
  autoRelay: boolean,
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  const prev = await readSyncQueueState(queueFile)
  return writeSyncQueueState({ ...prev, autoRelay: Boolean(autoRelay) }, queueFile)
}

export async function enqueueSyncPreset(
  presetId: string,
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  const prev = await readSyncQueueState(queueFile)
  const clean = presetId.trim()
  if (!clean || prev.queuedPresetIds.includes(clean)) {
    return prev
  }
  return writeSyncQueueState(
    { ...prev, queuedPresetIds: [...prev.queuedPresetIds, clean] },
    queueFile
  )
}

export async function removeQueuedSyncPreset(
  presetId: string,
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  const prev = await readSyncQueueState(queueFile)
  return writeSyncQueueState(
    { ...prev, queuedPresetIds: prev.queuedPresetIds.filter((id) => id !== presetId) },
    queueFile
  )
}

export async function clearSyncQueue(
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  const prev = await readSyncQueueState(queueFile)
  return writeSyncQueueState({ ...prev, queuedPresetIds: [] }, queueFile)
}

export async function markSyncQueueRunning(
  presetId: string | null,
  taskId: string | null,
  queueFile = DEFAULT_QUEUE_FILE
): Promise<TeamHubSyncQueueState> {
  const prev = await readSyncQueueState(queueFile)
  return writeSyncQueueState(
    {
      ...prev,
      runningPresetId: presetId,
      runningTaskId: taskId,
      queuedPresetIds: presetId
        ? prev.queuedPresetIds.filter((id) => id !== presetId)
        : prev.queuedPresetIds
    },
    queueFile
  )
}

export function classifyTaskRunState(task: TeamHubTaskCard | undefined): {
  status: TeamHubPresetTaskStatus
  stage: string | null
} {
  if (!task) {
    return { status: 'none', stage: null }
  }
  const top = String(task.status || '').toLowerCase()
  if (top === 'failed' || top === 'error') {
    return { status: 'error', stage: '执行异常' }
  }
  const ags = task.agents || {}
  const activeEntry = (['antigravity', 'codex', 'cursor', 'kiro'] as const).find((id) => {
    const st = String(ags[id]?.status || '').toLowerCase()
    return Boolean(ags[id]?.live) || st === 'active' || st === 'working' || st === 'dispatched'
  })
  if (activeEntry) {
    const labelMap = {
      kiro: '钢铁侠调度中',
      antigravity: '美队出方案中',
      codex: '雷神执行中',
      cursor: '浩克审查中'
    }
    return { status: 'running', stage: labelMap[activeEntry] }
  }
  if (top === 'done' || top === 'completed' || top === 'succeeded' || top === 'closed') {
    return { status: 'done', stage: '已完成' }
  }
  const anyDone = Object.values(ags).some((a) => {
    const st = String(a?.status || '').toLowerCase()
    return st === 'done' || st === 'completed' || st === 'succeeded'
  })
  if (anyDone) {
    return { status: 'idle', stage: '等待下一步' }
  }
  return { status: 'idle', stage: null }
}
