import type {
  TeamHubAgentId,
  TeamHubAgentOutputItem,
  TeamHubBoardSnapshot,
  TeamHubGateItem,
  TeamHubKiroSession,
  TeamHubTaskCard,
  TeamHubWorkerCard
} from '../../../shared/custom/team-hub/team-hub-types'

export function emptyBoardSnapshot(
  baseUrl: string,
  taskId: string | undefined,
  queueItems: TeamHubBoardSnapshot['queueItems'],
  error: unknown
): TeamHubBoardSnapshot {
  return {
    connected: false,
    boardUrl: baseUrl,
    boardVersion: null,
    generatedAt: new Date().toLocaleTimeString(),
    error: error instanceof Error ? error.message : String(error),
    orcaReachable: false,
    orcaAppRunning: false,
    stateTaskId: null,
    selectedTaskId: taskId || null,
    sendTarget: null,
    run: null,
    coordinator: null,
    agentStrip: [],
    agentOutputs: [],
    pipeline: [],
    budget: null,
    gates: [],
    events: [],
    tasks: [],
    workers: [],
    queueItems,
    interventions: [],
    kiroSession: null
  }
}

export function parseAgentOutputs(rawList: unknown): TeamHubAgentOutputItem[] {
  if (!Array.isArray(rawList)) {
    return []
  }
  return (rawList as Record<string, unknown>[]).map((item) => {
    const id = String(item.id || item.agent || 'kiro') as TeamHubAgentId
    const rawUsage =
      item.usage && typeof item.usage === 'object' ? (item.usage as Record<string, unknown>) : null
    return {
      id,
      agent: id,
      title: String(item.title || id),
      subtitle: String(item.subtitle || ''),
      status: String(item.status || 'none'),
      live: Boolean(item.live),
      handle: typeof item.handle === 'string' ? item.handle : null,
      dispatchId: typeof item.dispatchId === 'string' ? item.dispatchId : null,
      taskId: typeof item.taskId === 'string' ? item.taskId : null,
      workerState: typeof item.workerState === 'string' ? item.workerState : null,
      lastAction: typeof item.lastAction === 'string' ? item.lastAction : '',
      lastOutputAt: typeof item.lastOutputAt === 'string' ? item.lastOutputAt : null,
      liveScreen: typeof item.liveScreen === 'string' ? item.liveScreen : '',
      transcript: typeof item.transcript === 'string' ? item.transcript : '',
      truncated: Boolean(item.truncated),
      usageLine: typeof item.usageLine === 'string' ? item.usageLine : '',
      usage: rawUsage
        ? {
            model: typeof rawUsage.model === 'string' ? rawUsage.model : null,
            effort: typeof rawUsage.effort === 'string' ? rawUsage.effort : null,
            contextPercent:
              typeof rawUsage.contextPercent === 'number' ? rawUsage.contextPercent : null,
            sessionTotal: typeof rawUsage.sessionTotal === 'number' ? rawUsage.sessionTotal : null,
            lastTurn: typeof rawUsage.lastTurn === 'number' ? rawUsage.lastTurn : null,
            lastTurnAt: typeof rawUsage.lastTurnAt === 'string' ? rawUsage.lastTurnAt : null,
            unitLabel: typeof rawUsage.unitLabel === 'string' ? rawUsage.unitLabel : null,
            sessionId: typeof rawUsage.sessionId === 'string' ? rawUsage.sessionId : null,
            turnOpen: Boolean(rawUsage.turnOpen)
          }
        : null,
      source: typeof item.source === 'string' ? item.source : null,
      note: typeof item.note === 'string' ? item.note : null,
      sessionEnded: Boolean(item.sessionEnded),
      trustPrompt: Boolean(item.trustPrompt),
      endedReason: typeof item.endedReason === 'string' ? item.endedReason : null
    }
  })
}

