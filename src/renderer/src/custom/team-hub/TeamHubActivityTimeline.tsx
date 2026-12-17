import React, { useState } from 'react'
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  FileCode2,
  FlaskConical,
  Loader2,
  Sparkles,
  Terminal
} from 'lucide-react'
import type { TeamHubKiroSession } from '../../../../shared/custom/team-hub/team-hub-types'
import type { AgentActivityStep } from './team-hub-activity-parser'
import type { ResolvedAgentStudioCard } from './team-hub-studio-model'

type TeamHubActivityTimelineProps = {
  card: ResolvedAgentStudioCard
  kiroSession: TeamHubKiroSession | null
  liveScreen: string
}

function renderStepIcon(step: { kind: string; badge: string; status: string }): React.JSX.Element {
  if (step.status === 'running') {
    return (
      <Loader2 className="size-3.5 shrink-0 animate-spin" style={{ color: 'var(--th-codex)' }} />
    )
  }
  if (step.kind === 'error' || step.status === 'error') {
    return <AlertCircle className="size-3.5 shrink-0" style={{ color: 'var(--th-alert)' }} />
  }
  if (step.kind === 'thought' || step.kind === 'reasoning') {
    return <Brain className="size-3.5 shrink-0" style={{ color: 'var(--th-codex)' }} />
  }
  if (step.kind === 'finding' || step.kind === 'report') {
    return <Sparkles className="size-3.5 shrink-0" style={{ color: 'var(--th-kiro)' }} />
  }
  if (step.badge === '运行测试') {
    return <FlaskConical className="size-3.5 shrink-0" style={{ color: 'var(--th-cursor)' }} />
  }
  if (
    step.badge === '读取探索' ||
    step.badge === '探索代码' ||
    step.badge === '写入文档' ||
    step.badge === '写入更新'
  ) {
    return <FileCode2 className="size-3.5 shrink-0" style={{ color: 'var(--th-agy)' }} />
  }
  return <CheckCircle2 className="size-3.5 shrink-0" style={{ color: 'var(--th-cursor)' }} />
}

