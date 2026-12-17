import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import type {
  TeamHubKiroSession,
  TeamHubKiroStep,
  TeamHubKiroTurn
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  KIRO_SESSIONS_ROOT,
  classifyKiroTool,
  extractExplicitTaskIdFromUserPrompt,
  extractHumanPrompt,
  extractTurnCredits,
  firstSentence,
  fmtLocalTime,
  resolveSessionFileForTask
} from './team-hub-kiro-index'

export { extractExplicitTaskIdFromUserPrompt } from './team-hub-kiro-index'

type TaggedTurn = TeamHubKiroTurn & { ownerTaskId: string | null }

function parseEventMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw)
    if (!Number.isNaN(ms)) {
      return ms
    }
  }
  return null
}

export function parseKiroSessionForTask(params: {
  raw: string
  targetTaskId: string
  sessionId: string
  fallbackModel?: string | null
  fallbackEffort?: string | null
}): TeamHubKiroSession | null {
  const { raw, targetTaskId, sessionId, fallbackModel, fallbackEffort } = params
  const allTurns: TaggedTurn[] = []
  const toolIndex = new Map<string, TeamHubKiroStep>()
  let activeTurn: TaggedTurn | null = null
  let currentOwnerTaskId: string | null = null

  const ensureTurn = (ts: string, tsMs: number | null, fallbackPrompt = ''): TaggedTurn => {
    if (!activeTurn) {
      activeTurn = {
        id: `turn-${allTurns.length + 1}`,
        index: allTurns.length + 1,
        startedAt: ts,
        startedAtMs: tsMs,
        endedAt: null,
        endedAtMs: null,
        running: true,
        userPrompt: fallbackPrompt,
        steps: [],
        assistantReply: '',
        ownerTaskId: currentOwnerTaskId
      }
      allTurns.push(activeTurn)
    }
    return activeTurn
  }

  for (const line of raw.split('\n')) {
    if (!line.trim()) {
      continue
    }
    let obj: Record<string, unknown>
    try {
      obj = JSON.parse(line) as Record<string, unknown>
    } catch {
      continue
    }
    const payload =
      obj.payload && typeof obj.payload === 'object'
        ? (obj.payload as Record<string, unknown>)
        : obj
    const typ = String(payload.type || payload.kind || '')
    const ts = fmtLocalTime(obj.timestamp)
    const tsMs = parseEventMs(obj.timestamp)

    if (typ === 'user') {
      const rawContent = String(payload.content || '')
      const explicitTask = extractExplicitTaskIdFromUserPrompt(rawContent)
      if (explicitTask) {
        currentOwnerTaskId = explicitTask
      }
      activeTurn = {
        id: String(obj.id || `turn-${allTurns.length + 1}`),
        index: allTurns.length + 1,
        startedAt: ts,
        startedAtMs: tsMs,
        endedAt: null,
        endedAtMs: null,
        running: true,
        userPrompt: extractHumanPrompt(rawContent),
        steps: [],
        assistantReply: '',
        ownerTaskId: currentOwnerTaskId
      }
      allTurns.push(activeTurn)
      continue
    }

    if (typ === 'turn_start') {
      ensureTurn(ts, tsMs).running = true
      continue
    }

    if (typ === 'assistant') {
      const content = String(payload.content || '').trim()
      if (!content) {
        continue
      }
      const t = ensureTurn(ts, tsMs)
      if (String(payload.operationType || '') === 'Reasoning') {
        t.steps.push({
          id: String(obj.id || `r-${t.steps.length}`),
          kind: 'reasoning',
          badge: '思考分析',
          title: firstSentence(content),
          detail: content,
          status: 'done',
          ts
        })
      } else {
        if (t.assistantReply) {
          t.steps.push({
            id: `say-${t.steps.length}`,
            kind: 'reasoning',
            badge: '过程说明',
            title: firstSentence(t.assistantReply),
            detail: t.assistantReply,
            status: 'done',
            ts
          })
        }
        t.assistantReply = content
      }
      continue
    }

    if (typ === 'tool_call') {
      const t = ensureTurn(ts, tsMs)
      if (t.assistantReply) {
        t.steps.push({
          id: `say-${t.steps.length}`,
          kind: 'reasoning',
          badge: '过程说明',
          title: firstSentence(t.assistantReply),
          detail: t.assistantReply,
          status: 'done',
          ts
        })
        t.assistantReply = ''
      }
      const toolName = String(payload.toolName || payload.title || 'tool')
      const args =
        payload.args && typeof payload.args === 'object'
          ? (payload.args as Record<string, unknown>)
          : {}
      const desc = String(args.description || payload.explanation || '').trim()
      const fileArg = typeof args.path === 'string' ? args.path : ''
      const cmdArg = typeof args.command === 'string' ? args.command : ''
      const step: TeamHubKiroStep = {
        id: String(payload.toolCallId || obj.id || `tool-${t.steps.length}`),
        kind: 'tool',
        badge: classifyKiroTool(toolName, `${desc} ${cmdArg}`),
        title: desc || (fileArg ? basename(fileArg) : '') || firstSentence(cmdArg, 76) || toolName,
        detail: fileArg || cmdArg || undefined,
        status: 'running',
        ts
      }
      t.steps.push(step)
      if (typeof payload.toolCallId === 'string') {
        toolIndex.set(payload.toolCallId, step)
      }
      continue
    }

    if (typ === 'tool_result') {
      const callId = typeof payload.toolCallId === 'string' ? payload.toolCallId : ''
      const step = callId ? toolIndex.get(callId) : undefined
      if (step) {
        step.status = payload.isError ? 'error' : 'done'
      }
      continue
    }

    if (typ === 'usage_summary' && activeTurn) {
      const credits = extractTurnCredits(payload)
      if (credits !== null) {
        activeTurn.credits = credits
      }
      continue
    }

    if (typ === 'turn_end' && activeTurn) {
      activeTurn.running = false
      activeTurn.endedAt = ts
      activeTurn.endedAtMs = tsMs
      for (const st of activeTurn.steps) {
        if (st.status === 'running') {
          st.status = 'done'
        }
      }
      if (payload.stopReason === 'error' && !activeTurn.assistantReply) {
        activeTurn.steps.push({
          id: `err-${activeTurn.steps.length}`,
          kind: 'error',
          badge: '回合异常',
          title: '本轮执行因模型或终端错误中断，请查看终端详情',
          status: 'error',
          ts
        })
      }
    }
  }

  const nonEmptyTurns = allTurns.filter(
    (t) =>
      t.ownerTaskId === targetTaskId &&
      Boolean(t.userPrompt.trim() || t.assistantReply.trim() || t.steps.length > 0)
  )
  const sliceStart = Math.max(0, nonEmptyTurns.length - 80)
  const matchedTurns: TeamHubKiroTurn[] = nonEmptyTurns
    .slice(sliceStart)
    .map(({ ownerTaskId: _owner, ...rest }, idx) => ({ ...rest, index: sliceStart + idx + 1 }))

  if (matchedTurns.length === 0) {
    return null
  }
  return {
    taskId: targetTaskId,
    sessionId,
    model: fallbackModel ?? null,
    effort: fallbackEffort ?? null,
    turnOpen: Boolean(matchedTurns.at(-1)?.running),
    turns: matchedTurns
  }
}

export async function readKiroSessionForTask(
  taskId: string | null | undefined,
  fallbackModel?: string | null,
  fallbackEffort?: string | null,
  rootDir = KIRO_SESSIONS_ROOT
): Promise<TeamHubKiroSession | null> {
  const cleanTask = taskId?.trim() || ''
  if (!cleanTask) {
    return null
  }
  const found = await resolveSessionFileForTask(cleanTask, rootDir)
  if (!found) {
    return null
  }
  const raw = await readFile(found.filePath, 'utf8').catch(() => '')
  if (!raw) {
    return null
  }
  return parseKiroSessionForTask({
    raw,
    targetTaskId: cleanTask,
    sessionId: found.sessionId,
    fallbackModel,
    fallbackEffort
  })
}
