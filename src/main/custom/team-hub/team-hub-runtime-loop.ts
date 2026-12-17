import type { TeamHubBoardSnapshot } from '../../../shared/custom/team-hub/team-hub-types'
import { getTeamHubSnapshot } from './team-hub-board-client'
import {
  dispatchPatrolEventOnce,
  getPatrolConfig,
  isPatrolDue,
  runTeamHubPatrolNow
} from './team-hub-patrol'
import { buildTaskReceipt, upsertTaskReceipt } from './team-hub-receipts'
import { createTeamHubSseClient, type TeamHubSseController } from './team-hub-sse-client'
import { tickSyncQueueRelay } from './team-hub-sync-ops'
import { classifyTaskRunState } from './team-hub-sync-queue'

export type TeamHubRuntimeLoopHandle = {
  notifyTaskChanged: (taskId?: string) => void
  getLatestSnapshot: () => TeamHubBoardSnapshot | null
  isStreamConnected: () => boolean
  stop: () => void
}

export function startTeamHubRuntimeLoop(options: {
  getActiveTaskId: () => string | undefined
  onSnapshot: (snapshot: TeamHubBoardSnapshot) => void
  onNotify: (title: string, body: string) => void
  onRelayedTask: (taskId: string) => void
}): TeamHubRuntimeLoopHandle {
  let latestSnapshot: TeamHubBoardSnapshot | null = null
  let fetchInFlight = false
  let pendingFetch = false
  let lastIntervalPatrolMs = 0
  const prevTaskStates = new Map<string, string>()

  let sse: TeamHubSseController | null = null

  const processSnapshotSideEffects = async (snap: TeamHubBoardSnapshot): Promise<void> => {
    for (const alert of snap.interventions) {
      if (alert.kind === 'watchdog_stall') {
        void dispatchPatrolEventOnce(
          alert.id,
          'stall',
          alert.title,
          alert.summary,
          options.onNotify
        )
      }
    }
    for (const task of snap.tasks) {
      const cur = classifyTaskRunState(task).status
      const prev = prevTaskStates.get(task.id)
      prevTaskStates.set(task.id, cur)
      if (prev === 'running' && (cur === 'done' || cur === 'idle')) {
        const label = task.name || task.idShort || task.id
        void dispatchPatrolEventOnce(
          `finish-${task.id}-${task.children.length}`,
          'finish',
          `饼饼 · 任务阶段已完成：${label}`,
          `${task.title || label} 当前已结束活跃执行，请打开饼饼验收结果。`,
          options.onNotify
        )
        if (task.id === (snap.selectedTaskId || snap.stateTaskId)) {
          const receipt = buildTaskReceipt(snap)
          if (receipt) {
            void upsertTaskReceipt(receipt).catch(() => undefined)
          }
        }
      }
    }
    if (snap.connected) {
      void tickSyncQueueRelay(snap.tasks, (_presetId, taskId) => {
        if (taskId) {
          options.onRelayedTask(taskId)
        }
        options.onNotify(
          '饼饼 · 自动接力已启动',
          '上一项固定同步任务已结束，队列中下一项已自动开始。'
        )
      }).catch(() => undefined)
    }
  }

  const pullAndEmit = async (): Promise<void> => {
    if (fetchInFlight) {
      pendingFetch = true
      return
    }
    fetchInFlight = true
    const targetTask = options.getActiveTaskId()
    try {
      const snap = await getTeamHubSnapshot(targetTask)
      const enriched: TeamHubBoardSnapshot = {
        ...snap,
        streamConnected: Boolean(sse?.isConnected())
      }
      latestSnapshot = enriched
      if (!targetTask || !options.getActiveTaskId() || targetTask === options.getActiveTaskId()) {
        options.onSnapshot(enriched)
      }
      await processSnapshotSideEffects(enriched)
    } catch {
      // Ignore transient poll errors
    } finally {
      fetchInFlight = false
      if (pendingFetch) {
        pendingFetch = false
        void pullAndEmit()
      }
    }
  }

  sse = createTeamHubSseClient({
    getTaskId: options.getActiveTaskId,
    onTrigger: () => void pullAndEmit(),
    onStatusChange: () => void pullAndEmit()
  })

  // Fallback heartbeat (8s when SSE healthy, faster recovery handled by SSE backoff)
  const heartbeat = setInterval(() => {
    if (!sse?.isConnected()) {
      void pullAndEmit()
    }
  }, 4000)

  const patrolTimer = setInterval(() => {
    void getPatrolConfig()
      .then((cfg) => {
        if (!cfg.enabled) {
          return
        }
        const now = Date.now()
        const intervalDue = now - lastIntervalPatrolMs >= cfg.intervalMinutes * 60_000
        if (isPatrolDue(cfg) || (cfg.dailyHour === null && intervalDue)) {
          lastIntervalPatrolMs = now
          void runTeamHubPatrolNow(latestSnapshot, options.onNotify, undefined, false).catch(
            () => undefined
          )
        }
      })
      .catch(() => undefined)
  }, 60_000)

  return {
    notifyTaskChanged: () => {
      sse?.restart(options.getActiveTaskId())
      void pullAndEmit()
    },
    getLatestSnapshot: () => latestSnapshot,
    isStreamConnected: () => Boolean(sse?.isConnected()),
    stop: () => {
      clearInterval(heartbeat)
      clearInterval(patrolTimer)
      sse?.stop()
    }
  }
}
