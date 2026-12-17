import React from 'react'
import { ArrowRight, CheckCircle2, CircleDashed, Loader2, AlertTriangle } from 'lucide-react'
import type { TeamHubAgentId } from '../../../../shared/custom/team-hub/team-hub-types'
import { AGENT_ORDER, type ResolvedAgentStudioCard } from './team-hub-studio-model'

type TeamHubRelayTimelineProps = {
  cards: Record<TeamHubAgentId, ResolvedAgentStudioCard>
  onInspectAgent: (agent: TeamHubAgentId) => void
}

const STAGE_LABELS: Record<TeamHubAgentId, string> = {
  kiro: '阶段 1 · 总控拆解与统筹',
  antigravity: '阶段 2 · 方案设计与评审',
  codex: '阶段 3 · 代码实现与自测',
  cursor: '阶段 4 · 审查验收与合入'
}

export function TeamHubRelayTimeline({
  cards,
  onInspectAgent
}: TeamHubRelayTimelineProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="text-[11.5px] leading-relaxed" style={{ color: 'var(--th-text-muted)' }}>
        一屏串联 4 位队友的交接接力进度与关键结论，点击任意阶段可下钻查看详细步骤。
      </div>

      {AGENT_ORDER.map((id, idx) => {
        const card = cards[id]
        const isRunning = card.statusKey === 'running'
        const isDone = card.statusKey === 'done'
        const isWarn = card.statusKey === 'warn'
        const accent = isWarn ? 'var(--th-alert)' : card.meta.colorVar

        return (
          <button
            key={id}
            type="button"
            onClick={() => onInspectAgent(id)}
            className="th-surface-card relative flex w-full flex-col gap-2 text-left transition-all hover:brightness-105"
            style={{
              borderLeft: `3px solid ${isRunning || isDone || isWarn ? accent : 'var(--th-border-default)'}`
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {isRunning ? (
                  <Loader2 className="size-4 shrink-0 animate-spin" style={{ color: accent }} />
                ) : isWarn ? (
                  <AlertTriangle className="size-4 shrink-0" style={{ color: accent }} />
                ) : isDone ? (
                  <CheckCircle2 className="size-4 shrink-0" style={{ color: accent }} />
                ) : (
                  <CircleDashed
                    className="size-4 shrink-0"
                    style={{ color: 'var(--th-text-muted)' }}
                  />
                )}
                <div className="min-w-0">
                  <div className="truncate text-[12.8px] font-semibold">{card.meta.fullName}</div>
                  <div className="text-[10.8px]" style={{ color: 'var(--th-text-muted)' }}>
                    {STAGE_LABELS[id]}
                  </div>
                </div>
              </div>

              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                style={{
                  background: isWarn
                    ? 'var(--th-alert-bg)'
                    : isRunning || isDone
                      ? card.meta.bgVar
                      : 'var(--th-bg-subtle)',
                  color: isWarn
                    ? 'var(--th-alert)'
                    : isRunning || isDone
                      ? card.meta.colorVar
                      : 'var(--th-text-muted)'
                }}
              >
                {card.stateBadge}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.8px]">
              <span
                className="th-mono rounded px-1.5 py-0.5"
                style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-secondary)' }}
              >
                {card.activity.modelLabel}
              </span>
              {card.activity.stepCount > 0 ? (
                <span
                  className="th-mono rounded px-1.5 py-0.5"
                  style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-primary)' }}
                >
                  {card.activity.thoughtCount} 思考 · {card.activity.toolCount} 工具
                </span>
              ) : null}
              {card.activity.elapsedLabel ? (
                <span className="th-mono" style={{ color: 'var(--th-text-muted)' }}>
                  {card.activity.elapsedLabel}
                </span>
              ) : null}
            </div>

            <div
              className="line-clamp-2 text-[12px] leading-relaxed"
              style={{ color: 'var(--th-text-secondary)' }}
            >
              {card.activity.latestConclusion || card.digest}
            </div>

            <div
              className="flex items-center justify-between pt-0.5 text-[10.8px]"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <span>
                {idx < AGENT_ORDER.length - 1
                  ? `下一步交接 → ${cards[AGENT_ORDER[idx + 1]].meta.shortName}`
                  : '最终收口 → 合入本地 main'}
              </span>
              <span
                className="inline-flex items-center gap-0.5 font-medium"
                style={{ color: accent }}
              >
                <span>查看过程</span>
                <ArrowRight className="size-3" />
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
