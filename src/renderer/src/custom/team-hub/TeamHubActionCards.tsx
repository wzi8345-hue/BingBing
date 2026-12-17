import React from 'react'
import { CheckCircle2, FileCheck2, GitBranch, GitMerge, Loader2, RotateCcw } from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubBranchWorktreeItem,
  TeamHubPlanDocument,
  TeamHubTaskCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubMarkdownView } from './TeamHubMarkdownView'
import { useTeamHubBranchesStore } from './use-team-hub-branches-store'
import type { TeamHubInspectorTab } from './use-team-hub-store'

type TeamHubActionCardsProps = {
  currentTask: TeamHubTaskCard | undefined
  deliverableDocs: TeamHubPlanDocument[]
  kiroRunning: boolean
  cliBusy: boolean
  onInspectAgent: (agent: TeamHubAgentId, tab?: TeamHubInspectorTab, docName?: string) => void
  onSubmitLine: (line: string) => Promise<void>
}

function summarizeMarkdownPreview(content: string, maxLines = 10): string {
  const lines = content
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .slice(0, maxLines)
  return lines.join('\n')
}

export function TeamHubActionCards({
  currentTask,
  deliverableDocs,
  kiroRunning,
  cliBusy,
  onInspectAgent,
  onSubmitLine
}: TeamHubActionCardsProps): React.JSX.Element | null {
  const branchOverview = useTeamHubBranchesStore((s) => s.overview)
  const branchBusyKey = useTeamHubBranchesStore((s) => s.busyKey)

  const planDoc =
    deliverableDocs.find(
      (d) => d.name.includes('-plan') && !d.name.endsWith('-kiro-plan-check.md')
    ) ?? deliverableDocs.find((d) => d.name.includes('-diagnosis'))
  const taskStatus = (currentTask?.status || '').toLowerCase()
  const isFinished =
    taskStatus === 'succeeded' ||
    taskStatus === 'done' ||
    taskStatus === 'completed' ||
    taskStatus === 'merged'
  const showPlanReviewCard = Boolean(planDoc && !isFinished && !kiroRunning)

  const allItems = branchOverview?.items ?? []
  const currentTaskId = currentTask?.id || ''
  const currentTaskAlreadyMerged = Boolean(
    currentTaskId && allItems.some((item) => item.taskId === currentTaskId && item.taskMerged)
  )
  const teamUnmerged = allItems.filter(
    (item) =>
      !item.isExternalWorktree &&
      !item.taskMerged &&
      item.status === 'unmerged' &&
      item.canSafeMerge &&
      Boolean(item.branch)
  )
  const taskScopedUnmerged = currentTaskId
    ? teamUnmerged.filter((item) => item.taskId === currentTaskId)
    : teamUnmerged
  const unmergedBranches: TeamHubBranchWorktreeItem[] =
    currentTaskAlreadyMerged || isFinished
      ? []
      : (taskScopedUnmerged.length > 0
          ? taskScopedUnmerged
          : currentTaskId
            ? []
            : teamUnmerged
        ).slice(0, 3)

  if (!showPlanReviewCard && unmergedBranches.length === 0) {
    return null
  }

  const handleMergeAndClean = async (item: TeamHubBranchWorktreeItem): Promise<void> => {
    if (!item.branch) {
      return
    }
    const store = useTeamHubBranchesStore.getState()
    const mergeRes = await store.mergeBranch(item.branch)
    if (mergeRes?.ok && !item.isActiveLocked && item.dirtyCount === 0) {
      await store.removeWorktree(item, { deleteBranch: true, force: false })
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {showPlanReviewCard && planDoc ? (
        <div
          className="rounded-xl border p-3.5"
          style={{
            background: 'var(--th-bg-elevated)',
            borderColor: 'rgba(217, 119, 6, 0.35)',
            boxShadow: 'var(--th-shadow-sm)'
          }}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
              <FileCheck2 className="size-4" style={{ color: 'var(--th-kiro)' }} />
              <span>方案评审卡 · {planDoc.tag}</span>
            </div>
            <button
              type="button"
              onClick={() => onInspectAgent('kiro', 'plans', planDoc.name)}
              className="th-btn-tool !h-6 !px-2 !text-[11px]"
            >
              展开全文阅读 →
            </button>
          </div>

          <div
            className="mb-3 max-h-[180px] overflow-hidden rounded-lg border p-2.5"
            style={{
              background: 'var(--th-bg-panel)',
              borderColor: 'var(--th-border-hairline)'
            }}
          >
            <TeamHubMarkdownView content={summarizeMarkdownPreview(planDoc.content, 9)} compact />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={cliBusy}
              onClick={() => void onSubmitLine('--start-stage exec')}
              className="th-btn-primary"
            >
              <CheckCircle2 className="size-3.5" />
              <span>批准并交雷神执行</span>
            </button>
            <button
              type="button"
              disabled={cliBusy}
              onClick={() => void onSubmitLine('--start-stage plan')}
              className="th-btn-tool"
            >
              <RotateCcw className="size-3.5" />
              <span>退回美队修改方案</span>
            </button>
          </div>
        </div>
      ) : null}

      {unmergedBranches.length > 0 ? (
        <div
          className="rounded-xl border p-3.5"
          style={{
            background: 'var(--th-bg-elevated)',
            borderColor: 'rgba(16, 185, 129, 0.35)',
            boxShadow: 'var(--th-shadow-sm)'
          }}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
              <GitMerge className="size-4" style={{ color: 'var(--th-cursor)' }} />
              <span>
                交付验收 · {branchOverview?.repoName} 有 {unmergedBranches.length} 个未合入本地{' '}
                {branchOverview?.baseBranch || 'main'} 的分支
              </span>
            </div>
            <button
              type="button"
              onClick={() => useTeamHubBranchesStore.getState().openModal()}
              className="th-btn-tool !h-6 !px-2 !text-[11px]"
            >
              <GitBranch className="size-3" />
              <span>打开全部分支</span>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {unmergedBranches.map((item) => {
              const busy = branchBusyKey === `merge:${item.branch}` || branchBusyKey === item.path
              return (
                <div
                  key={item.path}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                  style={{
                    background: 'var(--th-bg-panel)',
                    borderColor: 'var(--th-border-hairline)'
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <strong className="truncate">{item.branch}</strong>
                      <span
                        className="th-mono shrink-0 rounded px-1.5 py-0.5 text-[10.5px]"
                        style={{ background: 'var(--th-alert-bg)', color: 'var(--th-alert)' }}
                      >
                        +{item.unappliedCount} 提交 · {item.changedFilesCount} 文件
                      </span>
                    </div>
                    {item.recentCommits[0] ? (
                      <div
                        className="mt-0.5 truncate text-[11px]"
                        style={{ color: 'var(--th-text-muted)' }}
                      >
                        {item.recentCommits[0].subject}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(branchBusyKey)}
                    onClick={() => void handleMergeAndClean(item)}
                    className="th-btn-primary !h-7 !px-2.5 !text-[11.5px]"
                  >
                    {busy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <GitMerge className="size-3.5" />
                    )}
                    <span>
                      {item.isActiveLocked || item.dirtyCount > 0
                        ? `合入 ${branchOverview?.baseBranch || 'main'}`
                        : `合入 ${branchOverview?.baseBranch || 'main'} 并清理`}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
