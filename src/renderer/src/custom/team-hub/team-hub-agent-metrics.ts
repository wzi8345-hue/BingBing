import type {
  TeamHubAgentBudget,
  TeamHubAgentId,
  TeamHubAgentOutputItem,
  TeamHubKiroSession
} from '../../../../shared/custom/team-hub/team-hub-types'
import type { AgentActivityStep, ParsedAgentActivity } from './team-hub-activity-parser'

export type AgentMetaSpec = {
  id: TeamHubAgentId
  shortName: string
  fullName: string
  roleLabel: string
  colorVar: string
  bgVar: string
  pairLabel: string
}

export const STUDIO_AGENTS: Record<TeamHubAgentId, AgentMetaSpec> = {
  kiro: {
    id: 'kiro',
    shortName: '钢铁侠',
    fullName: '钢铁侠 · Kiro',
    roleLabel: '总控调度 · 方案核对',
    colorVar: 'var(--th-kiro)',
    bgVar: 'var(--th-kiro-bg)',
    pairLabel: 'Pair A · 调度 ⇄ 方案'
  },
  antigravity: {
    id: 'antigravity',
    shortName: '美国队长',
    fullName: '美国队长 · Agy',
    roleLabel: '架构方案 · 根因与三块',
    colorVar: 'var(--th-agy)',
    bgVar: 'var(--th-agy-bg)',
    pairLabel: 'Pair A · 可兜底总控'
  },
  codex: {
    id: 'codex',
    shortName: '雷神',
    fullName: '雷神 · Codex',
    roleLabel: '严格执行 · 编码与单测',
    colorVar: 'var(--th-codex)',
    bgVar: 'var(--th-codex-bg)',
    pairLabel: 'Pair B · 执行 ⇄ 审查'
  },
  cursor: {
    id: 'cursor',
    shortName: '浩克',
    fullName: '浩克 · Cursor',
    roleLabel: '审查 · 孤儿扫描 · A/B',
    colorVar: 'var(--th-cursor)',
    bgVar: 'var(--th-cursor-bg)',
    pairLabel: 'Pair B · 孤儿扫描一票否决'
  }
}

export const AGENT_ORDER: TeamHubAgentId[] = ['kiro', 'antigravity', 'codex', 'cursor']

export function computeAgentQuota(
  agent: TeamHubAgentId,
  budget?: TeamHubAgentBudget
): { percent: number; text: string; blocked: boolean } {
  if (!budget) {
    return { percent: 0, text: '待采集', blocked: false }
  }
  const blocked = Boolean(budget.blocked || budget.decision === 'blocked')
  if (agent === 'kiro') {
    const used = budget.usedDay ?? 0
    const limit = budget.limitDay ?? 700
    return {
      percent: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0,
      text: `${used.toFixed(1)} / ${limit} cr`,
      blocked
    }
  }
  if (agent === 'codex') {
    const winPct = Math.round(budget.windowUsedPercent ?? 0)
    const inc = budget.windowIncrement ?? 0
    const limit = budget.workdayPoints ?? 25
    return {
      percent: budget.dailyCapApplies
        ? Math.min(100, Math.round((inc / Math.max(1, limit)) * 100))
        : winPct,
      text: budget.dailyCapApplies ? `+${inc.toFixed(1)} / ${limit} pt` : `7日窗口 ${winPct}%`,
      blocked
    }
  }
  if (agent === 'cursor') {
    const total = budget.totalPercentUsed ?? 0
    const inc = budget.workdayIncrement ?? 0
    const limit = budget.workdayPoints ?? 20
    return {
      percent: budget.dailyCapApplies
        ? Math.min(100, Math.round((inc / Math.max(1, limit)) * 100))
        : Math.min(100, Math.round(total)),
      text: budget.dailyCapApplies
        ? `+${inc.toFixed(1)}% / ${limit}%`
        : `周期 ${total.toFixed(1)}%`,
      blocked
    }
  }
  const gemini =
    budget.groups?.find((g) => g.groupId.toLowerCase().includes('gemini')) ?? budget.groups?.[0]
  const usedPct = gemini ? Math.round(gemini.usedPercent) : 0
  const inc = gemini?.workdayIncrement ?? 0
  const limit = budget.workdayPoints ?? 15
  return {
    percent: budget.dailyCapApplies
      ? Math.min(100, Math.round((inc / Math.max(1, limit)) * 100))
      : usedPct,
    text: budget.dailyCapApplies ? `+${inc.toFixed(1)}% / ${limit}%` : `周窗口 ${usedPct}%`,
    blocked
  }
}

export function buildKiroSessionActivity(
  session: TeamHubKiroSession,
  out: TeamHubAgentOutputItem | undefined,
  quotaText: string,
  coordinatorBranch?: string | null
): ParsedAgentActivity {
  const steps: AgentActivityStep[] = []
  for (const turn of session.turns) {
    for (const st of turn.steps) {
      steps.push({
        id: st.id,
        kind: st.kind === 'reasoning' ? 'thought' : st.kind === 'error' ? 'error' : 'tool',
        badge: st.badge,
        status: st.status,
        title: st.title,
        detail: st.detail,
        duration: st.ts
      })
    }
    if (turn.assistantReply) {
      steps.push({
        id: `${turn.id}-reply`,
        kind: 'finding',
        badge: `第 ${turn.index} 轮回复`,
        status: 'done',
        title: turn.assistantReply.split('\n')[0]?.slice(0, 82) || '本轮回复',
        detail: turn.assistantReply,
        duration: turn.endedAt || undefined
      })
    }
  }
  const lastTurn = session.turns.at(-1)
  const latestAny = steps.at(-1)
  const modelBase = out?.usage?.model || session.model || 'claude-opus-5.5'
  const effort = out?.usage?.effort || session.effort
  const cost =
    typeof out?.usage?.sessionTotal === 'number'
      ? `会话 ${out.usage.sessionTotal.toFixed(1)} cr`
      : quotaText !== '待采集'
        ? quotaText
        : null

  return {
    modelLabel: effort ? `${modelBase} · ${effort}` : modelBase,
    elapsedLabel: session.turnOpen
      ? `第 ${session.turns.length} 轮进行中`
      : lastTurn?.endedAt
        ? `${lastTurn.endedAt} 完成`
        : null,
    contextLabel:
      typeof out?.usage?.contextPercent === 'number'
        ? `上下文 ${Math.round(out.usage.contextPercent)}%`
        : null,
    costLabel: cost,
    branchLabel: coordinatorBranch ? coordinatorBranch.replace(/^refs\/heads\//, '') : null,
    stepCount: steps.length,
    toolCount: steps.filter((s) => s.kind === 'tool').length,
    thoughtCount: steps.filter((s) => s.kind === 'thought').length,
    steps,
    latestConclusion: lastTurn?.assistantReply || latestAny?.detail || latestAny?.title || '',
    latestStepLine: latestAny ? `[${latestAny.badge}] ${latestAny.title}` : ''
  }
}
