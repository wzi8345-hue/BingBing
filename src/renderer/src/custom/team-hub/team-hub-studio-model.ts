import type {
  TeamHubAgentId,
  TeamHubAgentOutputItem,
  TeamHubBoardSnapshot,
  TeamHubKiroSession,
  TeamHubWorkerCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import { parseAgentActivity, type ParsedAgentActivity } from './team-hub-activity-parser'
import {
  AGENT_ORDER,
  STUDIO_AGENTS,
  buildKiroSessionActivity,
  computeAgentQuota,
  type AgentMetaSpec
} from './team-hub-agent-metrics'

export { AGENT_ORDER, STUDIO_AGENTS, computeAgentQuota, type AgentMetaSpec }

export function getScopedKiroSession(
  snapshot: TeamHubBoardSnapshot | null
): TeamHubKiroSession | null {
  if (!snapshot?.kiroSession) {
    return null
  }
  const selectedId = snapshot.selectedTaskId || snapshot.stateTaskId || ''
  return !selectedId || snapshot.kiroSession.taskId === selectedId ? snapshot.kiroSession : null
}

/** Single authoritative check: is Kiro actively executing a turn right now? (NEVER uses kiro.live PTY-alive bool!) */
export function isKiroActivelyRunning(snapshot: TeamHubBoardSnapshot | null): boolean {
  if (!snapshot) {
    return false
  }
  const kiroSession = getScopedKiroSession(snapshot)
  if (kiroSession) {
    return kiroSession.turnOpen
  }
  const kiroOut = snapshot.agentOutputs.find((a) => a.id === 'kiro')
  const st = (kiroOut?.status || '').toLowerCase()
  const selectedId = snapshot.selectedTaskId || snapshot.stateTaskId || ''
  const isStateTask = !snapshot.stateTaskId || selectedId === snapshot.stateTaskId
  return Boolean(st === 'active' || st === 'working' || (isStateTask && snapshot.coordinator?.busy))
}

export function isWorkerActivelyRunning(
  entry: { status?: string; live?: boolean } | undefined
): boolean {
  if (!entry) {
    return false
  }
  const st = (entry.status || '').toLowerCase()
  return Boolean(entry.live || st === 'active' || st === 'working')
}

export type KiroTerminalIssue = { title: string; snippet: string }

export function detectKiroTerminalIssue(
  snapshot: TeamHubBoardSnapshot | null
): KiroTerminalIssue | null {
  if (!snapshot) {
    return null
  }
  const kiroOut = snapshot.agentOutputs.find((a) => a.id === 'kiro')
  if (kiroOut?.sessionEnded || snapshot.coordinator?.sessionEnded) {
    return {
      title: 'Kiro 总控会话已断开或退出',
      snippet:
        kiroOut?.endedReason ||
        snapshot.coordinator?.endedReason ||
        '当前总控终端已关闭，可点击下方「一键重绑恢复 (/recover)」重新唤活。'
    }
  }
  const lastTurn = getScopedKiroSession(snapshot)?.turns.at(-1)
  if (lastTurn && (lastTurn.assistantReply || lastTurn.running)) {
    return null
  }
  const rawScreen = kiroOut?.liveScreen || snapshot.coordinator?.liveScreen || ''
  const lines = rawScreen
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const modelErr = /The model ['"][^'"]+['"] is not available[^\n]*/i.exec(
    lines.slice(-16).join('\n')
  )
  return modelErr ? { title: 'Kiro 终端内部返回模型不可用报错', snippet: modelErr[0] } : null
}

export type ResolvedAgentStudioCard = {
  meta: AgentMetaSpec
  statusKey: 'running' | 'done' | 'warn' | 'idle'
  stateBadge: string
  digest: string
  handleLine: string
  transcriptText: string
  output: TeamHubAgentOutputItem | undefined
  worker: TeamHubWorkerCard | undefined
  workers: TeamHubWorkerCard[]
  quota: { percent: number; text: string; blocked: boolean }
  activity: ParsedAgentActivity
}

export function resolveStudioAgents(
  snapshot: TeamHubBoardSnapshot | null,
  fallbackLogs: Partial<Record<TeamHubAgentId, string>>
): Record<TeamHubAgentId, ResolvedAgentStudioCard> {
  const scopedKiroSession = getScopedKiroSession(snapshot)
  const kiroIssue = detectKiroTerminalIssue(snapshot)
  const kiroRunning = isKiroActivelyRunning(snapshot)

  const entries = AGENT_ORDER.map((id): [TeamHubAgentId, ResolvedAgentStudioCard] => {
    const meta = STUDIO_AGENTS[id]
    const out = snapshot?.agentOutputs.find((a) => a.id === id)
    const agentWorkers = (snapshot?.workers ?? []).filter((w) => w.agent.toLowerCase() === id)
    const worker =
      (out?.dispatchId ? agentWorkers.find((w) => w.dispatchId === out.dispatchId) : undefined) ??
      agentWorkers[0]
    const quota = computeAgentQuota(id, snapshot?.budget?.agents?.[id])

    const transcriptText =
      out?.transcript ||
      out?.liveScreen ||
      fallbackLogs[id] ||
      worker?.outputPreview ||
      (worker?.lastMail?.body
        ? `[${worker.lastMail.type || 'mail'}] ${worker.lastMail.subject || ''}\n\n${worker.lastMail.body}`
        : '') ||
      out?.note ||
      '当前任务暂无该 Agent 的输出记录。'

    const activity =
      id === 'kiro' && scopedKiroSession && scopedKiroSession.turns.length > 0
        ? buildKiroSessionActivity(
            scopedKiroSession,
            out,
            quota.text,
            snapshot?.coordinator?.branch
          )
        : parseAgentActivity({
            agentId: id,
            output: out,
            worker,
            rawTranscript: transcriptText,
            quotaText: quota.text,
            coordinatorBranch: snapshot?.coordinator?.branch
          })

    const rawStatus = (
      out?.status && out.status !== 'none'
        ? out.status
        : worker?.dispatchStatus || worker?.workerState || 'none'
    ).toLowerCase()
    const workerRunning =
      isWorkerActivelyRunning(out) ||
      (!out?.status || out.status === 'none'
        ? rawStatus === 'dispatched' || rawStatus === 'working' || rawStatus === 'running'
        : false)
    const isRunning = id === 'kiro' ? kiroRunning : workerRunning
    let statusKey: ResolvedAgentStudioCard['statusKey'] = 'idle'
    let stateBadge = '待命'

    if (id === 'kiro' && kiroIssue) {
      statusKey = 'warn'
      stateBadge = out?.sessionEnded ? '已断开' : '内部异常'
    } else if (isRunning) {
      statusKey = 'running'
      stateBadge = '执行中 ●'
    } else if (
      rawStatus === 'done' ||
      rawStatus === 'succeeded' ||
      rawStatus === 'completed' ||
      (id === 'kiro' && (scopedKiroSession?.turns.length ?? 0) > 0) ||
      (id !== 'kiro' && Boolean(worker?.lastMail?.body))
    ) {
      statusKey = 'done'
      stateBadge =
        id === 'kiro' && scopedKiroSession
          ? `已完成 · ${scopedKiroSession.turns.length} 轮`
          : agentWorkers.length > 1
            ? `已完成 · ${agentWorkers.length} 轮`
            : '已完成 ✓'
    } else if (rawStatus === 'failed' || rawStatus === 'dead' || rawStatus === 'blocked') {
      statusKey = 'warn'
      stateBadge = rawStatus === 'dead' ? '已断开' : '阻塞/失败'
    } else if (id === 'kiro' && snapshot?.coordinator?.connected) {
      statusKey = 'idle'
      stateBadge = '在线待命'
    } else {
      statusKey = 'idle'
      stateBadge = '待派发'
    }

    const mailSubject = worker?.lastMail?.subject?.trim() || ''
    const firstReplyLine = activity.latestConclusion.split('\n')[0]?.trim() || ''
    const digest =
      (id === 'kiro' && kiroIssue ? kiroIssue.snippet : '') ||
      (isRunning ? activity.latestStepLine || firstReplyLine : '') ||
      (id !== 'kiro' && mailSubject ? mailSubject : '') ||
      firstReplyLine ||
      activity.latestStepLine ||
      (id === 'kiro' ? '直连就绪，可直接输入自然语言派发任务' : '当前任务尚未派发此阶段')

    const handleParts = [
      out?.dispatchId || worker?.dispatchIdShort || out?.handle || snapshot?.coordinator?.handle,
      activity.branchLabel
    ].filter(Boolean)

    return [
      id,
      {
        meta,
        statusKey,
        stateBadge,
        digest,
        handleLine: handleParts.join(' · ') || meta.pairLabel,
        transcriptText,
        output: out,
        worker,
        workers: agentWorkers,
        quota,
        activity
      }
    ]
  })

  return Object.fromEntries(entries) as Record<TeamHubAgentId, ResolvedAgentStudioCard>
}

export function countCrossTaskOrphans(snapshot: TeamHubBoardSnapshot | null): number {
  if (!snapshot) {
    return 0
  }
  const currentId = snapshot.selectedTaskId || snapshot.stateTaskId || ''
  const familyIds = new Set<string>(currentId ? [currentId] : [])
  const currentTask = snapshot.tasks.find((t) => t.id === currentId)
  for (const child of currentTask?.children ?? []) {
    if (child.id) {
      familyIds.add(child.id)
    }
  }
  for (const w of snapshot.workers) {
    if (w.taskId && (!currentId || w.parentTaskId === currentId)) {
      familyIds.add(w.taskId)
    }
  }
  return snapshot.agentStrip.filter(
    (row) =>
      row.agent !== 'kiro' &&
      row.status === 'working' &&
      Boolean(row.taskId && currentId && !familyIds.has(row.taskId))
  ).length
}
