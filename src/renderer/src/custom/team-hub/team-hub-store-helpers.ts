import type {
  TeamHubAgentId,
  TeamHubBoardSnapshot,
  TeamHubIntervention,
  TeamHubTaskCard,
  TeamHubThemeMode
} from '../../../../shared/custom/team-hub/team-hub-types'
import {
  getScopedKiroSession,
  isKiroActivelyRunning,
  isWorkerActivelyRunning
} from './team-hub-studio-model'

const WORKER_AGENTS: TeamHubAgentId[] = ['antigravity', 'codex', 'cursor']

export function classifyRailTaskBucket(
  task: TeamHubTaskCard,
  isSelected: boolean,
  hasKiroIssue: boolean,
  snapshot: TeamHubBoardSnapshot | null,
  interventionTaskIds: Set<string>
): { bucket: 'attention' | 'active' | 'done'; label: string; fg: string; bg: string } {
  if ((isSelected && hasKiroIssue) || interventionTaskIds.has(task.id)) {
    return {
      bucket: 'attention',
      label: '待你拍板',
      fg: 'var(--th-alert)',
      bg: 'var(--th-alert-bg)'
    }
  }
  const workerLive = WORKER_AGENTS.some((w) => {
    const scoped = isSelected ? snapshot?.agentOutputs.find((o) => o.id === w) : undefined
    return isWorkerActivelyRunning(scoped ?? task.agents[w])
  })
  const kiroBusy = isSelected
    ? isKiroActivelyRunning(snapshot)
    : (task.agents.kiro?.status || '').toLowerCase() === 'active'
  if (workerLive || kiroBusy) {
    return { bucket: 'active', label: '执行中 ●', fg: 'var(--th-codex)', bg: 'var(--th-codex-bg)' }
  }
  const st = task.status.toLowerCase()
  if (st === 'failed' || st === 'blocked' || st === 'error') {
    return { bucket: 'attention', label: '需处理', fg: 'var(--th-alert)', bg: 'var(--th-alert-bg)' }
  }
  if (st === 'succeeded' || st === 'done' || st === 'completed' || st === 'merged') {
    return { bucket: 'done', label: '已完成', fg: 'var(--th-cursor)', bg: 'var(--th-cursor-bg)' }
  }
  if (isSelected && (getScopedKiroSession(snapshot)?.turns.length ?? 0) > 0) {
    return {
      bucket: 'active',
      label: '本轮完成',
      fg: 'var(--th-cursor)',
      bg: 'var(--th-cursor-bg)'
    }
  }
  return {
    bucket: task.current ? 'active' : 'done',
    label: task.current ? '待你指示' : '已暂停',
    fg: 'var(--th-kiro)',
    bg: 'var(--th-kiro-bg)'
  }
}

export function resolveRailDotState(
  task: TeamHubTaskCard,
  agent: TeamHubAgentId,
  isSelected: boolean,
  hasKiroIssue: boolean,
  snapshot: TeamHubBoardSnapshot | null
): string {
  if (agent === 'kiro') {
    if (isSelected && hasKiroIssue) {
      return 'is-warn'
    }
    const busy = isSelected
      ? isKiroActivelyRunning(snapshot)
      : (task.agents.kiro?.status || '').toLowerCase() === 'active'
    if (busy) {
      return 'is-live'
    }
    if (
      (isSelected && (getScopedKiroSession(snapshot)?.turns.length ?? 0) > 0) ||
      task.children.length > 0 ||
      task.status === 'succeeded' ||
      task.status === 'done'
    ) {
      return 'is-done'
    }
    return ''
  }
  const scopedOut = isSelected ? snapshot?.agentOutputs.find((o) => o.id === agent) : undefined
  const entry = scopedOut ? { status: scopedOut.status, live: scopedOut.live } : task.agents[agent]
  if (!entry) {
    return ''
  }
  if (isWorkerActivelyRunning(entry)) {
    return 'is-live'
  }
  const st = (entry.status || '').toLowerCase()
  if (st === 'done' || st === 'succeeded' || st === 'completed') {
    return 'is-done'
  }
  return st === 'failed' || st === 'dead' || st === 'blocked' ? 'is-warn' : ''
}

const THEME_STORAGE_KEY = 'orca-bingbing:team-hub:theme-v41'

export function readSavedTeamHubTheme(): TeamHubThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'light' || raw === 'dark') {
      return raw
    }
  } catch {
    // ignore storage failures
  }
  return 'dark'
}

