import React from 'react'
import { AlertTriangle } from 'lucide-react'
import type { TeamHubBranchWorktreeItem } from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubBranchConfirmOverlaysProps = {
  baseBranch: string
  batchConfirmOpen: boolean
  batchCount: number
  forceConfirmItem: TeamHubBranchWorktreeItem | null
  onCancelBatch: () => void
  onConfirmBatch: () => void
  onCancelForce: () => void
  onConfirmForce: (item: TeamHubBranchWorktreeItem, deleteBranch: boolean) => void
}

export function TeamHubBranchConfirmOverlays({
  baseBranch,
  batchConfirmOpen,
  batchCount,
  forceConfirmItem,
  onCancelBatch,
  onConfirmBatch,
  onCancelForce,
  onConfirmForce
}: TeamHubBranchConfirmOverlaysProps): React.JSX.Element | null {
  if (!batchConfirmOpen && !forceConfirmItem) {
    return null
  }

  return (
    <>
      {batchConfirmOpen ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div
            className="flex w-full max-w-md flex-col gap-3 rounded-xl border p-4 text-xs"
            style={{ background: 'var(--th-bg-elevated)', borderColor: 'var(--th-border-default)' }}
          >
            <div className="text-sm font-semibold">
              确认批量下掉 {batchCount} 个已合入 Worktree？
            </div>
            <p className="leading-relaxed" style={{ color: 'var(--th-text-secondary)' }}>
              所有待清理项均已验证 <strong>0 未合入提交</strong> 且 <strong>工作区干净</strong>
              ，活跃运行中的 Agent 已被自动排除。清理后会同步移除 Orca
              侧栏条目、磁盘目录与对应本地分支。
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onCancelBatch} className="th-btn-tool">
                取消
              </button>
              <button type="button" onClick={onConfirmBatch} className="th-btn-primary">
                确认批量下掉 ({batchCount})
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {forceConfirmItem ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div
            className="flex w-full max-w-lg flex-col gap-3 rounded-xl border p-4 text-xs"
            style={{ background: 'var(--th-bg-elevated)', borderColor: 'rgba(225, 29, 72, 0.5)' }}
          >
            <div
              className="inline-flex items-center gap-2 text-sm font-semibold"
              style={{ color: 'var(--th-alert)' }}
            >
              <AlertTriangle className="size-4" />
              <span>高危操作确认：强制下掉未合入 / 有未提交改动的 Worktree</span>
            </div>
            <div className="leading-relaxed" style={{ color: 'var(--th-text-secondary)' }}>
              目标：<strong>{forceConfirmItem.displayName}</strong>（
              <span className="th-mono">{forceConfirmItem.branch || forceConfirmItem.headSha}</span>
              ）
              <br />
              {forceConfirmItem.unappliedCount > 0 ? (
                <>
                  • 仍有{' '}
                  <strong style={{ color: 'var(--th-alert)' }}>
                    +{forceConfirmItem.unappliedCount} 个提交
                  </strong>{' '}
                  未合入本地 {baseBranch}；
                  <br />
                </>
              ) : null}
              {forceConfirmItem.dirtyCount > 0 ? (
                <>
                  • 工作区有{' '}
                  <strong style={{ color: 'var(--th-kiro)' }}>
                    {forceConfirmItem.dirtyCount} 个未提交文件
                  </strong>
                  ，移除目录后会永久丢失。
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" onClick={onCancelForce} className="th-btn-tool">
                取消
              </button>
              {forceConfirmItem.branch ? (
                <button
                  type="button"
                  onClick={() => onConfirmForce(forceConfirmItem, false)}
                  className="th-btn-tool"
                >
                  仅删目录（保留分支）
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onConfirmForce(forceConfirmItem, true)}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
              >
                确认永久丢弃并下掉
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
