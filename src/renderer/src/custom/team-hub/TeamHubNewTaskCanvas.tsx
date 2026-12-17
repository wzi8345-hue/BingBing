import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  Loader2,
  PanelLeft,
  PanelRight,
  Rocket,
  SearchCode,
  Sparkles,
  Zap
} from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubTaskMode
} from '../../../../shared/custom/team-hub/team-hub-types'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { TeamHubFastLanePanel } from './TeamHubFastLanePanel'
import { TeamHubModelPreviewBar } from './TeamHubModelPreviewBar'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'

function shortenPath(fullPath: string): string {
  return fullPath.replace(/^\/Users\/[^/]+/, '~')
}

const TASK_MODES: { id: TeamHubTaskMode; title: string; desc: string }[] = [
  { id: 'standard', title: '标准研发', desc: '美队方案 → 雷神实现 → 浩克审查' },
  { id: 'quick', title: '快速直修', desc: '跳过重方案，直接最小改动与自测' },
  { id: 'readonly', title: '只读诊断', desc: '只查代码与日志出结论，不改文件' }
]

export function TeamHubNewTaskCanvas(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const taskRailOpen = useTeamHubStore((s) => s.taskRailOpen)
  const inspectorOpen = useTeamHubStore((s) => s.inspectorOpen)
  const projectsOverview = useTeamHubProjectsStore((s) => s.overview)
  const rulesByRepo = useTeamHubProjectsStore((s) => s.rulesByRepo)
  const creating = useTeamHubProjectsStore((s) => s.creating)
  const lastError = useTeamHubProjectsStore((s) => s.lastError)

  const [selectedRepoPath, setSelectedRepoPath] = useState('')
  const [shortName, setShortName] = useState('')
  const [lane, setLane] = useState<'team' | 'direct'>('team')
  const [directAgent, setDirectAgent] = useState<TeamHubAgentId>('codex')
  const [directBusy, setDirectBusy] = useState(false)
  const [directRefresh, setDirectRefresh] = useState(0)
  const [taskMode, setTaskMode] = useState<TeamHubTaskMode>('standard')
  const [prompt, setPrompt] = useState('')

  const projects = projectsOverview?.projects ?? []

  useEffect(() => {
    if (!selectedRepoPath && projectsOverview?.currentRepoPath) {
      setSelectedRepoPath(projectsOverview.currentRepoPath)
    }
  }, [selectedRepoPath, projectsOverview?.currentRepoPath])

  const activeProject =
    projects.find((p) => p.repoPath === selectedRepoPath) ??
    projects.find((p) => p.repoPath === projectsOverview?.currentRepoPath) ??
    projects[0]
  const resolvedRepoPath = activeProject?.repoPath || selectedRepoPath
  const activeRulesCount =
    (resolvedRepoPath ? rulesByRepo[resolvedRepoPath]?.rules : undefined)?.filter((r) => r.enabled)
      .length ?? 3

  useEffect(() => {
    if (resolvedRepoPath && !rulesByRepo[resolvedRepoPath]) {
      void useTeamHubProjectsStore.getState().loadRules(resolvedRepoPath)
    }
  }, [resolvedRepoPath, rulesByRepo])
  const hasExistingTasks = (snapshot?.tasks.length ?? 0) > 0

  const handlePickFolder = async (): Promise<void> => {
    const pickedPath = await useTeamHubProjectsStore.getState().pickAndAddProject()
    if (pickedPath) {
      setSelectedRepoPath(pickedPath)
    }
  }

  const handleSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault()
    if (creating || directBusy || !prompt.trim() || !resolvedRepoPath) {
      return
    }
    if (lane === 'direct') {
      const api = window.api?.teamHub
      if (!api) {
        return
      }
      setDirectBusy(true)
      try {
        const res = await api.launchDirectAgent({
          agent: directAgent,
          projectPath: resolvedRepoPath,
          prompt: prompt.trim(),
          shortName: shortName.trim() || undefined
        })
        useTeamHubStore
          .getState()
          .showFeedback(res.ok ? res.message || '已直连启动 Agent' : `直连失败：${res.error || ''}`)
        if (res.ok) {
          setPrompt('')
          setShortName('')
          setDirectRefresh((n) => n + 1)
        }
      } finally {
        setDirectBusy(false)
      }
      return
    }
    const res = await useTeamHubProjectsStore.getState().createNewTask({
      projectPath: resolvedRepoPath,
      prompt: prompt.trim(),
      shortName: shortName.trim() || undefined,
      mode: taskMode
    })
    if (res.ok) {
      setPrompt('')
      setShortName('')
    }
  }

  return (
    <main
      className="flex min-h-0 min-w-0 flex-1 flex-col border-r"
      style={{ background: 'transparent', borderColor: 'var(--th-border-hairline)' }}
    >
      {/* Top Canvas Header */}
      <div
        className="th-glass-pane th-horizon-seam flex items-center justify-between gap-2.5 border-b px-5 py-3"
        style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => useTeamHubStore.getState().setTaskRailOpen(!taskRailOpen)}
            className="th-btn-tool !px-2"
            title={taskRailOpen ? '收起左侧任务栏' : '展开左侧任务栏'}
          >
            <PanelLeft className="size-3.5" />
          </button>
          <Sparkles className="size-4 shrink-0" style={{ color: 'var(--th-kiro)' }} />
          <span className="truncate text-[14.5px] font-semibold tracking-tight">
            新开独立 Kiro 会话 · 派发新任务
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasExistingTasks ? (
            <button
              type="button"
              disabled={creating}
              onClick={() => useTeamHubStore.getState().cancelNewTaskDraft()}
              className="th-btn-tool"
            >
              <ArrowLeft className="size-3.5" />
              <span>返回当前会话</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => useTeamHubStore.getState().setInspectorOpen(!inspectorOpen)}
            className="th-btn-tool"
          >
            <PanelRight className="size-3.5" />
            <span>{inspectorOpen ? '收起右侧舱' : '展开右侧舱'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Fresh Session Composer */}
      <div className="scrollbar-sleek flex-1 overflow-y-auto px-6 py-6">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mx-auto flex max-w-[740px] flex-col gap-5"
        >
          {/* Step 1: Project Selection */}
          <section className="th-surface-card flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[13.5px] font-semibold">1. 选择要在哪个项目中开发</div>
                <div className="text-[11.5px]" style={{ color: 'var(--th-text-muted)' }}>
                  将在所选项目目录下启动全新的独立 Kiro 终端与 Run，绝不混入旧会话上下文
                </div>
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handlePickFolder()}
                className="th-btn-tool shrink-0"
                style={{ borderColor: 'var(--th-kiro)', color: 'var(--th-kiro)' }}
              >
                <FolderPlus className="size-3.5" />
                <span>导入本地项目</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {projects.map((proj) => {
                const isPicked = proj.repoPath === resolvedRepoPath
                return (
                  <button
                    key={proj.repoPath}
                    type="button"
                    disabled={creating}
                    onClick={() => setSelectedRepoPath(proj.repoPath)}
                    className="flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all"
                    style={{
                      background: isPicked ? 'var(--th-kiro-bg)' : 'var(--th-bg-subtle)',
                      borderColor: isPicked ? 'var(--th-kiro)' : 'var(--th-border-hairline)',
                      boxShadow: isPicked ? '0 0 0 1px var(--th-kiro)' : undefined
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {proj.kind === 'git' ? (
                          <FolderGit2
                            className="size-3.5 shrink-0"
                            style={{ color: isPicked ? 'var(--th-kiro)' : 'var(--th-text-muted)' }}
                          />
                        ) : (
                          <FolderOpen
                            className="size-3.5 shrink-0"
                            style={{ color: isPicked ? 'var(--th-kiro)' : 'var(--th-text-muted)' }}
                          />
                        )}
                        <span className="truncate text-[13px] font-semibold">{proj.name}</span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.2 text-[10px] font-medium"
                          style={{
                            background: 'var(--th-bg-elevated)',
                            color: 'var(--th-text-muted)'
                          }}
                        >
                          {proj.kind === 'git' ? 'Git 仓库' : '目录工作区'}
                        </span>
                      </div>
                      <div
                        className="th-mono mt-1 truncate pl-5 text-[11px]"
                        style={{ color: 'var(--th-text-muted)' }}
                        title={proj.repoPath}
                      >
                        {shortenPath(proj.repoPath)}
                      </div>
                    </div>
                    {isPicked ? (
                      <span
                        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full"
                        style={{ background: 'var(--th-kiro)', color: '#fff' }}
                      >
                        <Check className="size-3" strokeWidth={2.8} />
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Step 2: Task Mode, Short Name & Prompt */}
          <section className="th-surface-card flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13.5px] font-semibold">2. 选择协作模式并描述需求</div>
              <input
                type="text"
                value={shortName}
                disabled={creating}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="会话短名（选填，如：检索优化）"
                className="w-[210px] rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-default)',
                  color: 'var(--th-text-primary)'
                }}
              />
            </div>

            <TeamHubFastLanePanel
              lane={lane}
              directAgent={directAgent}
              onChangeLane={setLane}
              onChangeDirectAgent={setDirectAgent}
              refreshSignal={directRefresh}
            />

            {lane === 'team' ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {TASK_MODES.map((m) => {
                  const on = taskMode === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={creating}
                      onClick={() => setTaskMode(m.id)}
                      className="flex flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left transition-all"
                      style={{
                        background: on ? 'var(--th-kiro-bg)' : 'var(--th-bg-subtle)',
                        borderColor: on ? 'var(--th-kiro)' : 'var(--th-border-hairline)'
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        {m.id === 'quick' ? (
                          <Zap className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
                        ) : m.id === 'readonly' ? (
                          <SearchCode className="size-3.5" style={{ color: 'var(--th-codex)' }} />
                        ) : (
                          <Sparkles className="size-3.5" style={{ color: 'var(--th-agy)' }} />
                        )}
                        <span>{m.title}</span>
                      </span>
                      <span className="text-[10.8px]" style={{ color: 'var(--th-text-muted)' }}>
                        {m.desc}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}

            <textarea
              value={prompt}
              disabled={creating}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (isImeOwnedKeyboardEvent(e)) {
                  return
                }
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void handleSubmit()
                }
              }}
              rows={6}
              placeholder={
                activeProject
                  ? `说明要在「${activeProject.name}」中解决的问题、期望结果或约束条件（⌘ + Enter 立即新开会话派发）...`
                  : '说明你要解决的问题、期望结果或约束条件（⌘ + Enter 立即派发）...'
              }
              className="scrollbar-sleek w-full resize-y overflow-y-auto rounded-xl border px-3.5 py-3 text-[13.5px] leading-relaxed focus:outline-none"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-default)',
                color: 'var(--th-text-primary)'
              }}
            />

            <TeamHubModelPreviewBar
              activeRulesCount={activeRulesCount}
              disabled={creating || directBusy}
            />

            {lastError ? (
              <div
                className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
                style={{
                  background: 'var(--th-alert-bg)',
                  borderColor: 'rgba(225, 29, 72, 0.35)',
                  color: 'var(--th-alert)'
                }}
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">{lastError}</div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11.8px]" style={{ color: 'var(--th-text-muted)' }}>
                {creating
                  ? `正在为「${activeProject?.name || '目标项目'}」打开新 Kiro 终端并建立独立 Run（约需 8–20 秒）...`
                  : `派发目标：${activeProject?.name || '未选择'} · 钢铁侠 Kiro 全新会话`}
              </div>
              <button
                type="submit"
                disabled={creating || directBusy || !prompt.trim() || !resolvedRepoPath}
                className="th-btn-primary !h-9 !px-4 !text-[13px]"
              >
                {creating || directBusy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>{lane === 'direct' ? '正在直连启动...' : '正在新开 Kiro 会话...'}</span>
                  </>
                ) : lane === 'direct' ? (
                  <>
                    <Zap className="size-4" />
                    <span>跳过 Kiro，直连启动 {directAgent}</span>
                  </>
                ) : (
                  <>
                    <Rocket className="size-4" />
                    <span>开启新 Kiro 会话并派发任务</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </form>
      </div>
    </main>
  )
}
