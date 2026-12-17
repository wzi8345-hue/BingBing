import React from 'react'
import { ArrowRight, GitCompareArrows } from 'lucide-react'
import { useTeamHubSyncStore } from './use-team-hub-sync-store'

export function TeamHubSyncRailStrip(): React.JSX.Element {
  const overview = useTeamHubSyncStore((s) => s.overview)
  const openModal = useTeamHubSyncStore((s) => s.openModal)
  const items = overview?.items ?? []

  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg border p-2"
      style={{
        background: 'var(--th-bg-subtle)',
        borderColor: 'var(--th-border-hairline)'
      }}
    >
      <div className="flex items-center justify-between px-0.5">
        <span
          className="inline-flex items-center gap-1 text-[10.5px] font-semibold"
          style={{ color: 'var(--th-text-secondary)' }}
        >
          <GitCompareArrows className="size-3" style={{ color: 'var(--th-kiro)' }} />
          <span>固定任务 · 框架同步</span>
        </span>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="text-[10px] font-medium hover:underline"
          style={{ color: 'var(--th-kiro)' }}
        >
          管理
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {(items.length > 0
          ? items.slice(0, 4)
          : [
              {
                preset: { id: 'local-dev', name: '本地 dev 同步', kind: 'framework-sync' },
                live: null
              },
              {
                preset: { id: 'ts-port', name: 'TS 镜像同步', kind: 'framework-sync' },
                live: null
              }
            ]
        ).map(({ preset, live }) => {
          const pending = live?.pendingSourceCount ?? null
          const missing = live ? !live.readyToRun : false
          const running = live?.lastTaskStatus === 'running'
          const qIdx = overview?.queue?.queuedPresetIds.indexOf(preset.id) ?? -1
          const badgeText = running
            ? '运行中'
            : qIdx >= 0
              ? `排队 #${qIdx + 1}`
              : missing
                ? '缺目录'
                : 'kind' in preset && preset.kind === 'custom-sop'
                  ? 'SOP'
                  : pending === null
                    ? '同步'
                    : pending > 0
                      ? `+${pending}`
                      : '已对齐'
          const badgeBg = running
            ? 'var(--th-kiro-bg)'
            : qIdx >= 0
              ? 'var(--th-agy-bg)'
              : missing
                ? 'var(--th-alert-bg)'
                : pending && pending > 0
                  ? 'var(--th-kiro-bg)'
                  : 'var(--th-cursor-bg)'
          const badgeFg = running
            ? 'var(--th-kiro)'
            : qIdx >= 0
              ? 'var(--th-agy)'
              : missing
                ? 'var(--th-alert)'
                : pending && pending > 0
                  ? 'var(--th-kiro)'
                  : 'var(--th-cursor)'
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => openModal(preset.id)}
              className="flex flex-col items-start gap-1 rounded-md border px-2 py-1.5 text-left transition-colors hover:brightness-105"
              style={{
                background: 'var(--th-bg-elevated)',
                borderColor: 'var(--th-border-hairline)'
              }}
              title={
                live
                  ? `${preset.name}（目标路径：${'targetRepoPath' in preset ? preset.targetRepoPath : ''}）`
                  : preset.name
              }
            >
              <span
                className="flex w-full items-center justify-between gap-1 text-[11px] font-semibold"
                style={{ color: 'var(--th-text-primary)' }}
              >
                <span className="truncate">{preset.name}</span>
                <ArrowRight className="size-2.5 shrink-0 opacity-60" />
              </span>
              <span
                className="th-mono rounded px-1 py-0.2 text-[9.8px] font-semibold"
                style={{ background: badgeBg, color: badgeFg }}
              >
                {badgeText}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
