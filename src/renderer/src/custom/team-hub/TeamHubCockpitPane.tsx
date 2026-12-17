import React, { useMemo, useState } from 'react'
import { FolderGit2, PanelLeft, PanelRight } from 'lucide-react'
import type { TeamHubAgentId } from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubCockpitStream, type PendingSendItem } from './TeamHubCockpitStream'
import { TeamHubFollowupComposer } from './TeamHubFollowupComposer'
import { TeamHubInlineModelPopover } from './TeamHubInlineModelPopover'
import { TeamHubNewTaskCanvas } from './TeamHubNewTaskCanvas'
import {
  AGENT_ORDER,
  detectKiroTerminalIssue,
  getScopedKiroSession,
  resolveStudioAgents
} from './team-hub-studio-model'
import { resolveEffectiveAgentSelection, useTeamHubModelsStore } from './use-team-hub-models-store'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'

const WORKER_IDS: TeamHubAgentId[] = ['antigravity', 'codex', 'cursor']

export function TeamHubCockpitPane(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const planBundle = useTeamHubStore((s) => s.planBundle)
  const fallbackLogs = useTeamHubStore((s) => s.fallbackLogs)
  const selectedAgent = useTeamHubStore((s) => s.selectedAgent)
  const inspectorOpen = useTeamHubStore((s) => s.inspectorOpen)
  const taskRailOpen = useTeamHubStore((s) => s.taskRailOpen)
  const cliBusy = useTeamHubStore((s) => s.cliBusy)
  const draftNewSession = useTeamHubStore((s) => s.draftNewSession)
  const dismissedIds = useTeamHubStore((s) => s.dismissedIds)
  const setTaskRailOpen = useTeamHubStore((s) => s.setTaskRailOpen)
  const setInspectorOpen = useTeamHubStore((s) => s.setInspectorOpen)
  const inspectAgent = useTeamHubStore((s) => s.inspectAgent)
  const runCliCommand = useTeamHubStore((s) => s.runCliCommand)
  const dismissIntervention = useTeamHubStore((s) => s.dismissIntervention)
  const modelConfig = useTeamHubModelsStore((s) => s.config)
  const projectsOverview = useTeamHubProjectsStore((s) => s.overview)

  const [pendingSend, setPendingSend] = useState<PendingSendItem | null>(null)
  const [openModelAgent, setOpenModelAgent] = useState<TeamHubAgentId | null>(null)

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
  const kiroIssue = useMemo(() => detectKiroTerminalIssue(snapshot), [snapshot])
  const kiroTurns = scopedKiroSession?.turns ?? []

  const workerCards = useMemo(
    () =>
      WORKER_IDS.map((id) => cards[id]).filter(
        (c) =>
          c.statusKey !== 'idle' ||
          c.workers.length > 0 ||
          c.activity.stepCount > 0 ||
          Boolean(c.worker?.lastMail?.body)
      ),
    [cards]
  )

  const deliverableDocs = useMemo(
    () =>
      (scopedPlanBundle?.documents ?? []).filter(
        (d) => !d.name.endsWith('-conversation.md') && !d.name.includes('-spec-')
      ),
    [scopedPlanBundle]
  )

  const activeInterventions = (snapshot?.interventions ?? []).filter(
    (item) => !dismissedIds.includes(item.id)
  )

  if (draftNewSession) {
    return <TeamHubNewTaskCanvas />
  }

  const mappedRepoPath =
    (selectedId ? projectsOverview?.taskProjectMap[selectedId] : undefined) ||
    projectsOverview?.currentRepoPath ||
    ''
  const mappedProjectName = mappedRepoPath
    ? projectsOverview?.projects.find((p) => p.repoPath === mappedRepoPath)?.name ||
      mappedRepoPath.split('/').pop()
    : null

  const submitLine = async (rawLine: string): Promise<void> => {
    const trimmed = rawLine.trim()
    if (!trimmed || cliBusy) {
      return
    }
    if (trimmed.startsWith('/new ')) {
      const rest = trimmed.slice(5).trim()
      if (rest && mappedRepoPath) {
        await useTeamHubProjectsStore.getState().createNewTask({
          projectPath: mappedRepoPath,
          prompt: rest
        })
        return
      }
    }
    if (!trimmed.startsWith('/')) {
      setPendingSend({
        taskId: selectedId,
        ts: new Date().toTimeString().slice(0, 5),
        text: trimmed,
        baseTurnCount: kiroTurns.length
      })
    }
    await runCliCommand(trimmed)
  }

  const taskDisplayTitle =
    currentTask?.name || snapshot?.sendTarget?.name || currentTask?.title || '钢铁侠 Kiro 主控台'
  const roundCount = currentTask?.children.length ?? 0

  return (
    <main
      className="flex min-h-0 min-w-0 flex-1 flex-col border-r"
      style={{ background: 'transparent', borderColor: 'var(--th-border-hairline)' }}
    >
      {/* 4-Stage Visual Task Pipeline + Key Agent Telemetry */}
      <div
        className="th-glass-pane th-horizon-seam relative z-20 border-b px-5 pt-3.5 pb-3"
        style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTaskRailOpen(!taskRailOpen)}
              className="th-btn-tool !px-2"
              title={taskRailOpen ? '收起左侧任务栏' : '展开左侧任务栏'}
            >
              <PanelLeft className="size-3.5" />
            </button>
            <span className="truncate text-[14.5px] font-semibold tracking-tight">
              {taskDisplayTitle}
            </span>
            {mappedProjectName ? (
              <span
                className="th-mono hidden shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium md:inline-flex"
                style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
                title={mappedRepoPath}
              >
                <FolderGit2 className="size-3" />
                <span>{mappedProjectName}</span>
              </span>
            ) : null}
            <span
              className="th-mono hidden truncate text-[11.5px] sm:inline"
              style={{ color: 'var(--th-text-muted)' }}
            >
              {kiroTurns.length} 轮对话 · {roundCount} 协作轮次
            </span>
          </div>

          <button
            type="button"
            onClick={() => setInspectorOpen(!inspectorOpen)}
            className="th-btn-tool"
          >
            <PanelRight className="size-3.5" />
            <span>{inspectorOpen ? '收起右侧工作过程舱' : '展开右侧工作过程舱'}</span>
          </button>
        </div>

        <div className="relative grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div
            aria-hidden="true"
            className="th-pipeline-conduit pointer-events-none absolute top-1/2 right-8 left-8 hidden h-px -translate-y-1/2 lg:block"
          />
          {AGENT_ORDER.map((id, idx) => {
            const card = cards[id]
            const isFocused = selectedAgent === id && inspectorOpen
            const isWarn = card.statusKey === 'warn'
            const isRunning = card.statusKey === 'running'
            const accent = isWarn ? 'var(--th-alert)' : card.meta.colorVar
            const pillBg = isWarn
              ? 'var(--th-alert-bg)'
              : isRunning || card.statusKey === 'done'
                ? card.meta.bgVar
                : 'var(--th-bg-subtle)'
            const pillFg = isWarn
              ? 'var(--th-alert)'
              : isRunning || card.statusKey === 'done'
                ? card.meta.colorVar
                : 'var(--th-text-secondary)'
            const { selection: cfgSel } = resolveEffectiveAgentSelection(
              modelConfig,
              id,
              selectedId
            )
            const catDef = modelConfig?.catalogs[id]
            const cfgModel = cfgSel.model || catDef?.cliDefaultModel || ''
            const cfgEffort = cfgSel.model ? cfgSel.effort : catDef?.cliDefaultEffort || ''
            const configuredLabel = cfgModel
              ? `${cfgModel}${cfgEffort ? ` · ${cfgEffort}` : ''}`
              : ''
            const shortModel =
              (card.statusKey === 'idle' || !card.activity.modelLabel) && configuredLabel
                ? configuredLabel
                : card.activity.modelLabel.split(' · ').slice(0, 2).join(' · ') ||
                  configuredLabel ||
                  '选择模型'
            const hasLiveTerminal =
              id === 'kiro'
                ? Boolean(
                    (card.output?.handle || snapshot?.coordinator?.handle) &&
                    !card.output?.sessionEnded &&
                    !snapshot?.coordinator?.sessionEnded
                  )
                : Boolean(card.output?.live && card.output.handle)

            return (
              <div
                key={id}
                role="button"
                tabIndex={0}
                onClick={() => inspectAgent(id, 'transcript')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    inspectAgent(id, 'transcript')
                  }
                }}
                className="th-vp-node flex flex-col gap-1.5 text-left"
                style={{
                  zIndex: openModelAgent === id ? 30 : 1,
                  borderColor: isFocused || isRunning ? accent : undefined,
                  boxShadow: isFocused ? `0 0 0 1px ${accent}` : undefined,
                  background: isRunning
                    ? `linear-gradient(180deg, ${card.meta.bgVar}, transparent 90%), var(--th-bg-elevated)`
                    : undefined
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-semibold">
                    <span
                      className={`size-1.5 rounded-full ${isRunning ? 'th-pulse-ring' : ''}`}
                      style={{ background: accent, color: accent }}
                    />
                    <span>{card.meta.shortName}</span>
                  </span>
                  <span
                    className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                    style={{ background: pillBg, color: pillFg }}
                  >
                    {card.stateBadge}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 text-[10.3px]">
                  <TeamHubInlineModelPopover
                    agentId={id}
                    selectedTaskId={selectedId}
                    displayLabel={shortModel}
                    alignRight={idx >= 2}
                    isRunning={isRunning}
                    hasLiveTerminal={hasLiveTerminal}
                    open={openModelAgent === id}
                    onOpenChange={(next) => setOpenModelAgent(next ? id : null)}
                  />
                  {card.activity.toolCount > 0 ? (
                    <span
                      className="th-mono rounded px-1.5 py-0.5 font-medium"
                      style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-primary)' }}
                    >
                      {card.activity.toolCount} 工具
                    </span>
                  ) : null}
                  {card.activity.contextLabel || card.activity.costLabel ? (
                    <span className="th-mono truncate" style={{ color: 'var(--th-text-muted)' }}>
                      {card.activity.contextLabel || card.activity.costLabel}
                    </span>
                  ) : null}
                </div>

                <div
                  className="truncate text-[11.3px]"
                  style={{ color: 'var(--th-text-secondary)' }}
                  title={card.digest}
                >
                  {card.digest}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <TeamHubCockpitStream
        selectedId={selectedId}
        currentTask={currentTask}
        kiroTurns={kiroTurns}
        fallbackTurns={scopedPlanBundle?.conversationTurns ?? []}
        workerCards={workerCards}
        deliverableDocs={deliverableDocs}
        kiroIssue={kiroIssue}
        activeInterventions={activeInterventions}
        pendingSend={pendingSend}
        cliBusy={cliBusy}
        onInspectAgent={inspectAgent}
        onSubmitLine={submitLine}
        onDismissIntervention={dismissIntervention}
      />

      <TeamHubFollowupComposer
        taskDisplayTitle={taskDisplayTitle}
        cliBusy={cliBusy}
        hasKiroIssue={Boolean(kiroIssue)}
        onSubmitLine={submitLine}
      />
    </main>
  )
}
