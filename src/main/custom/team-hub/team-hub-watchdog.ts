import type {
  TeamHubAgentId,
  TeamHubIntervention
} from '../../../shared/custom/team-hub/team-hub-types'

const STALL_THRESHOLD_MS = 10 * 60 * 1000

const AGENT_NAMES: Record<TeamHubAgentId, string> = {
  kiro: '钢铁侠·Kiro',
  antigravity: '美国队长·Agy',
  codex: '雷神·Codex',
  cursor: '浩克·Cursor'
}

const PAIR_FALLBACK: Record<TeamHubAgentId, TeamHubAgentId> = {
  kiro: 'antigravity',
  antigravity: 'kiro',
  codex: 'cursor',
  cursor: 'codex'
}

const ERROR_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /does not support effort/i, label: '模型与推理强度不兼容（请降低或切换强度）' },
  { re: /rate limit|too many requests|\b429\b/i, label: '触发上游接口限流（429 / Rate Limit）' },
  { re: /quota exceeded|insufficient quota|out of credits/i, label: '上游账号额度不足' },
  { re: /authentication failed|unauthorized|\b401\b/i, label: '认证凭证失效，需重新登录' }
]

export function parseBoardTimestampMs(raw: unknown, nowMs = Date.now()): number | null {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) {
    return null
  }
  const mdhm = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text)
  if (mdhm) {
    const now = new Date(nowMs)
    let yr = now.getFullYear()
    const cand = new Date(
      yr,
      Number(mdhm[1]) - 1,
      Number(mdhm[2]),
      Number(mdhm[3]),
      Number(mdhm[4]),
      Number(mdhm[5] || 0)
    )
    if (cand.getTime() - nowMs > 14 * 86400_000) {
      yr -= 1
    }
    return new Date(
      yr,
      Number(mdhm[1]) - 1,
      Number(mdhm[2]),
      Number(mdhm[3]),
      Number(mdhm[4]),
      Number(mdhm[5] || 0)
    ).getTime()
  }
  const hms = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text)
  if (hms) {
    const d = new Date(nowMs)
    d.setHours(Number(hms[1]), Number(hms[2]), Number(hms[3] || 0), 0)
    return d.getTime() > nowMs + 60_000 ? d.getTime() - 86400_000 : d.getTime()
  }
  const parsed = Date.parse(text)
  return Number.isNaN(parsed) ? null : parsed
}

function asAgentId(raw: unknown): TeamHubAgentId | null {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (s === 'kiro' || s === 'antigravity' || s === 'codex' || s === 'cursor') {
    return s
  }
  return null
}

function rescueStageCommand(agent: TeamHubAgentId): string {
  if (agent === 'antigravity') {
    return '--start-stage plan'
  }
  if (agent === 'codex') {
    return '--start-stage exec'
  }
  if (agent === 'cursor') {
    return '--start-stage review'
  }
  return '/recover'
}

