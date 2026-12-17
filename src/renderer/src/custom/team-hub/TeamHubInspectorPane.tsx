import React, { useMemo } from 'react'
import { ArrowLeft, Maximize2, RefreshCw, X } from 'lucide-react'
import { TeamHubActivityTimeline } from './TeamHubActivityTimeline'
import { TeamHubMarkdownView } from './TeamHubMarkdownView'
import { TeamHubRelayTimeline } from './TeamHubRelayTimeline'
import { AGENT_ORDER, getScopedKiroSession, resolveStudioAgents } from './team-hub-studio-model'
import { useTeamHubStore, type TeamHubInspectorTab } from './use-team-hub-store'

export function TeamHubInspectorPane(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const planBundle = useTeamHubStore((s) => s.planBundle)
  const fallbackLogs = useTeamHubStore((s) => s.fallbackLogs)
  const selectedAgent = useTeamHubStore((s) => s.selectedAgent)
  const selectedDocName = useTeamHubStore((s) => s.selectedDocName)
  const inspectorTab = useTeamHubStore((s) => s.inspectorTab)
  const inspectorFullscreen = useTeamHubStore((s) => s.inspectorFullscreen)
  const inspectAgent = useTeamHubStore((s) => s.inspectAgent)
  const setInspectorTab = useTeamHubStore((s) => s.setInspectorTab)
  const setSelectedDocName = useTeamHubStore((s) => s.setSelectedDocName)
  const setInspectorFullscreen = useTeamHubStore((s) => s.setInspectorFullscreen)
  const setInspectorOpen = useTeamHubStore((s) => s.setInspectorOpen)
  const refreshAll = useTeamHubStore((s) => s.refreshAll)

  const selectedId = snapshot?.selectedTaskId || snapshot?.stateTaskId || ''
  const scopedKiroSession = useMemo(() => getScopedKiroSession(snapshot), [snapshot])
  const scopedPlanBundle =
    planBundle && (!selectedId || planBundle.taskId === selectedId) ? planBundle : null
  const currentTask = useMemo(
    () =>
      snapshot?.tasks.find((t) => t.id === selectedId) ?? snapshot?.tasks.find((t) => t.current),
    [snapshot, selectedId]
  )
  const cards = useMemo(() => resolveStudioAgents(snapshot, fallbackLogs), [snapshot, fallbackLogs])
  const card = cards[selectedAgent]

  const liveScreen =
    card.output?.liveScreen ||
    (selectedAgent === 'kiro' ? snapshot?.coordinator?.liveScreen : '') ||
    ''

  const agentEvents = useMemo(() => {
    const events = snapshot?.events ?? []
    return events.filter((ev) => {
      const matchAgent =
        ev.agent?.toLowerCase() === selectedAgent ||
        ev.from?.toLowerCase() === selectedAgent ||
        ev.to?.toLowerCase() === selectedAgent
      return selectedAgent === 'kiro' ? matchAgent || ev.kind === 'mail' : matchAgent
    })
  }, [snapshot, selectedAgent])

  const childItems = useMemo(() => (currentTask?.children ?? []).toReversed(), [currentTask])
  const docs = scopedPlanBundle?.documents ?? []
  const activeDoc =
    (selectedDocName ? docs.find((d) => d.name === selectedDocName) : undefined) ?? docs[0]

  const subtabs: { id: TeamHubInspectorTab; label: string }[] = [
    { id: 'relay', label: '团队接力' },
    { id: 'transcript', label: `工作过程 (${card.activity.stepCount})` },
    { id: 'plans', label: `产出文档 (${docs.length})` },
    { id: 'mail', label: '汇报信件' },
    { id: 'children', label: `协作轮次 (${currentTask?.children.length ?? 0})` }
  ]

  const shortBranch = card.activity.branchLabel?.split('/').pop() || card.meta.pairLabel

  return (
    <aside
      className={`th-glass-pane flex min-h-0 flex-col ${
        inspectorFullscreen ? 'min-w-0 flex-1' : 'w-[440px] shrink-0 xl:w-[480px]'
      }`}
      style={{ background: 'var(--th-bg-panel)' }}
    >
      {/* Inspector Header */}
      <div
        className="flex h-[46px] shrink-0 items-center justify-between gap-2 border-b px-3.5"
        style={{ background: 'var(--th-bg-elevated)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {AGENT_ORDER.map((id) => {
            const item = cards[id]
            const isActive = id === selectedAgent
            const dotColor = item.statusKey === 'warn' ? 'var(--th-alert)' : item.meta.colorVar
            return (
              <button
                key={id}
                type="button"
                onClick={() => inspectAgent(id)}
                className="inline-flex h-[27px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs transition-colors"
                style={{
                  background: isActive ? 'var(--th-bg-subtle)' : 'transparent',
                  color: isActive ? 'var(--th-text-primary)' : 'var(--th-text-muted)',
                  fontWeight: isActive ? 600 : 500
                }}
              >
                <span
                  className={`size-1.5 rounded-full ${item.statusKey === 'running' ? 'th-pulse-ring' : ''}`}
                  style={{ background: dotColor, color: dotColor }}
                />
                <span>{item.meta.shortName}</span>
              </button>
            )
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="th-btn-tool !px-2"
            title="立即同步最新会话与产出文档"
          >
            <RefreshCw className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setInspectorFullscreen(!inspectorFullscreen)}
            className="th-btn-tool"
          >
            {inspectorFullscreen ? (
              <>
                <ArrowLeft className="size-3.5" />
                <span>返回分栏</span>
              </>
            ) : (
              <>
                <Maximize2 className="size-3.5" />
                <span>二级全屏</span>
              </>
            )}
          </button>
          {!inspectorFullscreen ? (
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              className="th-btn-tool !px-2"
              title="收起右侧工作过程舱"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Focused Agent 4-Metric Key Dashboard */}
      <div className="th-surface-card mx-3.5 mt-3 mb-2.5 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="truncate text-[14px] font-semibold">
            {card.meta.fullName} · 执行过程与中间产出
          </div>
          <span
            className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
            style={{
              background: card.statusKey === 'warn' ? 'var(--th-alert-bg)' : card.meta.bgVar,
              color: card.statusKey === 'warn' ? 'var(--th-alert)' : card.meta.colorVar
            }}
          >
            {card.stateBadge}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[11.5px]">
          <div className="rounded-md px-2.5 py-1.5" style={{ background: 'var(--th-bg-subtle)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              模型与推理
            </div>
            <div className="th-mono truncate font-semibold">{card.activity.modelLabel}</div>
          </div>
          <div className="rounded-md px-2.5 py-1.5" style={{ background: 'var(--th-bg-subtle)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              执行统计
            </div>
            <div className="th-mono truncate font-semibold">
              {card.activity.stepCount > 0
                ? `${card.activity.thoughtCount} 思考 · ${card.activity.toolCount} 工具`
                : '待启动'}
            </div>
          </div>
          <div className="rounded-md px-2.5 py-1.5" style={{ background: 'var(--th-bg-subtle)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              状态与上下文
            </div>
            <div className="th-mono truncate font-semibold">
              {[card.activity.elapsedLabel, card.activity.contextLabel]
                .filter(Boolean)
                .join(' · ') || card.stateBadge}
            </div>
          </div>
          <div className="rounded-md px-2.5 py-1.5" style={{ background: 'var(--th-bg-subtle)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              消耗与分支
            </div>
            <div className="th-mono truncate font-semibold" title={card.handleLine}>
              {card.activity.costLabel || card.quota.text} · {shortBranch}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-3.5 pb-2.5"
        style={{ borderColor: 'var(--th-border-hairline)' }}
      >
        {subtabs.map((tab) => {
          const isOn = inspectorTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className="h-[26px] whitespace-nowrap rounded-md border px-2.5 text-xs transition-colors"
              style={{
                background: isOn ? 'var(--th-bg-elevated)' : 'transparent',
                borderColor: isOn ? 'var(--th-border-default)' : 'transparent',
                color: isOn ? 'var(--th-text-primary)' : 'var(--th-text-muted)',
                fontWeight: isOn ? 600 : 500
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="scrollbar-sleek flex flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-3 pb-5">
        {inspectorTab === 'relay' ? (
          <TeamHubRelayTimeline
            cards={cards}
            onInspectAgent={(id) => inspectAgent(id, 'transcript')}
          />
        ) : null}

        {inspectorTab === 'transcript' ? (
          <TeamHubActivityTimeline
            card={card}
            kiroSession={scopedKiroSession}
            liveScreen={liveScreen}
          />
        ) : null}

        {inspectorTab === 'plans' ? (
          docs.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {docs.map((doc) => {
                  const active = activeDoc?.name === doc.name
                  return (
                    <button
                      key={doc.path}
                      type="button"
                      onClick={() => setSelectedDocName(doc.name)}
                      className="th-btn-tool !h-6 !px-2 !text-[11px]"
                      style={{
                        borderColor: active ? 'var(--th-agy)' : undefined,
                        color: active ? 'var(--th-agy)' : undefined,
                        fontWeight: active ? 600 : 500
                      }}
                    >
                      {doc.tag}
                    </button>
                  )
                })}
              </div>
              {activeDoc ? (
                <div className="th-surface-card flex flex-col gap-2">
                  <div
                    className="flex items-center justify-between gap-2 border-b pb-1.5"
                    style={{ borderColor: 'var(--th-border-hairline)' }}
                  >
                    <strong className="th-mono truncate text-xs">{activeDoc.name}</strong>
                    <span
                      className="shrink-0 text-[11px] font-semibold"
                      style={{ color: 'var(--th-agy)' }}
                    >
                      {activeDoc.tag}
                    </span>
                  </div>
                  <TeamHubMarkdownView content={activeDoc.content} />
                </div>
              ) : null}
            </>
          ) : (
            <div className="th-surface-card text-xs" style={{ color: 'var(--th-text-muted)' }}>
              当前任务在 ~/.orca/plans/ 下暂无产出文档。
            </div>
          )
        ) : null}

        {inspectorTab === 'mail' ? (
          <>
            {card.worker?.lastMail ? (
              <div className="th-surface-card flex flex-col gap-2">
                <div
                  className="flex items-center justify-between gap-2 text-[11.5px]"
                  style={{ color: 'var(--th-text-muted)' }}
                >
                  <span className="th-mono font-semibold" style={{ color: card.meta.colorVar }}>
                    {card.worker.lastMail.type || 'mail'} ·{' '}
                    {card.worker.lastMail.subject || '阶段汇报'}
                  </span>
                  <span className="th-mono shrink-0">{card.worker.lastMail.at || ''}</span>
                </div>
                <div className="whitespace-pre-wrap text-[12.8px] leading-relaxed">
                  {card.worker.lastMail.body || '（无正文）'}
                </div>
              </div>
            ) : null}

            {agentEvents.length > 0 ? (
              agentEvents.slice(0, 20).map((ev, idx) => (
                <div
                  key={ev.id || `${ev.ts}-${idx}`}
                  className="th-surface-card flex flex-col gap-1"
                >
                  <div
                    className="th-mono flex items-center justify-between text-[11px]"
                    style={{ color: 'var(--th-text-muted)' }}
                  >
                    <span>
                      {ev.kind} {ev.from ? `· ${ev.from}` : ''} {ev.to ? `→ ${ev.to}` : ''}
                    </span>
                    <span>{ev.ts}</span>
                  </div>
                  <div className="text-[12.5px] font-semibold">{ev.title}</div>
                  {ev.detail ? (
                    <div
                      className="whitespace-pre-wrap text-xs leading-relaxed"
                      style={{ color: 'var(--th-text-secondary)' }}
                    >
                      {ev.detail}
                    </div>
                  ) : null}
                </div>
              ))
            ) : !card.worker?.lastMail ? (
              <div className="th-surface-card text-xs" style={{ color: 'var(--th-text-muted)' }}>
                当前任务下暂无 {card.meta.shortName} 的信件回执。
              </div>
            ) : null}
          </>
        ) : null}

        {inspectorTab === 'children' ? (
          childItems.length > 0 ? (
            childItems.map((child) => (
              <div
                key={child.id}
                className="flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-xs"
                style={{
                  background: 'var(--th-bg-elevated)',
                  borderColor: 'var(--th-border-hairline)'
                }}
              >
                <div className="min-w-0">
                  <div className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                    {child.idShort || child.id}
                  </div>
                  <div className="mt-0.5 leading-snug font-medium">{child.title}</div>
                </div>
                <span
                  className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    background:
                      child.status === 'succeeded' || child.status === 'done'
                        ? 'var(--th-cursor-bg)'
                        : 'var(--th-bg-subtle)',
                    color:
                      child.status === 'succeeded' || child.status === 'done'
                        ? 'var(--th-cursor)'
                        : 'var(--th-text-secondary)'
                  }}
                >
                  {child.status}
                </span>
              </div>
            ))
          ) : (
            <div className="th-surface-card text-xs" style={{ color: 'var(--th-text-muted)' }}>
              当前任务尚无子派单记录。
            </div>
          )
        ) : null}
      </div>
    </aside>
  )
}