function renderStepCard(step: AgentActivityStep, accentColor: string): React.JSX.Element {
  if (step.kind === 'tool') {
    return (
      <div
        key={step.id}
        className="flex flex-col gap-1 rounded-lg border px-3 py-2 text-xs"
        style={{ background: 'var(--th-bg-elevated)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {renderStepIcon(step)}
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-secondary)' }}
            >
              {step.badge}
            </span>
            <span className="truncate font-medium" title={step.title}>
              {step.title}
            </span>
          </div>
          {step.duration ? (
            <span
              className="th-mono shrink-0 text-[10.5px]"
              style={{ color: 'var(--th-text-muted)' }}
            >
              {step.duration}
            </span>
          ) : null}
        </div>
        {step.detail && step.detail !== step.title ? (
          <div
            className="th-mono line-clamp-2 pl-5 text-[11px]"
            style={{ color: 'var(--th-text-muted)' }}
            title={step.detail}
          >
            {step.detail}
          </div>
        ) : null}
      </div>
    )
  }

  if (step.kind === 'thought') {
    return (
      <div
        key={step.id}
        className="rounded-lg border px-3 py-2 text-xs"
        style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 font-semibold"
            style={{ color: 'var(--th-codex)' }}
          >
            {renderStepIcon(step)}
            <span>{step.badge}</span>
          </span>
          {step.duration ? (
            <span className="th-mono text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              {step.duration}
            </span>
          ) : null}
        </div>
        <div
          className="whitespace-pre-wrap text-[12px] leading-relaxed"
          style={{ color: 'var(--th-text-secondary)' }}
        >
          {step.detail || step.title}
        </div>
      </div>
    )
  }

  if (step.kind === 'error') {
    return (
      <div
        key={step.id}
        className="rounded-lg border px-3 py-2 text-xs"
        style={{
          background: 'var(--th-alert-bg)',
          borderColor: 'rgba(225, 29, 72, 0.32)',
          color: 'var(--th-alert)'
        }}
      >
        <div className="flex items-center gap-1.5 font-semibold">
          {renderStepIcon(step)}
          <span>{step.badge}</span>
        </div>
        <div className="th-mono mt-1 whitespace-pre-wrap text-[11.5px]">{step.title}</div>
      </div>
    )
  }

  return (
    <div
      key={step.id}
      className="th-surface-card flex flex-col gap-1.5"
      style={{ borderLeft: `3px solid ${accentColor}` }}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5 font-semibold"
          style={{ color: accentColor }}
        >
          {renderStepIcon(step)}
          <span>{step.badge}</span>
        </span>
        {step.duration ? (
          <span className="th-mono text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            {step.duration}
          </span>
        ) : null}
      </div>
      <div
        className="whitespace-pre-wrap text-[12.5px] leading-relaxed"
        style={{ color: 'var(--th-text-primary)' }}
      >
        {step.detail || step.title}
      </div>
    </div>
  )
}

export function TeamHubActivityTimeline({
  card,
  kiroSession,
  liveScreen
}: TeamHubActivityTimelineProps): React.JSX.Element {
  const [viewMode, setViewMode] = useState<'structured' | 'pty'>('structured')
  const { activity } = card
  const hasKiroTurns =
    card.meta.id === 'kiro' && Boolean(kiroSession && kiroSession.turns.length > 0)

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5" style={{ color: 'var(--th-text-muted)' }}>
          <span>共 {activity.stepCount} 项过程</span>
          {activity.thoughtCount > 0 ? <span>· {activity.thoughtCount} 思考</span> : null}
          {activity.toolCount > 0 ? <span>· {activity.toolCount} 工具</span> : null}
        </div>

        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMode('structured')}
            className="th-btn-tool !h-6 !px-2 !text-[11px]"
            style={{
              borderColor: viewMode === 'structured' ? card.meta.colorVar : undefined,
              fontWeight: viewMode === 'structured' ? 600 : 500
            }}
          >
            结构化工作流
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pty')}
            className="th-btn-tool !h-6 !px-2 !text-[11px]"
            style={{
              borderColor: viewMode === 'pty' ? card.meta.colorVar : undefined,
              fontWeight: viewMode === 'pty' ? 600 : 500
            }}
          >
            <Terminal className="size-3" />
            <span>原始终端</span>
          </button>
        </div>
      </div>

      {viewMode === 'pty' ? (
        <div className="th-terminal-viewer th-mono">{liveScreen || card.transcriptText}</div>
      ) : hasKiroTurns && kiroSession ? (
        <div className="flex flex-col gap-4">
          {kiroSession.turns.toReversed().map((turn) => (
            <div key={turn.id} className="flex flex-col gap-2">
              <div
                className="flex items-center justify-between rounded-md px-2.5 py-1 text-[11.5px] font-semibold"
                style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-primary)' }}
              >
                <span className="truncate">
                  第 {turn.index} 轮 · {turn.userPrompt.slice(0, 36) || '任务回合'}
                </span>
                <span
                  className="th-mono shrink-0 text-[10.5px]"
                  style={{ color: turn.running ? 'var(--th-codex)' : 'var(--th-cursor)' }}
                >
                  {turn.running ? '执行中 ●' : `${turn.startedAt} → ${turn.endedAt || '完成'}`}
                </span>
              </div>

              {turn.steps.map((st) =>
                renderStepCard(
                  {
                    id: st.id,
                    kind:
                      st.kind === 'reasoning' ? 'thought' : st.kind === 'error' ? 'error' : 'tool',
                    badge: st.badge,
                    status: st.status,
                    title: st.title,
                    detail: st.detail,
                    duration: st.ts
                  },
                  card.meta.colorVar
                )
              )}

              {turn.assistantReply
                ? renderStepCard(
                    {
                      id: `${turn.id}-final`,
                      kind: 'finding',
                      badge: `第 ${turn.index} 轮最终回复`,
                      status: 'done',
                      title: '本轮回复',
                      detail: turn.assistantReply,
                      duration: turn.endedAt || undefined
                    },
                    card.meta.colorVar
                  )
                : null}
            </div>
          ))}
        </div>
      ) : activity.steps.length > 0 ? (
        <div className="flex flex-col gap-2">
          {activity.steps.map((step) => renderStepCard(step, card.meta.colorVar))}
        </div>
      ) : (
        <div
          className="th-surface-card text-xs leading-relaxed"
          style={{ color: 'var(--th-text-muted)' }}
        >
          当前任务下 {card.meta.shortName} 尚未产生执行步骤。当该 Agent
          开始推理、读写文件或运行测试时，这里会实时列出全部步骤与中间结论。
        </div>
      )}
    </div>
  )
}
