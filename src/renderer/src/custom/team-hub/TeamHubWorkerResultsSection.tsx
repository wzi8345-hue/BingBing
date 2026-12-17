import React, { useState } from 'react'
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Loader2,
  Terminal
} from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubWorkerCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubMarkdownView } from './TeamHubMarkdownView'
import { TeamHubWorkerDiffPanel } from './TeamHubWorkerDiffPanel'
import type { ResolvedAgentStudioCard } from './team-hub-studio-model'
import type { TeamHubInspectorTab } from './use-team-hub-store'

type TeamHubWorkerResultsSectionProps = {
  workerCards: ResolvedAgentStudioCard[]
  onInspectAgent: (agent: TeamHubAgentId, tab?: TeamHubInspectorTab) => void
}

function cleanLivePreview(raw: string): string {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length > 0 &&
        !/^[─━═\-_]{4,}$/.test(l) &&
        !l.startsWith('…(前面已截断)') &&
        !l.startsWith('Tip:') &&
        !l.startsWith('└ Tip:') &&
        !l.startsWith('→ Add a follow-up') &&
        l !== '+ Show details' &&
        l !== '>'
    )
  return lines.slice(-6).join('\n')
}

export function WorkerDispatchResultCard({
  card,
  dispatch,
  isPrimary,
  isRunningOverride,
  timeLabel,
  onInspectAgent
}: {
  card: ResolvedAgentStudioCard
  dispatch: TeamHubWorkerCard | undefined
  isPrimary: boolean
  isRunningOverride?: boolean
  timeLabel?: string | null
  onInspectAgent: (agent: TeamHubAgentId, tab?: TeamHubInspectorTab) => void
}): React.JSX.Element {
  const isRunning = isRunningOverride ?? (isPrimary && card.statusKey === 'running')
  const [collapsed, setCollapsed] = useState(!isPrimary && !isRunning)
  const isWarn = isPrimary && !isRunning && card.statusKey === 'warn'
  const accent = isWarn ? 'var(--th-alert)' : card.meta.colorVar
  const mail = dispatch?.lastMail
  const shownTime = timeLabel || mail?.at || dispatch?.lastOutputAt || null
  const branch = (dispatch?.branch || card.activity.branchLabel || '').replace(/^refs\/heads\//, '')
  const recentSteps = card.activity.steps.slice(-4)
  const liveSnippet = isRunning
    ? cleanLivePreview(card.output?.liveScreen || dispatch?.outputPreview || '')
    : ''
  const finalBody =
    mail?.body?.trim() ||
    (isPrimary ? card.activity.latestConclusion.trim() : dispatch?.outputPreview?.trim() || '')
  const headline =
    mail?.subject?.trim() ||
    (isRunning ? `${card.meta.shortName} 正在执行当前阶段...` : card.digest)

  return (
    <div
      className="overflow-hidden rounded-xl border"
      style={{
        background: 'var(--th-bg-elevated)',
        borderColor: isRunning ? accent : 'var(--th-border-hairline)',
        borderLeft: `3px solid ${accent}`,
        boxShadow: isRunning ? `0 0 0 1px ${accent}` : 'var(--th-shadow-sm)'
      }}
    >
      {/* Header Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-xs"
        style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold"
            style={{ color: accent }}
          >
            {collapsed ? (
              <ChevronRight className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
            <span>{card.meta.fullName}</span>
          </button>

          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
            style={{
              background: isWarn ? 'var(--th-alert-bg)' : card.meta.bgVar,
              color: accent
            }}
          >
            {isRunning ? (
              <Loader2 className="size-3 animate-spin" />
            ) : isWarn ? (
              <AlertTriangle className="size-3" />
            ) : (
              <CheckCircle2 className="size-3" />
            )}
            <span>
              {isRunning
                ? '正在执行中'
                : isWarn
                  ? '执行异常'
                  : mail
                    ? '已交付最终结果'
                    : '阶段已完成'}
            </span>
          </span>

          <span
            className="th-mono rounded px-1.5 py-0.5 text-[10.5px]"
            style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-secondary)' }}
          >
            {card.activity.modelLabel}
          </span>

          {branch ? (
            <span
              className="th-mono inline-flex items-center gap-1 text-[10.5px]"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <GitBranch className="size-3" />
              <span>{branch}</span>
            </span>
          ) : null}

          {shownTime ? (
            <span className="th-mono text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              {shownTime}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onInspectAgent(card.meta.id, 'transcript')}
          className="th-btn-tool !h-6 !px-2 !text-[11px]"
        >
          <span>工作过程 ({card.activity.stepCount} 步) →</span>
        </button>
      </div>

      {/* Compact Headline Preview when Collapsed */}
      {collapsed && headline ? (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[12px] transition-colors hover:brightness-110"
          style={{ color: 'var(--th-text-secondary)' }}
        >
          <span className="truncate font-medium">{headline}</span>
          <span className="th-mono shrink-0 text-[10.5px]" style={{ color: accent }}>
            展开结果 ↓
          </span>
        </button>
      ) : null}

      {/* Expanded Body: Live Progress OR Full Final Result */}
      {!collapsed ? (
        <div className="flex flex-col gap-2.5 px-3.5 py-3">
          {headline ? (
            <div
              className="text-[13px] font-semibold leading-snug"
              style={{ color: 'var(--th-text-primary)' }}
            >
              {headline}
            </div>
          ) : null}

          {isRunning ? (
            <div className="flex flex-col gap-2">
              {recentSteps.length > 0 ? (
                <div
                  className="flex flex-col gap-1 rounded-lg border px-3 py-2"
                  style={{
                    background: 'var(--th-bg-panel)',
                    borderColor: 'var(--th-border-hairline)'
                  }}
                >
                  {recentSteps.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        {st.kind === 'thought' ? (
                          <Brain className="size-3 shrink-0" style={{ color: accent }} />
                        ) : (
                          <Terminal className="size-3 shrink-0" style={{ color: accent }} />
                        )}
                        <span
                          className="shrink-0 text-[10.5px] font-semibold"
                          style={{ color: 'var(--th-text-muted)' }}
                        >
                          [{st.badge}]
                        </span>
                        <span
                          className="truncate"
                          style={{ color: 'var(--th-text-secondary)' }}
                          title={st.detail || st.title}
                        >
                          {st.title}
                        </span>
                      </div>
                      {st.duration ? (
                        <span
                          className="th-mono shrink-0 text-[10.5px]"
                          style={{ color: 'var(--th-text-muted)' }}
                        >
                          {st.duration}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {liveSnippet ? (
                <pre
                  className="th-mono whitespace-pre-wrap break-words rounded-lg border px-3 py-2 text-[11.5px] leading-relaxed"
                  style={{
                    background: 'var(--th-bg-terminal)',
                    borderColor: 'var(--th-border-hairline)',
                    color: '#cbd5e1'
                  }}
                >
                  {liveSnippet}
                </pre>
              ) : (
                <div className="text-xs" style={{ color: 'var(--th-text-muted)' }}>
                  正在执行任务，完成后会立即在此处呈现最终结果报告...
                </div>
              )}
            </div>
          ) : finalBody ? (
            <TeamHubMarkdownView content={finalBody} compact />
          ) : (
            <div className="text-xs" style={{ color: 'var(--th-text-muted)' }}>
              该阶段已完成，可点击右上角「工作过程」查看详细执行日志。
            </div>
          )}

          {dispatch?.worktreePath ? (
            <TeamHubWorkerDiffPanel worktreePath={dispatch.worktreePath} />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function TeamHubWorkerResultsSection({
  workerCards,
  onInspectAgent
}: TeamHubWorkerResultsSectionProps): React.JSX.Element | null {
  if (workerCards.length === 0) {
    return null
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12px] font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
          各 Agent 实时状态与最终执行结果（共 {workerCards.length} 位队友参与本任务）
        </div>
      </div>

      {workerCards.map((card) => {
        const dispatches = card.workers.length > 0 ? card.workers : [card.worker]
        return (
          <div key={card.meta.id} className="flex flex-col gap-2">
            {dispatches.map((disp, idx) => (
              <WorkerDispatchResultCard
                key={disp?.dispatchId || disp?.taskId || `${card.meta.id}-${idx}`}
                card={card}
                dispatch={disp}
                isPrimary={idx === 0}
                onInspectAgent={onInspectAgent}
              />
            ))}
          </div>
        )
      })}
    </section>
  )
}