export function parseTasks(
  rawList: unknown,
  shortNames: Record<string, string>
): TeamHubTaskCard[] {
  if (!Array.isArray(rawList)) {
    return []
  }
  return (rawList as Record<string, unknown>[]).map((t) => {
    const id = String(t.id || '')
    const rawChildren = Array.isArray(t.children) ? (t.children as Record<string, unknown>[]) : []
    return {
      id,
      idShort: String(t.idShort || id),
      name: shortNames[id] || (typeof t.name === 'string' ? t.name : null),
      title: String(t.title || id),
      status: String(t.status || 'ready'),
      createdAt: typeof t.createdAt === 'string' ? t.createdAt : null,
      completedAt: typeof t.completedAt === 'string' ? t.completedAt : null,
      resultPreview: typeof t.resultPreview === 'string' ? t.resultPreview : null,
      runId: typeof t.runId === 'string' ? t.runId : null,
      current: Boolean(t.current),
      children: rawChildren.map((c) => ({
        id: String(c.id || ''),
        idShort: String(c.idShort || c.id || ''),
        title: String(c.title || c.id || ''),
        status: String(c.status || 'ready'),
        createdAt: typeof c.createdAt === 'string' ? c.createdAt : null,
        completedAt: typeof c.completedAt === 'string' ? c.completedAt : null
      })),
      agents: (t.agents as TeamHubTaskCard['agents']) || {}
    }
  })
}

export function collectTaskFamilyIds(
  effectiveTaskId: string | null,
  tasks: TeamHubTaskCard[],
  workers: TeamHubWorkerCard[]
): Set<string> {
  const family = new Set<string>()
  if (!effectiveTaskId) {
    return family
  }
  family.add(effectiveTaskId)
  const selected = tasks.find((t) => t.id === effectiveTaskId)
  if (selected) {
    for (const child of selected.children) {
      if (child.id) {
        family.add(child.id)
      }
    }
  }
  for (const w of workers) {
    if (w.parentTaskId === effectiveTaskId && w.taskId) {
      family.add(w.taskId)
    }
  }
  return family
}

export function sanitizeAgentOutputsForTask(
  items: TeamHubAgentOutputItem[],
  effectiveTaskId: string | null,
  kiroSession: TeamHubKiroSession | null,
  liveKiroMismatch: boolean,
  familyTaskIds?: Set<string>
): TeamHubAgentOutputItem[] {
  const allowedIds =
    familyTaskIds && familyTaskIds.size > 0
      ? familyTaskIds
      : effectiveTaskId
        ? new Set([effectiveTaskId])
        : new Set<string>()

  return items.map((item) => {
    if (item.id === 'kiro') {
      if (!liveKiroMismatch) {
        return item
      }
      return {
        ...item,
        status: kiroSession ? (kiroSession.turnOpen ? 'active' : 'done') : 'none',
        live: false,
        taskId: effectiveTaskId,
        liveScreen: '',
        transcript: '',
        sessionEnded: false,
        endedReason: null,
        note: kiroSession
          ? '按 Task ID 严格隔离展示本任务 Kiro 会话记录'
          : '该任务当前暂无独立的 Kiro 会话流记录',
        usage: kiroSession
          ? {
              ...item.usage,
              sessionId: kiroSession.sessionId,
              turnOpen: kiroSession.turnOpen
            }
          : null
      }
    }

    if (allowedIds.size > 0 && item.taskId && !allowedIds.has(item.taskId)) {
      return {
        ...item,
        status: 'none',
        live: false,
        taskId: null,
        dispatchId: null,
        liveScreen: '',
        transcript: '',
        lastAction: '',
        note: '当前任务尚未派发此 Agent'
      }
    }
    return item
  })
}

export function parseGates(rawGates: unknown): TeamHubGateItem[] {
  if (!Array.isArray(rawGates)) {
    return []
  }
  return (rawGates as Record<string, unknown>[]).map((g, idx) => ({
    id: String(g.id || `gate-${idx}`),
    title: String(g.title || g.question || '待确认门控'),
    status: String(g.status || 'open'),
    kind: typeof g.kind === 'string' ? g.kind : undefined,
    detail:
      typeof g.detail === 'string'
        ? g.detail
        : typeof g.question === 'string'
          ? g.question
          : undefined,
    agent: typeof g.agent === 'string' ? g.agent : undefined,
    taskId: typeof g.taskId === 'string' ? g.taskId : undefined
  }))
}
