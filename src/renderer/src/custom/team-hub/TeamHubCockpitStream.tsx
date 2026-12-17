import React, { useEffect, useMemo, useRef } from 'react'
import { AlertTriangle, FileText, Loader2, RotateCcw } from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubConversationTurn,
  TeamHubIntervention,
  TeamHubKiroTurn,
  TeamHubPlanDocument,
  TeamHubTaskCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubActionCards } from './TeamHubActionCards'
import { TeamHubKiroTurnBlock } from './TeamHubKiroTurnBlock'
import {
  TeamHubWorkerResultsSection,
  WorkerDispatchResultCard
} from './TeamHubWorkerResultsSection'
import type { KiroTerminalIssue, ResolvedAgentStudioCard } from './team-hub-studio-model'
import { buildCockpitTimeline } from './team-hub-timeline'
import type { TeamHubInspectorTab } from './use-team-hub-store'

export type PendingSendItem = {
  taskId: string
  ts: string
  text: string
  baseTurnCount: number
}

type TeamHubCockpitStreamProps = {
  selectedId: string
  currentTask: TeamHubTaskCard | undefined
  kiroTurns: TeamHubKiroTurn[]
  fallbackTurns: TeamHubConversationTurn[]
  workerCards: ResolvedAgentStudioCard[]
  deliverableDocs: TeamHubPlanDocument[]
  kiroIssue: KiroTerminalIssue | null
  activeInterventions: TeamHubIntervention[]
  pendingSend: PendingSendItem | null
  cliBusy: boolean
  onInspectAgent: (agent: TeamHubAgentId, tab?: TeamHubInspectorTab, docName?: string) => void
  onSubmitLine: (line: string) => Promise<void>
  onDismissIntervention: (id: string) => void
}

