import React from 'react'
import { AlertTriangle, CheckCircle2, Loader2, Search, Sparkles, Trash2, X } from 'lucide-react'
import type {
  TeamHubBranchActionResult,
  TeamHubBranchCounts
} from '../../../../shared/custom/team-hub/team-hub-types'
import type { TeamHubBranchFilter } from './use-team-hub-branches-store'

type TeamHubBranchToolbarProps = {
  baseBranch: string
  counts: TeamHubBranchCounts
  activeFilter: TeamHubBranchFilter
  searchQuery: string
  busyKey: string | null
  safeVisibleCount: number
  allVisibleSafeChecked: boolean
  selectedCount: number
  allSafeMergedCount: number
  batchTargetCount: number
  lastAction: TeamHubBranchActionResult | null
  onSetFilter: (filter: TeamHubBranchFilter) => void
  onSearchChange: (q: string) => void
  onToggleSelectAllVisible: () => void
  onPruneStale: () => void
  onOpenBatchConfirm: () => void
  onClearActionBanner: () => void
}

export function TeamHubBranchToolbar({
  baseBranch,
  counts,
  activeFilter,
  searchQuery,
  busyKey,
  safeVisibleCount,
  allVisibleSafeChecked,
  selectedCount,
  allSafeMergedCount,
  batchTargetCount,
  lastAction,
  onSetFilter,
  onSearchChange,
  onToggleSelectAllVisible,
  onPruneStale,
  onOpenBatchConfirm,
  onClearActionBanner
}: TeamHubBranchToolbarProps): React.JSX.Element {
  const filterTabs: { id: TeamHubBranchFilter; label: string; count: number; accent?: string }[] = [
    { id: 'all', label: '全部 Worktree', count: counts.total },
    {
      id: 'unmerged',
      label: `未合入 ${baseBranch}`,
      count: counts.unmerged,
      accent: 'var(--th-alert)'
    },
    { id: 'dirty', label: '有未提交改动', count: counts.dirty, accent: 'var(--th-kiro)' },
    { id: 'merged', label: '已合入可安全下掉', count: counts.merged, accent: 'var(--th-cursor)' },
    { id: 'prunable', label: '幽灵 / 游离', count: counts.prunable + counts.detached }
  ]

  return (
    <div
      className="flex flex-col gap-2.5 border-b px-5 py-3"
      style={{ borderColor: 'var(--th-border-hairline)' }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {filterTabs.map((tab) => {
          const active = activeFilter === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSetFilter(tab.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={
                active
                  ? {
                      background: 'var(--th-bg-subtle)',
                      borderColor: tab.accent || 'var(--th-text-primary)',
                      color: tab.accent || 'var(--th-text-primary)'
                    }
                  : {
                      background: 'transparent',
                      borderColor: 'var(--th-border-hairline)',
                      color: 'var(--th-text-secondary)'
                    }
              }
            >
              <span>{tab.label}</span>
              <span
                className="th-mono rounded-full px-1.5 py-0.2 text-[10.5px] font-bold"
                style={{
                  background: 'var(--th-bg-subtle)',
                  color: tab.count > 0 && tab.accent ? tab.accent : 'var(--th-text-muted)'
                }}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-[240px] flex-1 items-center gap-2">
          <div
            className="flex max-w-sm flex-1 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
            style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
          >
            <Search className="size-3.5 shrink-0" style={{ color: 'var(--th-text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="搜索 Agent 名称 / 分支名 / 路径..."
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--th-text-primary)' }}
            />
          </div>

          {safeVisibleCount > 0 ? (
            <label
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs"
              style={{ color: 'var(--th-text-secondary)' }}
            >
              <input
                type="checkbox"
                checked={allVisibleSafeChecked}
                disabled={Boolean(busyKey)}
                onChange={onToggleSelectAllVisible}
                className="size-3.5 accent-emerald-500"
              />
              <span>全选当前可安全下掉 ({safeVisibleCount})</span>
            </label>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {counts.prunable > 0 ? (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={onPruneStale}
              className="th-btn-tool"
            >
              {busyKey === 'prune' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              <span>清理失效幽灵 ({counts.prunable})</span>
            </button>
          ) : null}

          {batchTargetCount > 0 ? (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={onOpenBatchConfirm}
              className="th-btn-primary"
            >
              {busyKey === 'batch' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              <span>
                {selectedCount > 0
                  ? `批量下掉已勾选 (${selectedCount})`
                  : `一键清理全部已合入 (${allSafeMergedCount})`}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {lastAction ? (
        <div
          className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
          style={
            lastAction.ok
              ? {
                  background: 'var(--th-cursor-bg)',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  color: 'var(--th-cursor)'
                }
              : {
                  background: 'var(--th-alert-bg)',
                  borderColor: 'rgba(225, 29, 72, 0.35)',
                  color: 'var(--th-alert)'
                }
          }
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {lastAction.ok ? (
                <CheckCircle2 className="size-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="size-3.5 shrink-0" />
              )}
              <span>{lastAction.message}</span>
            </span>
            {lastAction.conflictFiles && lastAction.conflictFiles.length > 0 ? (
              <div className="th-mono text-[11px] opacity-90">
                冲突文件：{lastAction.conflictFiles.join(', ')}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClearActionBanner}
            className="shrink-0 opacity-75 hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  )
}
