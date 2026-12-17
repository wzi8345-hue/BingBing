import React, { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  FolderGit2,
  Plus,
  Search,
  ShieldAlert
} from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubTaskCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import { classifyRailTaskBucket, resolveRailDotState } from './team-hub-store-helpers'
import { detectKiroTerminalIssue, getScopedKiroSession } from './team-hub-studio-model'
import { TeamHubSyncRailStrip } from './TeamHubSyncRailStrip'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubTaskRailProps = {
  onNewTask: () => void
}

export function TeamHubTaskRail({ onNewTask }: TeamHubTaskRailProps): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const viewedTaskId = useTeamHubStore((s) => s.viewedTaskId)
  const draftNewSession = useTeamHubStore((s) => s.draftNewSession)
  const dismissedIds = useTeamHubStore((s) => s.dismissedIds)
  const selectTask = useTeamHubStore((s) => s.selectTask)
  const projectsOverview = useTeamHubProjectsStore((s) => s.overview)
  const rulesByRepo = useTeamHubProjectsStore((s) => s.rulesByRepo)

  const [scope, setScope] = useState<'all' | 'project'>('all')
  const [query, setQuery] = useState('')
  const [archivedExpanded, setArchivedExpanded] = useState(false)

  const selectedId = viewedTaskId || snapshot?.selectedTaskId || snapshot?.stateTaskId || ''
  const scopedKiroSession = getScopedKiroSession(snapshot)
  const kiroIssue = detectKiroTerminalIssue(snapshot)
  const archivedSet = useMemo(
    () => new Set(projectsOverview?.archivedTaskIds ?? []),
    [projectsOverview?.archivedTaskIds]
  )
  const interventionTaskIds = useMemo(() => {
    const ids = new Set<string>()
    for (const item of snapshot?.interventions ?? []) {
      if (!dismissedIds.includes(item.id) && item.taskId) {
        ids.add(item.taskId)
      }
    }
    return ids
  }, [snapshot?.interventions, dismissedIds])

  const allTasks = useMemo<TeamHubTaskCard[]>(
    () =>
      snapshot && snapshot.tasks.length > 0
        ? snapshot.tasks
        : snapshot?.sendTarget
          ? [
              {
                id: snapshot.sendTarget.taskId,
                idShort: snapshot.sendTarget.idShort,
                name: snapshot.sendTarget.name,
                title: snapshot.sendTarget.title,
                status: 'ready',
                current: true,
                children: [],
                agents: {}
              }
            ]
          : [],
    [snapshot]
  )

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase()
    const currentRepo = projectsOverview?.currentRepoPath || ''
    return allTasks.filter((task) => {
      if (scope === 'project' && currentRepo) {
        const mapped = projectsOverview?.taskProjectMap[task.id]
        if (mapped && mapped !== currentRepo) {
          return false
        }
      }
      if (!q) {
        return true
      }
      return `${task.name || ''} ${task.title || ''} ${task.id}`.toLowerCase().includes(q)
    })
  }, [allTasks, query, scope, projectsOverview])

  const buckets = useMemo(() => {
    const attention: TeamHubTaskCard[] = []
    const active: TeamHubTaskCard[] = []
    const done: TeamHubTaskCard[] = []
    const archived: TeamHubTaskCard[] = []
    for (const task of filteredTasks) {
      if (archivedSet.has(task.id)) {
        archived.push(task)
        continue
      }
      const isSelected =
        !draftNewSession && (task.id === selectedId || (!selectedId && task.current))
      const { bucket } = classifyRailTaskBucket(
        task,
        isSelected,
        Boolean(kiroIssue),
        snapshot,
        interventionTaskIds
      )
      if (bucket === 'attention') {
        attention.push(task)
      } else if (bucket === 'active') {
        active.push(task)
      } else {
        done.push(task)
      }
    }
    return { attention, active, done, archived }
  }, [
    filteredTasks,
    archivedSet,
    draftNewSession,
    selectedId,
    kiroIssue,
    snapshot,
    interventionTaskIds
  ])

  const activeRepo = projectsOverview?.currentRepoPath || ''
  const enabledRulesCount =
    (activeRepo ? rulesByRepo[activeRepo]?.rules : undefined)?.filter((r) => r.enabled).length ?? 3

  const renderTaskCard = (task: TeamHubTaskCard, isArchived: boolean): React.JSX.Element => {
    const isSelected = !draftNewSession && (task.id === selectedId || (!selectedId && task.current))
    const stage = classifyRailTaskBucket(
      task,
      isSelected,
      Boolean(kiroIssue),
      snapshot,
      interventionTaskIds
    )
    const displayName = task.name || task.idShort || task.id
    const mappedRepo = projectsOverview?.taskProjectMap[task.id]
    const mappedProjectName = mappedRepo
      ? projectsOverview?.projects.find((p) => p.repoPath === mappedRepo)?.name ||
        mappedRepo.split('/').pop()
      : null
    const turnsLabel =
      isSelected && scopedKiroSession && scopedKiroSession.turns.length > 0
        ? `${scopedKiroSession.turns.length} 轮对话 · ${task.children.length} 协作`
        : `${task.children.length} 轮协作`

    return (
      <div key={task.id} className="group relative">
        <button
          type="button"
          onClick={() => void selectTask(task.id)}
          className={`th-task-item flex w-full flex-col gap-1.5 ${isSelected ? 'is-selected' : ''}`}
        >
          <div className="flex items-center justify-between gap-1.5 pr-5">
            <span
              className="truncate text-[13px] font-semibold"
              style={{ color: 'var(--th-text-primary)' }}
            >
              {displayName}
            </span>
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ background: stage.bg, color: stage.fg }}
            >
              {stage.label}
            </span>
          </div>

          <div
            className="line-clamp-1 text-[11.5px]"
            style={{ color: 'var(--th-text-muted)' }}
            title={task.title}
          >
            {task.title || '无附加任务描述'}
          </div>

          {mappedProjectName ? (
            <div
              className="th-mono inline-flex items-center gap-1 truncate text-[10.5px]"
              style={{ color: 'var(--th-kiro)' }}
              title={mappedRepo}
            >
              <FolderGit2 className="size-3 shrink-0" />
              <span className="truncate">{mappedProjectName}</span>
            </div>
          ) : null}

          <div
            className="flex items-center justify-between text-[11px]"
            style={{ color: 'var(--th-text-muted)' }}
          >
            <div className="inline-flex items-center gap-1">
              {(['kiro', 'antigravity', 'codex', 'cursor'] as TeamHubAgentId[]).map((ag, idx) => (
                <span
                  key={ag}
                  className={`th-agent-dot ${resolveRailDotState(task, ag, isSelected, Boolean(kiroIssue), snapshot)}`}
                >
                  {['K', 'A', 'C', 'H'][idx]}
                </span>
              ))}
            </div>
            <span className="th-mono">{turnsLabel}</span>
          </div>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            void useTeamHubProjectsStore.getState().toggleArchiveTask(task.id, !isArchived)
          }}
          className="absolute top-2 right-2 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/15"
          style={{ color: 'var(--th-text-muted)' }}
          title={isArchived ? '从归档还原' : '归档此任务'}
        >
          {isArchived ? <ArchiveRestore className="size-3" /> : <Archive className="size-3" />}
        </button>
      </div>
    )
  }

  return (
    <aside
      className="th-glass-pane flex w-[252px] shrink-0 flex-col border-r"
      style={{ background: 'var(--th-bg-rail)', borderColor: 'var(--th-border-hairline)' }}
    >
      <div className="flex flex-col gap-2 p-3 pb-2">
        <button
          type="button"
          onClick={onNewTask}
          className="th-btn-primary w-full justify-center"
          style={{
            height: 32,
            borderRadius: 7,
            fontSize: 12.5,
            boxShadow: draftNewSession ? '0 0 0 2px var(--th-kiro)' : undefined
          }}
        >
          <Plus className="size-3.5" strokeWidth={2.3} />
          <span>{draftNewSession ? '正在新开独立会话...' : '新开 Kiro 会话任务'}</span>
        </button>

        <TeamHubSyncRailStrip />

        <div className="flex items-center gap-1.5">
          <div
            className="flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1"
            style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
          >
            <Search className="size-3 shrink-0" style={{ color: 'var(--th-text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜任务..."
              className="w-full bg-transparent text-[11.5px] focus:outline-none"
              style={{ color: 'var(--th-text-primary)' }}
            />
          </div>
          <button
            type="button"
            onClick={() => setScope((s) => (s === 'all' ? 'project' : 'all'))}
            className="th-btn-tool !h-[26px] !px-2 !text-[10.8px]"
            style={
              scope === 'project'
                ? { borderColor: 'var(--th-kiro)', color: 'var(--th-kiro)' }
                : undefined
            }
            title="切换查看全部项目或仅当前项目任务"
          >
            {scope === 'project' ? '仅本项目' : '全部'}
          </button>
        </div>
      </div>

      <div className="scrollbar-sleek flex flex-1 flex-col gap-3 overflow-y-auto px-2.5 pt-1 pb-3">
        {buckets.attention.length > 0 ? (
          <div className="flex flex-col gap-1">
            <div
              className="flex items-center justify-between px-1.5 text-[11px] font-semibold"
              style={{ color: 'var(--th-alert)' }}
            >
              <span>⚡ 待我拍板</span>
              <span className="th-mono">{buckets.attention.length}</span>
            </div>
            {buckets.attention.map((t) => renderTaskCard(t, false))}
          </div>
        ) : null}

        <div className="flex flex-col gap-1">
          <div
            className="flex items-center justify-between px-1.5 text-[11px] font-semibold"
            style={{ color: 'var(--th-text-muted)' }}
          >
            <span>进行中</span>
            <span className="th-mono">{buckets.active.length}</span>
          </div>
          {buckets.active.length > 0 ? (
            buckets.active.map((t) => renderTaskCard(t, false))
          ) : buckets.attention.length === 0 && buckets.done.length === 0 ? (
            <div
              className="rounded-lg px-2.5 py-3 text-xs"
              style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-muted)' }}
            >
              当前暂无进行中任务，点上方按钮即可为所选项目新开独立会话。
            </div>
          ) : null}
        </div>

        {buckets.done.length > 0 ? (
          <div className="flex flex-col gap-1">
            <div
              className="flex items-center justify-between px-1.5 text-[11px] font-semibold"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <span>已完成 / 历史</span>
              <span className="th-mono">{buckets.done.length}</span>
            </div>
            {buckets.done.map((t) => renderTaskCard(t, false))}
          </div>
        ) : null}

        {buckets.archived.length > 0 ? (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setArchivedExpanded((v) => !v)}
              className="flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <span className="inline-flex items-center gap-1">
                {archivedExpanded ? (
                  <ChevronDown className="size-3" />
                ) : (
                  <ChevronRight className="size-3" />
                )}
                <span>已归档</span>
              </span>
              <span className="th-mono">{buckets.archived.length}</span>
            </button>
            {archivedExpanded ? buckets.archived.map((t) => renderTaskCard(t, true)) : null}
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => useTeamHubStore.getState().setDrawerKind('rules')}
        className="flex items-center justify-between border-t px-3 py-2.5 text-left text-[11.5px] transition-colors hover:brightness-105"
        style={{ borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-secondary)' }}
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <ShieldAlert className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
          <span>项目红线记忆</span>
        </span>
        <span className="th-mono font-semibold" style={{ color: 'var(--th-kiro)' }}>
          {enabledRulesCount} 条生效 →
        </span>
      </button>
    </aside>
  )
}