export function TeamHubCockpitStream({
  selectedId,
  currentTask,
  kiroTurns,
  fallbackTurns,
  workerCards,
  deliverableDocs,
  kiroIssue,
  activeInterventions,
  pendingSend,
  cliBusy,
  onInspectAgent,
  onSubmitLine,
  onDismissIntervention
}: TeamHubCockpitStreamProps): React.JSX.Element {
  const streamRef = useRef<HTMLDivElement | null>(null)
  const lastTurn = kiroTurns.at(-1)
  const timeline = useMemo(
    () =>
      buildCockpitTimeline({
        kiroTurns,
        workerCards,
        taskChildren: currentTask?.children ?? []
      }),
    [kiroTurns, workerCards, currentTask?.children]
  )
  const scrollTrigger = [
    selectedId,
    kiroTurns.length,
    timeline.length,
    lastTurn?.steps.length ?? 0,
    lastTurn?.assistantReply.length ?? 0,
    lastTurn?.running ? '1' : '0',
    workerCards
      .map(
        (c) =>
          `${c.meta.id}:${c.statusKey}:${c.workers.length}:${c.worker?.lastMail?.body?.length ?? 0}`
      )
      .join(','),
    pendingSend?.ts ?? ''
  ].join(':')

  useEffect(() => {
    const el = streamRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [scrollTrigger])

  const showPending =
    pendingSend &&
    pendingSend.taskId === selectedId &&
    kiroTurns.length <= pendingSend.baseTurnCount

  return (
    <div ref={streamRef} className="scrollbar-sleek flex-1 overflow-y-auto px-6 pt-5 pb-4">
      <div className="mx-auto flex max-w-[760px] flex-col gap-6">
        {/* Unified Chronological Stream: User Prompts, Kiro Turns & Agent Execution Reports in Real Order */}
        {kiroTurns.length > 0 ? (
          timeline.map((entry) =>
            entry.kind === 'kiro-turn' ? (
              <TeamHubKiroTurnBlock
                key={entry.id}
                turn={entry.turn}
                isLatest={entry.isLatestTurn}
                onOpenDetail={() => onInspectAgent('kiro', 'transcript')}
              />
            ) : (
              <WorkerDispatchResultCard
                key={entry.id}
                card={entry.card}
                dispatch={entry.dispatch}
                isPrimary={entry.isPrimaryForAgent}
                isRunningOverride={entry.isRunning}
                timeLabel={entry.timeLabel}
                onInspectAgent={onInspectAgent}
              />
            )
          )
        ) : (
          /* Fallback for archived historical tasks whose Kiro JSONL is no longer attached */
          <>
            {fallbackTurns.length > 0 ? (
              fallbackTurns.map((turn, idx) => (
                <div key={`${turn.timestamp}-${idx}`} className="flex flex-col items-end gap-1">
                  <span className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                    {turn.timestamp}
                  </span>
                  <div
                    className="max-w-[88%] whitespace-pre-wrap rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed"
                    style={{
                      background: 'var(--th-bg-subtle)',
                      borderColor: 'var(--th-border-hairline)'
                    }}
                  >
                    {turn.text}
                  </div>
                </div>
              ))
            ) : currentTask?.title ? (
              <div className="flex flex-col items-end gap-1">
                <span className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                  当前任务目标
                </span>
                <div
                  className="max-w-[88%] rounded-xl border px-3.5 py-2.5 text-[13.5px]"
                  style={{
                    background: 'var(--th-bg-subtle)',
                    borderColor: 'var(--th-border-hairline)'
                  }}
                >
                  {currentTask.title}
                </div>
              </div>
            ) : null}

            <TeamHubWorkerResultsSection
              workerCards={workerCards}
              onInspectAgent={onInspectAgent}
            />
          </>
        )}

        {/* In-place Plan Review & Delivery Merge Action Cards */}
        <TeamHubActionCards
          currentTask={currentTask}
          deliverableDocs={deliverableDocs}
          kiroRunning={Boolean(lastTurn?.running)}
          cliBusy={cliBusy}
          onInspectAgent={onInspectAgent}
          onSubmitLine={onSubmitLine}
        />

        {/* Clickable Produced Documents (Directly opens that exact doc in Right Inspector!) */}
        {deliverableDocs.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-medium" style={{ color: 'var(--th-text-muted)' }}>
              本单产出文档：
            </span>
            {deliverableDocs.map((doc) => (
              <button
                key={doc.path}
                type="button"
                onClick={() => onInspectAgent('kiro', 'plans', doc.name)}
                className="th-btn-tool !h-6 !px-2.5 !text-[11.5px]"
              >
                <FileText className="size-3" style={{ color: 'var(--th-agy)' }} />
                <span>{doc.tag}</span>
              </button>
            ))}
          </div>
        ) : null}

        {/* Kiro Terminal Error Alert (Only when Kiro is dead or errored without replying) */}
        {kiroIssue ? (
          <div
            className="flex flex-col gap-2.5 rounded-xl border p-3.5"
            style={{ background: 'var(--th-alert-bg)', borderColor: 'rgba(225, 29, 72, 0.32)' }}
          >
            <strong
              className="inline-flex items-center gap-1.5 text-[13px]"
              style={{ color: 'var(--th-alert)' }}
            >
              <AlertTriangle className="size-3.5" />
              <span>钢铁侠 · {kiroIssue.title}</span>
            </strong>
            <div
              className="th-mono rounded-lg px-2.5 py-2 text-[11.8px]"
              style={{ background: 'var(--th-bg-terminal)', color: '#fda4af' }}
            >
              {kiroIssue.snippet}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onInspectAgent('kiro', 'transcript')}
                className="th-btn-primary"
              >
                查看终端详情
              </button>
              <button
                type="button"
                onClick={() => void onSubmitLine('/recover')}
                disabled={cliBusy}
                className="th-btn-tool"
              >
                <RotateCcw className="size-3.5" />
                <span>一键重连钢铁侠</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Inline Approval Gates */}
        {activeInterventions.map((item) => (
          <div
            key={item.id}
            className="flex flex-col gap-2.5 rounded-xl border p-3.5"
            style={{ background: 'var(--th-kiro-bg)', borderColor: 'rgba(217, 119, 6, 0.35)' }}
          >
            <div className="text-[13px] font-semibold" style={{ color: 'var(--th-kiro)' }}>
              需要你介入拍板 · {item.title}
            </div>
            <div
              className="text-[12.5px] leading-relaxed"
              style={{ color: 'var(--th-text-secondary)' }}
            >
              {item.summary}
            </div>
            <div className="flex flex-wrap gap-2">
              {item.suggestedActions
                .filter((a) => a.id !== 'dismiss')
                .map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    disabled={cliBusy}
                    onClick={() => {
                      if (action.cliCommand) {
                        void onSubmitLine(action.cliCommand)
                      }
                      onDismissIntervention(item.id)
                    }}
                    className={action.tone === 'primary' ? 'th-btn-primary' : 'th-btn-tool'}
                  >
                    {action.label}
                  </button>
                ))}
            </div>
          </div>
        ))}

        {/* Optimistic Pending Turn (Auto-disappears the instant kiroSession records the new turn!) */}
        {showPending ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col items-end gap-1">
              <span className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                {pendingSend.ts} · 已发送
              </span>
              <div
                className="max-w-[88%] rounded-xl border px-3.5 py-2.5 text-[13.5px]"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-hairline)'
                }}
              >
                {pendingSend.text}
              </div>
            </div>
            <div
              className="inline-flex items-center gap-2 pl-8 text-xs"
              style={{ color: 'var(--th-codex)' }}
            >
              <Loader2 className="size-3.5 animate-spin" />
              <span>已送达钢铁侠 · Kiro，等待新回合开始...</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
