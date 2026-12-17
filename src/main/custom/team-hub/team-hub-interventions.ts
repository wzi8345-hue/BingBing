import type {
  TeamHubAgentId,
  TeamHubIntervention
} from '../../../shared/custom/team-hub/team-hub-types'
import { detectWatchdogAlerts } from './team-hub-watchdog'

export function deriveInterventions(raw: Record<string, unknown>): TeamHubIntervention[] {
  const items: TeamHubIntervention[] = []
  const selectedTaskId = typeof raw.selectedTaskId === 'string' ? raw.selectedTaskId : null

  const budget = raw.budget as
    | {
        pairPause?: { plan_coord?: boolean; exec_review?: boolean }
        overallLine?: string
      }
    | undefined

  if (budget?.pairPause?.plan_coord) {
    items.push({
      id: `pair-pause-plan-${selectedTaskId || 'global'}`,
      kind: 'quota_both',
      severity: 'high',
      sourceAgent: 'kiro',
      title: 'Pair A（钢铁侠·Kiro & 美国队长·Agy）双端额度均过线',
      summary:
        budget.overallLine ||
        '调度与方案配对两端工作日额度已满，系统已自动暂停派单（不跨对转给 Codex/Cursor）。',
      taskId: selectedTaskId,
      suggestedActions: [
        {
          id: 'continue',
          label: '授权 /continue 放行一轮',
          cliCommand: '/continue',
          tone: 'danger'
        },
        { id: 'dismiss', label: '保持暂停', tone: 'neutral' }
      ]
    })
  }

  if (budget?.pairPause?.exec_review) {
    items.push({
      id: `pair-pause-exec-${selectedTaskId || 'global'}`,
      kind: 'quota_both',
      severity: 'high',
      sourceAgent: 'codex',
      title: 'Pair B（雷神·Codex & 浩克·Cursor）双端额度均过线',
      summary:
        budget.overallLine ||
        '执行与审查配对两端工作日额度已满，系统已自动暂停派单等待你决定是否例外放行。',
      taskId: selectedTaskId,
      suggestedActions: [
        {
          id: 'continue',
          label: '授权 /continue 放行一轮',
          cliCommand: '/continue',
          tone: 'danger'
        },
        { id: 'dismiss', label: '保持暂停', tone: 'neutral' }
      ]
    })
  }

  const rawGates = Array.isArray(raw.gates) ? (raw.gates as Record<string, unknown>[]) : []
  for (const gate of rawGates) {
    const status = String(gate.status || '').toLowerCase()
    if (status === 'closed' || status === 'resolved' || status === 'passed') {
      continue
    }
    const id = String(gate.id || `gate-${items.length}`)
    items.push({
      id: `gate-${id}`,
      kind: 'plan_gate',
      severity: 'high',
      sourceAgent: 'kiro',
      title: String(gate.title || gate.question || '总控门控等待你确认拍板'),
      summary: String(
        gate.detail ||
          gate.question ||
          gate.summary ||
          '请核对方案完整性或阶段交接状态后决定是否继续派发。'
      ),
      taskId: typeof gate.taskId === 'string' ? gate.taskId : selectedTaskId,
      suggestedActions: [
        {
          id: 'approve-exec',
          label: '批准交雷神执行',
          cliCommand: '--start-stage exec',
          tone: 'primary'
        },
        {
          id: 'return-plan',
          label: '退回美国队长改方案',
          cliCommand: '--start-stage plan',
          tone: 'warn'
        }
      ]
    })
  }

  const strip = Array.isArray(raw.agentStrip) ? (raw.agentStrip as Record<string, unknown>[]) : []
  for (const entry of strip) {
    const waitingOn = typeof entry.waitingOn === 'string' ? entry.waitingOn.toLowerCase() : ''
    const status = String(entry.status || '').toLowerCase()
    const agent = String(entry.agent || 'kiro') as TeamHubAgentId
    if (waitingOn === 'user' || status === 'waiting_user' || status === 'needs_user') {
      items.push({
        id: `wait-${agent}-${String(entry.taskId || 'current')}`,
        kind: agent === 'kiro' ? 'plan_gate' : 'exec_block',
        severity: 'high',
        sourceAgent: agent,
        title: `${agent} 正在等待你介入确认`,
        summary: String(entry.lastAction || entry.label || '当前节点暂停等待你的裁定或补充指示。'),
        taskId: typeof entry.taskId === 'string' ? entry.taskId : selectedTaskId,
        suggestedActions: [
          {
            id: 'approve-exec',
            label: '批准继续执行',
            cliCommand: '--start-stage exec',
            tone: 'primary'
          },
          { id: 'dismiss', label: '稍后处理', tone: 'neutral' }
        ]
      })
    }
  }

  const watchdogAlerts = detectWatchdogAlerts(raw)
  for (const alert of watchdogAlerts) {
    if (!items.some((existing) => existing.id === alert.id)) {
      items.push(alert)
    }
  }

  return items
}