export function detectWatchdogAlerts(
  raw: Record<string, unknown>,
  nowMs = Date.now(),
  stallThresholdMs = STALL_THRESHOLD_MS
): TeamHubIntervention[] {
  const alerts: TeamHubIntervention[] = []
  const seen = new Set<string>()
  const outputs = Array.isArray(raw.agentOutputs)
    ? (raw.agentOutputs as Record<string, unknown>[])
    : []
  const selectedTaskId = typeof raw.selectedTaskId === 'string' ? raw.selectedTaskId : null

  for (const out of outputs) {
    const agent = asAgentId(out.agent ?? out.id)
    if (!agent) {
      continue
    }
    const status = String(out.status || '').toLowerCase()
    const isActive =
      Boolean(out.live) || status === 'active' || status === 'working' || status === 'dispatched'
    const taskId = typeof out.taskId === 'string' ? out.taskId : selectedTaskId
    const fallback = PAIR_FALLBACK[agent]
    const screenTail = `${String(out.liveScreen || '')}\n${String(out.lastAction || '')}`.slice(
      -1500
    )

    if (out.trustPrompt === true) {
      const id = `watchdog-trust-${agent}-${taskId || 'global'}`
      if (!seen.has(id)) {
        seen.add(id)
        alerts.push({
          id,
          kind: 'watchdog_stall',
          severity: 'high',
          sourceAgent: agent,
          title: `${AGENT_NAMES[agent]} 卡在目录信任确认弹窗`,
          summary: '终端正在等待人工确认信任工作区，请执行重连或在右侧终端面板确认。',
          taskId,
          suggestedActions: [
            { id: 'recover', label: '尝试 /recover 重连', cliCommand: '/recover', tone: 'primary' },
            { id: 'dismiss', label: '已知晓', tone: 'neutral' }
          ]
        })
      }
      continue
    }

    const matchedErr = isActive ? ERROR_PATTERNS.find((p) => p.re.test(screenTail)) : undefined
    if (matchedErr) {
      const id = `watchdog-err-${agent}-${taskId || 'global'}`
      if (!seen.has(id)) {
        seen.add(id)
        alerts.push({
          id,
          kind: 'watchdog_stall',
          severity: 'high',
          sourceAgent: agent,
          title: `${AGENT_NAMES[agent]} 疑似异常中断`,
          summary: `${matchedErr.label}。可先切换模型/强度或交由配对队友 ${AGENT_NAMES[fallback]} 接手。`,
          taskId,
          suggestedActions: [
            {
              id: 'retry-stage',
              label: `重试 / 换 ${AGENT_NAMES[fallback]}`,
              cliCommand: rescueStageCommand(agent),
              tone: 'warn'
            },
            { id: 'recover', label: '重连主控', cliCommand: '/recover', tone: 'neutral' }
          ]
        })
      }
      continue
    }

    if (out.sessionEnded === true && isActive) {
      const id = `watchdog-ended-${agent}-${taskId || 'global'}`
      if (!seen.has(id)) {
        seen.add(id)
        const reason =
          typeof out.endedReason === 'string' && out.endedReason ? out.endedReason : '会话意外退出'
        alerts.push({
          id,
          kind: 'watchdog_stall',
          severity: 'high',
          sourceAgent: agent,
          title: `${AGENT_NAMES[agent]} 终端会话已结束但任务未收口`,
          summary: `原因：${reason}。建议一键重连或重新派发当前阶段。`,
          taskId,
          suggestedActions: [
            {
              id: 'retry-stage',
              label: '重新派发当前阶段',
              cliCommand: rescueStageCommand(agent),
              tone: 'primary'
            },
            { id: 'recover', label: '执行 /recover', cliCommand: '/recover', tone: 'warn' }
          ]
        })
      }
      continue
    }

    if (isActive && agent !== 'kiro') {
      const lastMs = parseBoardTimestampMs(out.lastOutputAt, nowMs)
      if (lastMs !== null && nowMs - lastMs >= stallThresholdMs) {
        const mins = Math.max(1, Math.round((nowMs - lastMs) / 60_000))
        const id = `watchdog-stall-${agent}-${taskId || 'global'}`
        if (!seen.has(id)) {
          seen.add(id)
          alerts.push({
            id,
            kind: 'watchdog_stall',
            severity: 'medium',
            sourceAgent: agent,
            title: `${AGENT_NAMES[agent]} 已 ${mins} 分钟无新输出`,
            summary: `该 Agent 仍标记为运行中，但超过 ${Math.round(stallThresholdMs / 60_000)} 分钟无终端增量。可检查终端日志或由 ${AGENT_NAMES[fallback]} 接手。`,
            taskId,
            suggestedActions: [
              { id: 'recover', label: '唤醒 /recover', cliCommand: '/recover', tone: 'primary' },
              {
                id: 'fallback',
                label: `改派 ${AGENT_NAMES[fallback]}`,
                cliCommand: rescueStageCommand(agent),
                tone: 'warn'
              },
              { id: 'dismiss', label: '继续等待', tone: 'neutral' }
            ]
          })
        }
      }
    }
  }

  return alerts
}
