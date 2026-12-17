import React, { useEffect, useState } from 'react'
import { BookmarkPlus, Clock, Loader2, Receipt } from 'lucide-react'
import type { TeamHubTaskReceipt } from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubStore } from './use-team-hub-store'

export function TeamHubReceiptsPanel(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const [receipts, setReceipts] = useState<TeamHubTaskReceipt[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setLoading(true)
    void window.api?.teamHub
      ?.listTaskReceipts()
      .then((res) => setReceipts(res || []))
      .finally(() => setLoading(false))
  }, [])

  const handleSaveCurrent = async (): Promise<void> => {
    const taskId = snapshot?.selectedTaskId || snapshot?.stateTaskId
    if (!taskId || !window.api?.teamHub || saving) {
      return
    }
    setSaving(true)
    try {
      const next = await window.api.teamHub.saveCurrentTaskReceipt(taskId)
      setReceipts(next)
      useTeamHubStore.getState().showFeedback('已将当前任务复盘收据归档到账单')
    } finally {
      setSaving(false)
    }
  }

  const totalCredits = receipts.reduce((sum, r) => sum + (r.totalCredits || 0), 0)
  const totalReworks = receipts.reduce((sum, r) => sum + (r.reworkCount || 0), 0)

  return (
    <div className="th-surface-card flex flex-col gap-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          <Receipt className="size-3.5" style={{ color: 'var(--th-agy)' }} />
          <span>任务复盘与成本账单</span>
        </span>
        <button
          type="button"
          disabled={saving || !(snapshot?.selectedTaskId || snapshot?.stateTaskId)}
          onClick={() => void handleSaveCurrent()}
          className="th-btn-tool !h-6 !px-2 !text-[10.5px]"
        >
          {saving ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <BookmarkPlus className="size-3" />
          )}
          <span>记录当前任务</span>
        </button>
      </div>

      <div
        className="grid grid-cols-3 gap-2 rounded-lg border p-2 text-center"
        style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div>
          <div className="th-mono text-[13px] font-bold">{receipts.length}</div>
          <div className="text-[10px]" style={{ color: 'var(--th-text-muted)' }}>
            已归档任务
          </div>
        </div>
        <div>
          <div className="th-mono text-[13px] font-bold" style={{ color: 'var(--th-kiro)' }}>
            {totalCredits.toFixed(1)}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--th-text-muted)' }}>
            累计 Kiro 额度
          </div>
        </div>
        <div>
          <div className="th-mono text-[13px] font-bold" style={{ color: 'var(--th-agy)' }}>
            {totalReworks}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--th-text-muted)' }}>
            累计返工轮次
          </div>
        </div>
      </div>

      {loading ? (
        <div
          className="flex items-center gap-1.5 py-4 text-[11px]"
          style={{ color: 'var(--th-text-muted)' }}
        >
          <Loader2 className="size-3 animate-spin" />
          <span>正在读取账单记录...</span>
        </div>
      ) : receipts.length === 0 ? (
        <div className="py-3 text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
          任务阶段完成后会自动在此记录耗时、Kiro 额度与各 Agent 参与情况，也可点右上角手动归档。
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {receipts.slice(0, 15).map((r) => (
            <button
              key={r.taskId}
              type="button"
              onClick={() => {
                useTeamHubStore.getState().setDrawerKind(null)
                void useTeamHubStore.getState().selectTask(r.taskId)
              }}
              className="flex flex-col gap-1 rounded-lg border px-2.5 py-2 text-left transition-colors hover:brightness-105"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{r.name}</span>
                <span
                  className="th-mono inline-flex shrink-0 items-center gap-1 text-[10.5px]"
                  style={{ color: 'var(--th-text-muted)' }}
                >
                  <Clock className="size-2.5" />
                  {r.durationLabel}
                </span>
              </div>
              <div
                className="th-mono flex flex-wrap items-center gap-2 text-[10.2px]"
                style={{ color: 'var(--th-text-muted)' }}
              >
                <span>{r.turnCount} 轮</span>
                {r.totalCredits !== null ? (
                  <span style={{ color: 'var(--th-kiro)' }}>{r.totalCredits} cr</span>
                ) : null}
                <span>{r.agents.length} 队友</span>
                {r.reworkCount > 0 ? <span>返工 {r.reworkCount}</span> : null}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
