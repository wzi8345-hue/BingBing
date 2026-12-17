import React, { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  GitMerge,
  Loader2,
  Lock,
  Trash2
} from 'lucide-react'
import type { TeamHubBranchWorktreeItem } from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubBranchRowProps = {
  item: TeamHubBranchWorktreeItem
  baseBranch: string
  baseDirtyCount: number
  checked: boolean
  busyKey: string | null
  onToggleCheck: (path: string) => void
  onMerge: (branch: string) => void
  onSafeRemove: (item: TeamHubBranchWorktreeItem) => void
  onRequestForceRemove: (item: TeamHubBranchWorktreeItem) => void
}

function renderStatusPill(item: TeamHubBranchWorktreeItem, baseBranch: string): React.JSX.Element {
  if (item.status === 'active') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
        style={{ background: 'var(--th-agy-bg)', color: 'var(--th-agy)' }}
      >
        <Lock className="size-3" />
        <span>活跃占用 · {item.activeReason || '运行中'}</span>
      </span>
    )
  }
  if (item.status === 'unmerged') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
        style={{ background: 'var(--th-alert-bg)', color: 'var(--th-alert)' }}
      >
        <AlertTriangle className="size-3" />
        <span>
          未合入 {baseBranch} · +{item.unappliedCount} 提交
        </span>
      </span>
    )
  }
  if (item.status === 'dirty') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
        style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
      >
        <AlertTriangle className="size-3" />
        <span>未提交改动 · {item.dirtyCount} 文件</span>
      </span>
    )
  }
  if (item.status === 'merged' || item.status === 'squash-merged') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold"
        style={{ background: 'var(--th-cursor-bg)', color: 'var(--th-cursor)' }}
      >
        <CheckCircle2 className="size-3" />
        <span>
          {item.taskMerged
            ? `任务已由主控合入 ${baseBranch}${item.taskMergedSha ? ` (${item.taskMergedSha})` : ''}`
            : item.status === 'squash-merged'
              ? `已等价合入 ${baseBranch} (Squash)`
              : `已合入 ${baseBranch}`}
        </span>
      </span>
    )
  }
  if (item.status === 'prunable') {
    return (
      <span
        className="rounded px-2 py-0.5 text-[11px] font-medium"
        style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-muted)' }}
      >
        失效幽灵目录 (prunable)
      </span>
    )
  }
  return (
    <span
      className="rounded px-2 py-0.5 text-[11px] font-medium"
      style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-secondary)' }}
    >
      游离 HEAD（无分支）
    </span>
  )
}

