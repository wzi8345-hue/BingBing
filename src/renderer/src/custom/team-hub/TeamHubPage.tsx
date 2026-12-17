import React, { useEffect, useState } from 'react'
import {
  ArrowRightLeft,
  Bell,
  GitBranch,
  GitCompareArrows,
  Play,
  RefreshCw,
  SlidersHorizontal
} from 'lucide-react'
import { TeamHubBranchManagerModal } from './TeamHubBranchManagerModal'
import { TeamHubCockpitPane } from './TeamHubCockpitPane'
import { TeamHubFrameworkSyncModal } from './TeamHubFrameworkSyncModal'
import { TeamHubInspectorPane } from './TeamHubInspectorPane'
import { TeamHubProjectSwitcher } from './TeamHubProjectSwitcher'
import { TeamHubSlideDrawer } from './TeamHubSlideDrawer'
import { TeamHubTakeoverModal } from './TeamHubTakeoverModal'
import { TeamHubTaskRail } from './TeamHubTaskRail'
import { TeamHubTechBackdrop } from './TeamHubTechBackdrop'
import { useTeamHubBranchesStore } from './use-team-hub-branches-store'
import { useTeamHubModelsStore } from './use-team-hub-models-store'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'
import { useTeamHubSyncStore } from './use-team-hub-sync-store'
import { useTeamHubTakeoverStore } from './use-team-hub-takeover-store'
import { useUpstreamUpdateStore } from './use-upstream-update-store'
import './team-hub-styles.css'

const bingbingAvatarUrl = new URL('./bingbing-avatar.png', import.meta.url).href

