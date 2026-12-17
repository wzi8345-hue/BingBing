import React from 'react'
import { ListOrdered, Loader2, Trash2, X } from 'lucide-react'
import type { TeamHubFrameworkSyncOverview } from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubSyncQueueBarProps = {
  overview: TeamHubFrameworkSyncOverview
  onToggleAutoRelay: (enabled: boolean) => void
  onRemoveQueued: (presetId: string) => void
  onClearQueue: () => void
}

export function TeamHubSyncQueueBar({
  overview,
  onToggleAutoRelay,
  onRemoveQueued,
  onClearQueue
}: TeamHubSyncQueueBarProps): React.JSX.Element {
  const { queue, items } = overview
  const nameOf = (id: string): string => items.find((i) => i.preset.id === id)?.preset.name || id
  const runningItems = items.filter((i) => i.live.lastTaskStatus === 'running')

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2.5 border-b px-5 py-2.5 text-xs"
      style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 font-semibold"
          style={{ color: 'var(--th-text-secondary)' }}
        >
          <ListOrdered className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
          <span>串行队列与接力：</span>
        </span>

        {runningItems.length > 0 ? (
          runningItems.map(({ preset, live }) => (
            <span
              key={preset.id}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
            >
              <Loader2 className="size-3 animate-spin" />
              <span>
                执行中 · {preset.name}
                {live.lastTaskStage ? `（${live.lastTaskStage}）` : ''}
              </span>
            </span>
          ))
        ) : (
          <span className="text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
            当前通道空闲
          </span>
        )}

        {queue.queuedPresetIds.map((id, idx) => (
          <span
            key={id}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"
            style={{
              background: 'var(--th-bg-elevated)',
              borderColor: 'var(--th-border-default)',
              color: 'var(--th-text-primary)'
            }}
          >
            <span className="th-mono text-[10px]" style={{ color: 'var(--th-agy)' }}>
              #{idx + 1}
            </span>
            <span>{nameOf(id)}</span>
            <button
              type="button"
              onClick={() => onRemoveQueued(id)}
              className="rounded-full p-0.5 opacity-65 hover:opacity-100"
              title="移出队列"
            >
              <X className="size-2.5" />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2.5">
        {queue.queuedPresetIds.length > 0 ? (
          <button
            type="button"
            onClick={onClearQueue}
            className="inline-flex items-center gap-1 text-[11px] hover:underline"
            style={{ color: 'var(--th-text-muted)' }}
          >
            <Trash2 className="size-3" />
            <span>清空队列</span>
          </button>
        ) : null}

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-medium">
          <input
            type="checkbox"
            checked={queue.autoRelay}
            onChange={(e) => onToggleAutoRelay(e.target.checked)}
            className="size-3.5 accent-amber-500"
          />
          <span style={{ color: 'var(--th-text-primary)' }}>
            自动接力（忙时自动排队，完工自动启动下一项）
          </span>
        </label>
      </div>
    </div>
  )
}
