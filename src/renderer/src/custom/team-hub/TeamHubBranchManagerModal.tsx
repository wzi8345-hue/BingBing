import React, { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, GitBranch, Loader2, RefreshCw, X } from 'lucide-react'
import type { TeamHubBranchWorktreeItem } from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubBranchConfirmOverlays } from './TeamHubBranchConfirmOverlays'
import { TeamHubBranchRow } from './TeamHubBranchRow'
import { TeamHubBranchToolbar } from './TeamHubBranchToolbar'
import { useTeamHubBranchesStore, type TeamHubBranchFilter } from './use-team-hub-branches-store'

function matchesFilter(item: TeamHubBranchWorktreeItem, filter: TeamHubBranchFilter): boolean {
  if (filter === 'all') {
    return true
  }
  if (filter === 'unmerged') {
    return !item.isExternalWorktree && (item.status === 'unmerged' || item.unappliedCount > 0)
  }
  if (filter === 'dirty') {
    return !item.isExternalWorktree && item.dirtyCount > 0
  }
  if (filter === 'merged') {
    return item.status === 'merged' || item.status === 'squash-merged'
  }
  return item.status === 'prunable' || item.status === 'detached'
}

export function TeamHubBranchManagerModal(): React.JSX.Element | null {
  const modalOpen = useTeamHubBranchesStore((s) => s.modalOpen)
  const overview = useTeamHubBranchesStore((s) => s.overview)
  const loading = useTeamHubBranchesStore((s) => s.loading)
  const busyKey = useTeamHubBranchesStore((s) => s.busyKey)
  const activeFilter = useTeamHubBranchesStore((s) => s.activeFilter)
  const searchQuery = useTeamHubBranchesStore((s) => s.searchQuery)
  const selectedPaths = useTeamHubBranchesStore((s) => s.selectedPaths)
  const lastAction = useTeamHubBranchesStore((s) => s.lastAction)
  const {
    closeModal,
    setFilter,
    setSearchQuery,
    toggleSelectPath,
    setSelectedPaths,
    clearActionBanner,
    refresh,
    mergeBranch,
    removeWorktree,
    batchRemove,
    pruneStale
  } = useTeamHubBranchesStore.getState()

  const [forceConfirmItem, setForceConfirmItem] = useState<TeamHubBranchWorktreeItem | null>(null)
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)

  const visibleItems = useMemo(() => {
    const items = overview?.items ?? []
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (!matchesFilter(item, activeFilter)) {
        return false
      }
      if (!q) {
        return true
      }
      return (
        item.displayName.toLowerCase().includes(q) ||
        (item.branch || '').toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q)
      )
    })
  }, [overview, activeFilter, searchQuery])

  const safeVisibleItems = useMemo(
    () => visibleItems.filter((i) => i.canSafeRemove),
    [visibleItems]
  )
  const allSafeMergedItems = useMemo(
    () =>
      (overview?.items ?? []).filter(
        (i) => i.canSafeRemove && (i.status === 'merged' || i.status === 'squash-merged')
      ),
    [overview]
  )
  const selectedItems = useMemo(
    () => (overview?.items ?? []).filter((i) => selectedPaths.includes(i.path) && i.canSafeRemove),
    [overview, selectedPaths]
  )

  if (!modalOpen) {
    return null
  }

  const counts = overview?.counts ?? {
    total: 0,
    unmerged: 0,
    dirty: 0,
    merged: 0,
    prunable: 0,
    detached: 0,
    active: 0
  }
  const baseBranch = overview?.baseBranch || 'main'
  const allVisibleSafeChecked =
    safeVisibleItems.length > 0 && safeVisibleItems.every((i) => selectedPaths.includes(i.path))
  const batchTargetItems = selectedItems.length > 0 ? selectedItems : allSafeMergedItems

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="分支与 Worktree 管理"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyKey) {
          closeModal()
        }
      }}
    >
      <div
        className="relative flex h-[min(86vh,800px)] w-[min(1120px,95vw)] flex-col overflow-hidden rounded-2xl border"
        style={{
          background: 'var(--th-bg-elevated)',
          borderColor: 'var(--th-border-default)',
          boxShadow: '0 28px 80px -18px rgba(0, 0, 0, 0.72)'
        }}
      >
        {/* Top Modal Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--th-border-hairline)', background: 'var(--th-bg-panel)' }}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
              <GitBranch className="size-4" style={{ color: 'var(--th-kiro)' }} />
              <span>分支与 Worktree 管理</span>
            </span>

            {overview?.repos && overview.repos.length > 0 ? (
              <select
                value={overview.repoPath}
                disabled={loading || Boolean(busyKey)}
                onChange={(e) => void refresh(e.target.value)}
                className="rounded-lg border px-2.5 py-1 text-xs font-medium focus:outline-none"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-default)',
                  color: 'var(--th-text-primary)'
                }}
              >
                {overview.repos.map((r) => (
                  <option key={r.path} value={r.path}>
                    {r.name} ({r.baseBranch}){r.isTeamRepo ? ' · 当前 Team 主仓' : ''}
                  </option>
                ))}
              </select>
            ) : null}

            {overview?.baseHeadSha ? (
              <span
                className="th-mono rounded-md border px-2 py-0.5 text-[11px]"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-hairline)',
                  color: 'var(--th-text-secondary)'
                }}
              >
                主分支 {baseBranch} @ {overview.baseHeadSha}
              </span>
            ) : null}

            {overview && overview.baseDirtyCount > 0 ? (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
                title={overview.baseDirtyFiles.join('\n')}
              >
                <AlertTriangle className="size-3" />
                <span>主目录有 {overview.baseDirtyCount} 处未提交改动</span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {overview ? (
              <span
                className="th-mono hidden text-[11px] sm:inline"
                style={{ color: 'var(--th-text-muted)' }}
              >
                {overview.scannedAt} · {overview.scanMs}ms
              </span>
            ) : null}
            <button
              type="button"
              disabled={loading || Boolean(busyKey)}
              onClick={() => void refresh()}
              className="th-btn-tool"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>重新扫描</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={closeModal}
              className="th-btn-tool !px-2"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        <TeamHubBranchToolbar
          baseBranch={baseBranch}
          counts={counts}
          activeFilter={activeFilter}
          searchQuery={searchQuery}
          busyKey={busyKey}
          safeVisibleCount={safeVisibleItems.length}
          allVisibleSafeChecked={allVisibleSafeChecked}
          selectedCount={selectedItems.length}
          allSafeMergedCount={allSafeMergedItems.length}
          batchTargetCount={batchTargetItems.length}
          lastAction={lastAction}
          onSetFilter={setFilter}
          onSearchChange={setSearchQuery}
          onToggleSelectAllVisible={() =>
            setSelectedPaths(allVisibleSafeChecked ? [] : safeVisibleItems.map((i) => i.path))
          }
          onPruneStale={() => void pruneStale()}
          onOpenBatchConfirm={() => setBatchConfirmOpen(true)}
          onClearActionBanner={clearActionBanner}
        />

        {/* Scrollable Worktree List */}
        <div className="scrollbar-sleek flex flex-1 flex-col gap-2 overflow-y-auto px-5 py-3.5">
          {loading && !overview ? (
            <div
              className="flex items-center justify-center gap-2 py-16 text-xs"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <Loader2 className="size-4 animate-spin" style={{ color: 'var(--th-kiro)' }} />
              <span>正在并发扫描全部 worktree 与本地主分支合入状态...</span>
            </div>
          ) : visibleItems.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center gap-1.5 py-16 text-xs"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <CheckCircle2 className="size-5" style={{ color: 'var(--th-cursor)' }} />
              <span>当前筛选条件下没有 worktree 分支记录。</span>
            </div>
          ) : (
            visibleItems.map((item) => (
              <TeamHubBranchRow
                key={item.path}
                item={item}
                baseBranch={baseBranch}
                baseDirtyCount={overview?.baseDirtyCount ?? 0}
                checked={selectedPaths.includes(item.path)}
                busyKey={busyKey}
                onToggleCheck={toggleSelectPath}
                onMerge={(branch) => void mergeBranch(branch)}
                onSafeRemove={(target) =>
                  void removeWorktree(target, { deleteBranch: true, force: false })
                }
                onRequestForceRemove={(target) => setForceConfirmItem(target)}
              />
            ))
          )}
        </div>

        <TeamHubBranchConfirmOverlays
          baseBranch={baseBranch}
          batchConfirmOpen={batchConfirmOpen}
          batchCount={batchTargetItems.length}
          forceConfirmItem={forceConfirmItem}
          onCancelBatch={() => setBatchConfirmOpen(false)}
          onConfirmBatch={() => {
            setBatchConfirmOpen(false)
            void batchRemove(batchTargetItems, true)
          }}
          onCancelForce={() => setForceConfirmItem(null)}
          onConfirmForce={(target, deleteBranch) => {
            setForceConfirmItem(null)
            void removeWorktree(target, { deleteBranch, force: true })
          }}
        />
      </div>
    </div>
  )
}