export function saveTeamHubTheme(mode: TeamHubThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // ignore storage failures
  }
}

export type SnapshotTransitionResult = {
  nextTaskId: string
  taskChanged: boolean
  justFinishedTurn: boolean
  justFinishedWorker: TeamHubAgentId | null
  turnCountChanged: boolean
  nextSeen: string[]
  nextModal: TeamHubIntervention | null
  nextToast: TeamHubIntervention | null
  notifyLatest: TeamHubIntervention | null
  autoPopPatch:
    | {
        selectedAgent: TeamHubAgentId
        inspectorOpen: true
        inspectorTab: 'transcript'
        lastAutoPoppedKey: string
      }
    | { lastAutoPoppedKey: null }
    | Record<string, never>
}

export function computeSnapshotTransition(params: {
  prevSnapshot: TeamHubBoardSnapshot | null
  nextSnapshot: TeamHubBoardSnapshot
  seenInterventionIds: string[]
  dismissedIds: string[]
  modalIntervention: TeamHubIntervention | null
  toastIntervention: TeamHubIntervention | null
  lastAutoPoppedKey: string | null
  isTeamHubActiveView: boolean
}): SnapshotTransitionResult {
  const {
    prevSnapshot,
    nextSnapshot,
    seenInterventionIds,
    dismissedIds,
    modalIntervention,
    toastIntervention,
    lastAutoPoppedKey,
    isTeamHubActiveView
  } = params

  const unseen = nextSnapshot.interventions.filter(
    (item) => !seenInterventionIds.includes(item.id) && !dismissedIds.includes(item.id)
  )
  let nextModal = modalIntervention
  let nextToast = toastIntervention
  let nextSeen = seenInterventionIds
  let notifyLatest: TeamHubIntervention | null = null

  if (unseen.length > 0) {
    const latest = unseen[0]
    nextSeen = [...seenInterventionIds, ...unseen.map((u) => u.id)]
    if (isTeamHubActiveView) {
      nextModal = latest
    } else {
      nextToast = latest
      notifyLatest = latest
    }
  }

  const prevTaskId = prevSnapshot?.selectedTaskId || prevSnapshot?.stateTaskId || ''
  const nextTaskId = nextSnapshot.selectedTaskId || nextSnapshot.stateTaskId || ''
  const taskChanged = Boolean(nextTaskId && nextTaskId !== prevTaskId)
  const prevTurnOpen =
    prevSnapshot?.kiroSession?.turnOpen ?? prevSnapshot?.coordinator?.busy ?? false
  const nextTurnOpen = nextSnapshot.kiroSession?.turnOpen ?? nextSnapshot.coordinator?.busy ?? false
  const justFinishedTurn = Boolean(prevSnapshot && !taskChanged && prevTurnOpen && !nextTurnOpen)
  const turnCountChanged =
    (prevSnapshot?.kiroSession?.turns.length ?? 0) !== (nextSnapshot.kiroSession?.turns.length ?? 0)

  const liveWorker = nextSnapshot.agentOutputs.find(
    (ao) => ao.id !== 'kiro' && (ao.live || ao.status === 'active')
  )
  const prevLiveWorker = prevSnapshot?.agentOutputs.find(
    (ao) => ao.id !== 'kiro' && (ao.live || ao.status === 'active')
  )
  const justFinishedWorker =
    !taskChanged && prevLiveWorker && (!liveWorker || liveWorker.id !== prevLiveWorker.id)
      ? prevLiveWorker.id
      : null
  const popKey = liveWorker ? `${nextTaskId}:${liveWorker.id}:${liveWorker.dispatchId || ''}` : null
  const shouldAutoPop = Boolean(liveWorker && popKey !== lastAutoPoppedKey)

  const autoPopPatch: SnapshotTransitionResult['autoPopPatch'] =
    shouldAutoPop && liveWorker && popKey
      ? {
          selectedAgent: liveWorker.id,
          inspectorOpen: true,
          inspectorTab: 'transcript',
          lastAutoPoppedKey: popKey
        }
      : popKey === null
        ? { lastAutoPoppedKey: null }
        : {}

  return {
    nextTaskId,
    taskChanged,
    justFinishedTurn,
    justFinishedWorker,
    turnCountChanged,
    nextSeen,
    nextModal,
    nextToast,
    notifyLatest,
    autoPopPatch
  }
}
