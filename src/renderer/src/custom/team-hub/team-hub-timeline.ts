import type {
  TeamHubKiroTurn,
  TeamHubTaskChildItem,
  TeamHubWorkerCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import type { ResolvedAgentStudioCard } from './team-hub-studio-model'

export type CockpitTimelineEntry =
  | {
      kind: 'kiro-turn'
      id: string
      sortMs: number
      isAutoWakeup: boolean
      turn: TeamHubKiroTurn
      isLatestTurn: boolean
    }
  | {
      kind: 'worker-dispatch'
      id: string
      sortMs: number
      card: ResolvedAgentStudioCard
      dispatch: TeamHubWorkerCard | undefined
      isPrimaryForAgent: boolean
      isRunning: boolean
      timeLabel: string | null
    }

const MMDD_HMS_RE = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/

export function isAutoWakeupPrompt(prompt: string | null | undefined): boolean {
  const clean = (prompt || '').trim()
  return (
    clean.startsWith('【队友执行汇报') ||
    clean.startsWith('[队友执行汇报') ||
    clean.includes('自动唤醒钢铁侠总控')
  )
}

export function parseBoardTimestampMs(
  raw: string | null | undefined,
  refDate = new Date()
): number | null {
  const text = (raw || '').trim()
  if (!text) {
    return null
  }
  const m = MMDD_HMS_RE.exec(text)
  if (m) {
    const month = Number.parseInt(m[1], 10)
    const day = Number.parseInt(m[2], 10)
    const hour = Number.parseInt(m[3], 10)
    const min = Number.parseInt(m[4], 10)
    const sec = Number.parseInt(m[5] || '0', 10)
    let year = refDate.getFullYear()
    const cand = new Date(year, month - 1, day, hour, min, sec)
    if (cand.getTime() - refDate.getTime() > 14 * 24 * 60 * 60 * 1000) {
      year -= 1
    }
    return new Date(year, month - 1, day, hour, min, sec).getTime()
  }
  const parsed = Date.parse(text)
  return Number.isNaN(parsed) ? null : parsed
}

function isDispatchRunning(
  card: ResolvedAgentStudioCard,
  dispatch: TeamHubWorkerCard | undefined,
  isPrimaryForAgent: boolean
): boolean {
  if (!dispatch) {
    return isPrimaryForAgent && card.statusKey === 'running'
  }
  const ds = (dispatch.dispatchStatus || '').toLowerCase()
  const ws = (dispatch.workerState || '').toLowerCase()
  const matchesLiveOutput =
    Boolean(card.output?.live) &&
    (!card.output?.dispatchId || card.output.dispatchId === dispatch.dispatchId)
  return Boolean(
    matchesLiveOutput ||
    ds === 'dispatched' ||
    ds === 'running' ||
    ws === 'working' ||
    ws === 'active' ||
    ws === 'running' ||
    (isPrimaryForAgent && card.statusKey === 'running' && !dispatch.lastMail?.body)
  )
}

function hasRenderableDispatchContent(
  dispatch: TeamHubWorkerCard | undefined,
  running: boolean
): boolean {
  if (running) {
    return true
  }
  if (!dispatch) {
    return false
  }
  if (dispatch.lastMail?.body?.trim() || dispatch.lastMail?.subject?.trim()) {
    return true
  }
  const ws = (dispatch.workerState || '').toLowerCase()
  if (ws === 'stopped' || ws === 'cancelled' || ws === 'aborted') {
    return false
  }
  return Boolean(dispatch.outputPreview?.trim())
}

export function buildCockpitTimeline(params: {
  kiroTurns: TeamHubKiroTurn[]
  workerCards: ResolvedAgentStudioCard[]
  taskChildren: TeamHubTaskChildItem[]
  nowMs?: number
}): CockpitTimelineEntry[] {
  const { kiroTurns, workerCards, taskChildren } = params
  const nowMs = params.nowMs ?? Date.now()
  const refDate = new Date(nowMs)
  const childById = new Map<string, TeamHubTaskChildItem>()
  for (const child of taskChildren) {
    if (child.id) {
      childById.set(child.id, child)
    }
  }

  const entries: (CockpitTimelineEntry & { seq: number })[] = []
  let seq = 0

  for (let i = 0; i < kiroTurns.length; i += 1) {
    const turn = kiroTurns[i]
    const sortMs =
      typeof turn.startedAtMs === 'number' && Number.isFinite(turn.startedAtMs)
        ? turn.startedAtMs
        : i * 1000
    entries.push({
      kind: 'kiro-turn',
      id: `turn:${turn.id}:${i}`,
      sortMs,
      isAutoWakeup: isAutoWakeupPrompt(turn.userPrompt),
      turn,
      isLatestTurn: i === kiroTurns.length - 1,
      seq: (seq += 1)
    })
  }

  const latestTurnMs = entries.reduce((max, e) => Math.max(max, e.sortMs), 0)

  for (const card of workerCards) {
    const dispatches: (TeamHubWorkerCard | undefined)[] =
      card.workers.length > 0 ? card.workers : [card.worker]

    for (let idx = 0; idx < dispatches.length; idx += 1) {
      const disp = dispatches[idx]
      const isPrimaryForAgent = idx === 0
      const running = isDispatchRunning(card, disp, isPrimaryForAgent)
      if (!hasRenderableDispatchContent(disp, running)) {
        continue
      }

      const child = disp?.taskId ? childById.get(disp.taskId) : undefined
      const mailAtMs = parseBoardTimestampMs(disp?.lastMail?.at, refDate)
      const completedAtMs = parseBoardTimestampMs(child?.completedAt, refDate)
      const createdAtMs = parseBoardTimestampMs(child?.createdAt, refDate)
      const lastOutMs = parseBoardTimestampMs(disp?.lastOutputAt, refDate)

      const sortMs = running
        ? Math.max(createdAtMs ?? 0, lastOutMs ?? 0, latestTurnMs + 1, nowMs)
        : (mailAtMs ?? completedAtMs ?? lastOutMs ?? createdAtMs ?? latestTurnMs + idx + 1)

      const timeLabel =
        disp?.lastMail?.at || child?.completedAt || disp?.lastOutputAt || child?.createdAt || null

      entries.push({
        kind: 'worker-dispatch',
        id: `worker:${card.meta.id}:${disp?.dispatchId || disp?.taskId || idx}`,
        sortMs,
        card,
        dispatch: disp,
        isPrimaryForAgent,
        isRunning: running,
        timeLabel,
        seq: (seq += 1)
      })
    }
  }

  entries.sort((a, b) => {
    // Allow 1.5s tolerance when a worker mail triggers an automatic Kiro wakeup in the exact same second:
    // the worker's delivered report MUST appear right BEFORE Kiro's automatic wakeup reaction!
    const diff = a.sortMs - b.sortMs
    if (Math.abs(diff) <= 1500) {
      if (a.kind === 'worker-dispatch' && b.kind === 'kiro-turn' && b.isAutoWakeup) {
        return -1
      }
      if (b.kind === 'worker-dispatch' && a.kind === 'kiro-turn' && a.isAutoWakeup) {
        return 1
      }
    }
    if (diff !== 0) {
      return diff
    }
    if (a.kind !== b.kind) {
      return a.kind === 'kiro-turn' ? -1 : 1
    }
    return a.seq - b.seq
  })

  return entries
}
