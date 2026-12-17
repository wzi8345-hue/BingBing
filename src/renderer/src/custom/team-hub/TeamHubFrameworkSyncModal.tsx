import React, { useState } from 'react'
import { AlertCircle, GitCompareArrows, Loader2, Plus, RefreshCw, X } from 'lucide-react'
import { TeamHubNewSopForm } from './TeamHubNewSopForm'
import { TeamHubSyncPresetCard } from './TeamHubSyncPresetCard'
import { TeamHubSyncQueueBar } from './TeamHubSyncQueueBar'
import { useTeamHubSyncStore } from './use-team-hub-sync-store'

export function TeamHubFrameworkSyncModal(): React.JSX.Element | null {
  const modalOpen = useTeamHubSyncStore((s) => s.modalOpen)
  const overview = useTeamHubSyncStore((s) => s.overview)
  const focusedPresetId = useTeamHubSyncStore((s) => s.focusedPresetId)
  const loading = useTeamHubSyncStore((s) => s.loading)
  const launchingId = useTeamHubSyncStore((s) => s.launchingId)
  const savingId = useTeamHubSyncStore((s) => s.savingId)
  const lastError = useTeamHubSyncStore((s) => s.lastError)
  const {
    closeModal,
    refresh,
    clearError,
    createPreset,
    pickDirectory,
    setAutoRelay,
    removeQueued,
    clearQueue
  } = useTeamHubSyncStore.getState()

  const [creatingSop, setCreatingSop] = useState(false)

  if (!modalOpen) {
    return null
  }

  const items = overview?.items ?? []
  const queueIds = overview?.queue?.queuedPresetIds ?? []
  const runningIds = new Set(
    items.filter((i) => i.live.lastTaskStatus === 'running').map((i) => i.preset.id)
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="固定任务 · 框架同步与 SOP 库"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !launchingId) {
          closeModal()
        }
      }}
    >
      <div
        className="relative flex max-h-[min(88vh,860px)] w-[min(1160px,95vw)] flex-col overflow-hidden rounded-2xl border"
        style={{
          background: 'var(--th-bg-elevated)',
          borderColor: 'var(--th-border-default)',
          boxShadow: '0 28px 80px -18px rgba(0, 0, 0, 0.72)'
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--th-border-hairline)', background: 'var(--th-bg-panel)' }}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
              <GitCompareArrows className="size-4" style={{ color: 'var(--th-kiro)' }} />
              <span>固定任务 · 框架同步与 SOP 库</span>
            </span>
            <span
              className="th-mono rounded-md border px-2 py-0.5 text-[11px]"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-hairline)',
                color: 'var(--th-text-secondary)'
              }}
            >
              {items.length} 项预设
            </span>
          </div>

          <div className="flex items-center gap-2">
            {overview?.scannedAt ? (
              <span
                className="th-mono hidden text-[11px] sm:inline"
                style={{ color: 'var(--th-text-muted)' }}
              >
                实测扫描 {overview.scannedAt}
              </span>
            ) : null}
            <button
              type="button"
              disabled={Boolean(launchingId)}
              onClick={() => setCreatingSop((v) => !v)}
              className="th-btn-tool"
              style={{ borderColor: 'var(--th-kiro)', color: 'var(--th-kiro)' }}
            >
              <Plus className="size-3.5" />
              <span>{creatingSop ? '收起新建' : '新建固定任务'}</span>
            </button>
            <button
              type="button"
              disabled={loading || Boolean(launchingId)}
              onClick={() => void refresh()}
              className="th-btn-tool"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>重新核对</span>
            </button>
            <button
              type="button"
              disabled={Boolean(launchingId)}
              onClick={closeModal}
              className="th-btn-tool !px-2"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {overview ? (
          <TeamHubSyncQueueBar
            overview={overview}
            onToggleAutoRelay={(enabled) => void setAutoRelay(enabled)}
            onRemoveQueued={(id) => void removeQueued(id)}
            onClearQueue={() => void clearQueue()}
          />
        ) : null}

        {lastError ? (
          <div
            className="flex items-center justify-between gap-2 border-b px-5 py-2.5 text-xs"
            style={{
              background: 'var(--th-alert-bg)',
              borderColor: 'var(--th-border-hairline)',
              color: 'var(--th-alert)'
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{lastError}</span>
            </span>
            <button type="button" onClick={clearError} className="hover:opacity-75">
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        <div className="scrollbar-sleek flex-1 overflow-y-auto px-5 py-4">
          {creatingSop ? (
            <TeamHubNewSopForm
              saving={savingId === '__new__'}
              onPickDirectory={pickDirectory}
              onCreate={createPreset}
              onCancel={() => setCreatingSop(false)}
            />
          ) : null}

          {loading && !overview ? (
            <div
              className="flex items-center justify-center gap-2 py-16 text-xs"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <Loader2 className="size-4 animate-spin" style={{ color: 'var(--th-kiro)' }} />
              <span>正在实时核对本地仓库路径、运行状态与待同步提交...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {items.map((item) => {
                const qIdx = queueIds.indexOf(item.preset.id)
                const anyOtherRunning = [...runningIds].some((id) => id !== item.preset.id)
                return (
                  <TeamHubSyncPresetCard
                    key={item.preset.id}
                    item={item}
                    highlighted={focusedPresetId === item.preset.id}
                    queuePosition={qIdx !== -1 ? qIdx + 1 : null}
                    anyOtherRunning={anyOtherRunning}
                  />
                )
              })}
            </div>
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-2.5 text-[11px]"
          style={{
            borderColor: 'var(--th-border-hairline)',
            background: 'var(--th-bg-panel)',
            color: 'var(--th-text-muted)'
          }}
        >
          <span>
            发起同步时自动注入精确源/目标绝对路径、TEAM_TARGET_CWD
            与待同步提交清单；开启自动接力可串行依次执行。
          </span>
          {overview?.configFile ? (
            <span className="th-mono truncate">配置：{overview.configFile}</span>
          ) : null}
        </div>
      </div>
    </div>
  )
}