export function TeamHubPage(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const feishu = useTeamHubStore((s) => s.feishu)
  const dismissedIds = useTeamHubStore((s) => s.dismissedIds)
  const loading = useTeamHubStore((s) => s.loading)
  const themeMode = useTeamHubStore((s) => s.themeMode)
  const taskRailOpen = useTeamHubStore((s) => s.taskRailOpen)
  const inspectorOpen = useTeamHubStore((s) => s.inspectorOpen)
  const inspectorFullscreen = useTeamHubStore((s) => s.inspectorFullscreen)
  const feedbackMessage = useTeamHubStore((s) => s.feedbackMessage)
  const setDrawerKind = useTeamHubStore((s) => s.setDrawerKind)
  const refreshAll = useTeamHubStore((s) => s.refreshAll)
  const ensureBoard = useTeamHubStore((s) => s.ensureBoard)
  const updateStatus = useUpstreamUpdateStore((s) => s.status)
  const hydrateModels = useTeamHubModelsStore((s) => s.hydrate)
  const branchOverview = useTeamHubBranchesStore((s) => s.overview)
  const openBranchModal = useTeamHubBranchesStore((s) => s.openModal)
  const refreshBranches = useTeamHubBranchesStore((s) => s.refresh)
  const hydrateProjects = useTeamHubProjectsStore((s) => s.hydrate)
  const syncOverview = useTeamHubSyncStore((s) => s.overview)
  const openSyncModal = useTeamHubSyncStore((s) => s.openModal)
  const refreshSync = useTeamHubSyncStore((s) => s.refresh)
  const [needsAppInstall, setNeedsAppInstall] = useState(false)

  useEffect(() => {
    void refreshAll()
    void hydrateModels(false)
    void refreshBranches()
    void hydrateProjects()
    void refreshSync()
    void window.api?.teamHub
      ?.getAppInstallParity()
      .then((p) => setNeedsAppInstall(Boolean(p?.needsInstall)))
      .catch(() => undefined)
  }, [refreshAll, hydrateModels, refreshBranches, hydrateProjects, refreshSync])

  const activeInterventions = (snapshot?.interventions ?? []).filter(
    (item) => !dismissedIds.includes(item.id)
  )
  const unmergedBranchCount = branchOverview?.counts.unmerged ?? 0
  const pendingSyncTargets = (syncOverview?.items ?? []).filter(
    (item) => (item.live.pendingSourceCount ?? 0) > 0
  ).length
  const feishuPending = feishu?.pendingApprovals.length ?? 0
  const inboxBadgeCount = activeInterventions.length + unmergedBranchCount + feishuPending
  const pairPaused = Boolean(
    snapshot?.budget?.pairPause.plan_coord || snapshot?.budget?.pairPause.exec_review
  )
  const hasOfficialUpdate = updateStatus?.phase === 'available' && Boolean(updateStatus?.latestTag)

  return (
    <div
      data-th-theme={themeMode}
      className="orca-team-hub relative flex h-full w-full flex-col overflow-hidden select-text"
      style={{ background: 'var(--th-bg-canvas)' }}
    >
      <TeamHubTechBackdrop />

      {/* Clean 46px Studio Command Bar */}
      <header className="th-studio-bar th-horizon-seam flex items-center justify-between gap-3 px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold tracking-tight">
            <img
              src={bingbingAvatarUrl}
              alt="饼饼"
              className="size-[23px] shrink-0 rounded-md border object-cover"
              style={{ borderColor: 'var(--th-border-default)' }}
            />
            <span className="whitespace-nowrap">饼饼 · Team Studio</span>
          </div>

          <TeamHubProjectSwitcher />

          {snapshot && !snapshot.connected ? (
            <button
              type="button"
              onClick={() => void ensureBoard()}
              className="th-btn-tool !h-6 !px-2 !text-[11px]"
              style={{ borderColor: 'var(--th-alert)', color: 'var(--th-alert)' }}
            >
              <Play className="size-3" />
              <span>连接编排服务</span>
            </button>
          ) : null}
        </div>

        {/* Center Live Feedback Banner */}
        <div className="hidden min-w-0 flex-1 justify-center md:flex">
          {feedbackMessage ? (
            <div
              className="truncate rounded-full border px-3 py-0.5 text-xs font-medium"
              style={{
                background: 'var(--th-bg-elevated)',
                borderColor: 'var(--th-border-default)',
                color: 'var(--th-text-primary)',
                boxShadow: 'var(--th-shadow-sm)'
              }}
            >
              {feedbackMessage}
            </div>
          ) : null}
        </div>

        {/* Focused 4-Control Right Toolbar */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerKind('inbox')}
            className="th-btn-tool"
            style={
              inboxBadgeCount > 0
                ? {
                    borderColor: 'var(--th-kiro)',
                    background: 'var(--th-kiro-bg)',
                    color: 'var(--th-kiro)'
                  }
                : undefined
            }
            title="聚合待拍板门控、未合入主分支与飞书机器人收件箱"
          >
            <Bell className="size-3.5" />
            <span>待我处理</span>
            {inboxBadgeCount > 0 ? (
              <span
                className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-bold"
                style={{ background: 'var(--th-kiro)', color: '#fff' }}
              >
                {inboxBadgeCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => useTeamHubTakeoverStore.getState().openModal()}
            className="th-btn-tool"
            title="从 Antigravity / Codex / Cursor / Kiro / Claude 等 26 家 Agent App 一键接管完整会话上下文"
          >
            <ArrowRightLeft className="size-3.5" style={{ color: 'var(--th-agy)' }} />
            <span>接管会话</span>
          </button>

          <button
            type="button"
            onClick={() => openSyncModal(null)}
            className="th-btn-tool"
            style={
              pendingSyncTargets > 0
                ? { borderColor: 'var(--th-kiro)', color: 'var(--th-kiro)' }
                : undefined
            }
            title="固定任务：一键同步本地 dev 与镜像工作树，并实时核对本地仓库路径与待同步提交"
          >
            <GitCompareArrows className="size-3.5" />
            <span>框架同步</span>
            {pendingSyncTargets > 0 ? (
              <span
                className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-bold"
                style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
              >
                {pendingSyncTargets} 待同步
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={openBranchModal}
            className="th-btn-tool"
            style={
              unmergedBranchCount > 0
                ? { borderColor: 'var(--th-alert)', color: 'var(--th-alert)' }
                : undefined
            }
            title="检查各 Agent Worktree 是否已合入本地主分支，并支持安全合入与清理下线"
          >
            <GitBranch className="size-3.5" />
            <span>分支管理</span>
            {unmergedBranchCount > 0 ? (
              <span
                className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-bold"
                style={{ background: 'var(--th-alert-bg)', color: 'var(--th-alert)' }}
              >
                {unmergedBranchCount} 未合
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setDrawerKind('models')}
            className="th-btn-tool"
            title="统一管理 4-Agent 模型、项目红线记忆、额度健康、官方更新与主题"
          >
            <SlidersHorizontal className="size-3.5" />
            <span>团队设置</span>
            {hasOfficialUpdate || pairPaused || needsAppInstall ? (
              <span
                className="size-2 rounded-full"
                style={{ background: pairPaused ? 'var(--th-alert)' : 'var(--th-kiro)' }}
              />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => void refreshAll()}
            className="th-btn-tool relative !px-2"
            title={
              snapshot?.streamConnected
                ? 'SSE 实时推送已连接（点击立即强制刷新）'
                : '立即同步最新编排快照'
            }
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            {snapshot?.streamConnected ? (
              <span
                className="absolute top-1 right-1 size-1.5 rounded-full"
                style={{ background: 'var(--th-cursor)' }}
              />
            ) : null}
          </button>
        </div>
      </header>

      {/* 3-Zone Studio Body */}
      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        {taskRailOpen && !inspectorFullscreen ? (
          <TeamHubTaskRail
            onNewTask={() => {
              useTeamHubStore.getState().openNewTaskDraft()
            }}
          />
        ) : null}

        {!inspectorFullscreen ? <TeamHubCockpitPane /> : null}

        {inspectorOpen ? <TeamHubInspectorPane /> : null}
      </div>

      <TeamHubSlideDrawer />
      <TeamHubBranchManagerModal />
      <TeamHubFrameworkSyncModal />
      <TeamHubTakeoverModal />
    </div>
  )
}

export default TeamHubPage