export function TeamHubBranchRow({
  item,
  baseBranch,
  baseDirtyCount,
  checked,
  busyKey,
  onToggleCheck,
  onMerge,
  onSafeRemove,
  onRequestForceRemove
}: TeamHubBranchRowProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const anyBusy = Boolean(busyKey)
  const isMerging = Boolean(item.branch && busyKey === `merge:${item.branch}`)
  const isRemoving = busyKey === item.path
  const hasDetail =
    item.recentCommits.length > 0 || item.dirtyFiles.length > 0 || item.changedFiles.length > 0
  const borderLeftColor =
    item.status === 'unmerged'
      ? 'var(--th-alert)'
      : item.status === 'dirty'
        ? 'var(--th-kiro)'
        : item.status === 'active'
          ? 'var(--th-agy)'
          : item.status === 'merged' || item.status === 'squash-merged'
            ? 'var(--th-cursor)'
            : 'var(--th-border-default)'

  return (
    <div
      className="rounded-xl border transition-colors"
      style={{
        background: 'var(--th-bg-panel)',
        borderColor: 'var(--th-border-hairline)',
        borderLeft: `3px solid ${borderLeftColor}`
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
        {/* Left: Checkbox + Identity + Status Pills */}
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <input
            type="checkbox"
            checked={checked}
            disabled={!item.canSafeRemove || anyBusy}
            onChange={() => onToggleCheck(item.path)}
            title={
              item.canSafeRemove
                ? '勾选用于批量清理'
                : '仅已合入且无未提交改动的安全 worktree 支持批量勾选'
            }
            className="mt-1 size-3.5 shrink-0 cursor-pointer accent-emerald-500 disabled:cursor-not-allowed disabled:opacity-35"
          />

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="truncate text-[13px]">{item.displayName}</strong>
              {renderStatusPill(item, baseBranch)}
              {item.status === 'unmerged' && item.dirtyCount > 0 ? (
                <span
                  className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                  style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
                >
                  +{item.dirtyCount} 未提交文件
                </span>
              ) : null}
              {item.isExternalWorktree ? (
                <span
                  className="th-mono rounded border px-1.5 py-0.5 text-[10px]"
                  style={{
                    borderColor: 'var(--th-border-hairline)',
                    color: 'var(--th-text-muted)'
                  }}
                >
                  外部独立分支
                </span>
              ) : item.orcaManaged ? (
                <span
                  className="th-mono rounded border px-1.5 py-0.5 text-[10px]"
                  style={{
                    borderColor: 'var(--th-border-hairline)',
                    color: 'var(--th-text-muted)'
                  }}
                >
                  Orca 托管
                </span>
              ) : null}
            </div>

            <div
              className="th-mono flex flex-wrap items-center gap-2 text-[11px]"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--th-text-secondary)' }}
              >
                <GitBranch className="size-3" />
                <span>{item.branch || `(detached @ ${item.headSha})`}</span>
              </span>
              {item.behindCount > 0 ? (
                <span>
                  落后 {baseBranch} {item.behindCount}
                </span>
              ) : null}
              {item.changedFilesCount > 0 ? <span>改动 {item.changedFilesCount} 文件</span> : null}
              <span className="truncate max-w-[340px]" title={item.path}>
                {item.path}
              </span>
            </div>

            {item.recentCommits[0] ? (
              <div className="truncate text-[11.8px]" style={{ color: 'var(--th-text-secondary)' }}>
                最新提交：<span className="th-mono">{item.recentCommits[0].sha}</span>{' '}
                {item.recentCommits[0].subject}（{item.recentCommits[0].relativeTime}）
              </div>
            ) : null}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {hasDetail ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="th-btn-tool !h-7 !px-2 !text-[11.5px]"
            >
              {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
              <span>明细</span>
            </button>
          ) : null}

          {item.canSafeMerge && item.branch ? (
            <button
              type="button"
              disabled={anyBusy}
              onClick={() => onMerge(item.branch || '')}
              className="th-btn-primary !h-7 !px-2.5 !text-[11.5px]"
              title={
                baseDirtyCount > 0
                  ? `本地 ${baseBranch} 有 ${baseDirtyCount} 处未提交改动，点击后将做安全提示`
                  : `先内存预检冲突，无冲突则 --no-ff 安全合入本地 ${baseBranch}`
              }
            >
              {isMerging ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <GitMerge className="size-3" />
              )}
              <span>预检并合入 {baseBranch}</span>
            </button>
          ) : null}

          {item.canSafeRemove ? (
            <button
              type="button"
              disabled={anyBusy}
              onClick={() => onSafeRemove(item)}
              className="th-btn-tool !h-7 !px-2.5 !text-[11.5px]"
              style={{ borderColor: 'var(--th-cursor)', color: 'var(--th-cursor)' }}
            >
              {isRemoving ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              <span>{item.branch ? '下掉并删分支' : '下掉 worktree'}</span>
            </button>
          ) : !item.isActiveLocked && item.status !== 'prunable' ? (
            <button
              type="button"
              disabled={anyBusy}
              onClick={() => onRequestForceRemove(item)}
              className="th-btn-tool !h-7 !px-2.5 !text-[11.5px]"
              style={{ color: 'var(--th-alert)' }}
            >
              {isRemoving ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              <span>强行下掉</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Expandable Commits & Files Detail */}
      {expanded && hasDetail ? (
        <div
          className="flex flex-col gap-2.5 border-t px-4 py-3 text-xs"
          style={{
            background: 'var(--th-bg-subtle)',
            borderColor: 'var(--th-border-hairline)'
          }}
        >
          {item.recentCommits.length > 0 ? (
            <div className="flex flex-col gap-1">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--th-alert)' }}>
                领先 {baseBranch} 的提交（最多展示最近 8 条）：
              </div>
              {item.recentCommits.map((c) => (
                <div key={c.sha} className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="truncate">
                    <span className="th-mono font-semibold" style={{ color: 'var(--th-kiro)' }}>
                      {c.sha}
                    </span>{' '}
                    {c.subject}
                  </span>
                  <span
                    className="th-mono shrink-0 text-[10.5px]"
                    style={{ color: 'var(--th-text-muted)' }}
                  >
                    {c.author} · {c.relativeTime}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {item.changedFiles.length > 0 ? (
            <div className="flex flex-col gap-1">
              <div
                className="text-[11px] font-semibold"
                style={{ color: 'var(--th-text-secondary)' }}
              >
                相对 {baseBranch} 的改动文件（共 {item.changedFilesCount} 个）：
              </div>
              <div className="th-mono flex flex-wrap gap-1.5 text-[10.8px]">
                {item.changedFiles.map((f) => (
                  <span
                    key={f}
                    className="rounded border px-1.5 py-0.5"
                    style={{
                      background: 'var(--th-bg-elevated)',
                      borderColor: 'var(--th-border-hairline)'
                    }}
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {item.dirtyFiles.length > 0 ? (
            <div className="flex flex-col gap-1">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--th-kiro)' }}>
                工作区未提交文件（共 {item.dirtyCount} 个）：
              </div>
              <div
                className="th-mono flex flex-col gap-0.5 text-[11px]"
                style={{ color: 'var(--th-text-secondary)' }}
              >
                {item.dirtyFiles.map((f, i) => (
                  <div key={`${i}-${f}`}>{f}</div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
