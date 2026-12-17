import React, { useState } from 'react'
import { Brain, CheckCircle2, ChevronDown, ChevronRight, Loader2 } from 'lucide-react'
import type { TeamHubKiroTurn } from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubMarkdownView } from './TeamHubMarkdownView'
import { isAutoWakeupPrompt } from './team-hub-timeline'

type TeamHubKiroTurnBlockProps = {
  turn: TeamHubKiroTurn
  isLatest: boolean
  onOpenDetail: () => void
}

export function TeamHubKiroTurnBlock({
  turn,
  isLatest,
  onOpenDetail
}: TeamHubKiroTurnBlockProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(turn.running)
  const toolCount = turn.steps.filter((s) => s.kind === 'tool').length
  const thoughtCount = turn.steps.filter((s) => s.kind === 'reasoning').length
  const showSteps = turn.running || expanded
  const visibleSteps = turn.running ? turn.steps.slice(-6) : turn.steps

  const autoWakeup = isAutoWakeupPrompt(turn.userPrompt)

  return (
    <div className="flex flex-col gap-3">
      {/* User Prompt Bubble OR Auto-Wakeup System Relay Divider */}
      {turn.userPrompt ? (
        autoWakeup ? (
          <div
            className="flex items-center gap-2 py-0.5 text-[11px]"
            style={{ color: 'var(--th-text-muted)' }}
          >
            <span className="h-px flex-1" style={{ background: 'var(--th-border-hairline)' }} />
            <span
              className="th-mono rounded-full border px-2.5 py-0.5"
              style={{
                background: 'var(--th-bg-panel)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              {turn.startedAt} · 自动唤醒钢铁侠总控复核队友汇报
            </span>
            <span className="h-px flex-1" style={{ background: 'var(--th-border-hairline)' }} />
          </div>
        ) : (
          <div className="flex flex-col items-end gap-1">
            <span className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
              {turn.startedAt} · 第 {turn.index} 轮提问
            </span>
            <div
              className="max-w-[88%] whitespace-pre-wrap rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              {turn.userPrompt}
            </div>
          </div>
        )
      ) : null}

      {/* Kiro Response Block (Chronologically Paired Directly Below the User Prompt!) */}
      <div className="grid grid-cols-[26px_minmax(0,1fr)] gap-2.5">
        <div
          className="grid size-6 place-items-center rounded-md border text-[11px] font-bold"
          style={{
            background: 'var(--th-kiro-bg)',
            color: 'var(--th-kiro)',
            borderColor: 'rgba(217, 119, 6, 0.28)'
          }}
        >
          K
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <strong>钢铁侠 · Kiro</strong>
              {turn.running ? (
                <span
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold"
                  style={{ background: 'var(--th-codex-bg)', color: 'var(--th-codex)' }}
                >
                  <Loader2 className="size-3 animate-spin" />
                  <span>执行中</span>
                </span>
              ) : (
                <span
                  className="th-mono rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                  style={{ background: 'var(--th-cursor-bg)', color: 'var(--th-cursor)' }}
                >
                  {turn.endedAt ? `${turn.endedAt} 已完成` : '已完成'}
                </span>
              )}
              {typeof turn.credits === 'number' ? (
                <span className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                  {turn.credits.toFixed(2)} cr
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onOpenDetail}
              className="th-mono text-[11px] hover:underline"
              style={{ color: 'var(--th-text-muted)' }}
            >
              右侧看全部步骤 →
            </button>
          </div>

          {/* Collapsible Process Strip */}
          {turn.steps.length > 0 || turn.running ? (
            <div
              className="overflow-hidden rounded-lg border"
              style={{
                background: 'var(--th-bg-panel)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[11.5px]"
                style={{ color: 'var(--th-text-secondary)' }}
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {showSteps ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                  <span>
                    {turn.running
                      ? `正在思考与调用工具（已进行 ${turn.steps.length} 步）`
                      : `已执行 ${toolCount} 次工具调用 · ${thoughtCount} 次推理分析`}
                  </span>
                </span>
                <span className="th-mono text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
                  {showSteps ? '收起过程' : '展开过程'}
                </span>
              </button>

              {showSteps ? (
                <div
                  className="flex flex-col gap-1 border-t px-3 py-2"
                  style={{ borderColor: 'var(--th-border-hairline)' }}
                >
                  {visibleSteps.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        {st.status === 'running' ? (
                          <Loader2
                            className="size-3 shrink-0 animate-spin"
                            style={{ color: 'var(--th-codex)' }}
                          />
                        ) : st.kind === 'reasoning' ? (
                          <Brain className="size-3 shrink-0" style={{ color: 'var(--th-codex)' }} />
                        ) : (
                          <CheckCircle2
                            className="size-3 shrink-0"
                            style={{ color: 'var(--th-cursor)' }}
                          />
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
                      <span
                        className="th-mono shrink-0 text-[10.5px]"
                        style={{ color: 'var(--th-text-muted)' }}
                      >
                        {st.ts}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Final Assistant Answer — ALWAYS Visible Formatted Markdown Right Below the Turn! */}
          {turn.assistantReply ? (
            <div
              className="th-surface-card"
              style={{
                borderLeft: isLatest ? '3px solid var(--th-kiro)' : undefined
              }}
            >
              <TeamHubMarkdownView content={turn.assistantReply} />
            </div>
          ) : turn.running ? (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                background: 'var(--th-bg-elevated)',
                borderColor: 'var(--th-border-hairline)',
                color: 'var(--th-text-muted)'
              }}
            >
              正在生成本轮完整回复，完成后将自动在此处弹出全文...
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
