import React from 'react'
import { ArrowDown, ChevronDown, ChevronRight } from 'lucide-react'
import type { TeamHubFrameworkSyncItem } from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubSyncPathBoxProps = {
  item: TeamHubFrameworkSyncItem
  accentColor: string
  commitsOpen: boolean
  onToggleCommits: () => void
}

export function TeamHubSyncPathBox({
  item,
  accentColor,
  commitsOpen,
  onToggleCommits
}: TeamHubSyncPathBoxProps): React.JSX.Element {
  const { preset, live } = item
  const isSop = preset.kind === 'custom-sop'
  const pendingCount = live.pendingSourceCount

  return (
    <>
      <div
        className="flex flex-col gap-2 rounded-lg border p-2.5 text-[11.5px]"
        style={{ background: 'var(--th-bg-elevated)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
              {isSop ? '目标项目目录' : '源仓（只读）'}
            </span>
            {!isSop ? (
              <span className="th-mono text-[10.5px]" style={{ color: 'var(--th-kiro)' }}>
                {preset.sourceBranch}
                {live.sourceHeadSha ? ` @ ${live.sourceHeadSha}` : ''}
              </span>
            ) : null}
            <span
              className="rounded px-1 text-[10px] font-semibold"
              style={{
                background: live.sourceExists ? 'var(--th-cursor-bg)' : 'var(--th-alert-bg)',
                color: live.sourceExists ? 'var(--th-cursor)' : 'var(--th-alert)'
              }}
            >
              {live.sourceExists ? '路径有效' : '不存在'}
            </span>
          </div>
          <div
            className="th-mono mt-0.5 break-all text-[11px]"
            style={{ color: 'var(--th-text-primary)' }}
          >
            {isSop ? preset.projectPath : preset.sourceRepoPath}
          </div>
        </div>

        {!isSop ? (
          <>
            <div
              className="flex items-center gap-1.5 pl-1"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <ArrowDown className="size-3" />
              <span className="text-[10.5px]">单向同步至目标本地仓库</span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
                  目标仓（落盘）
                </span>
                <span className="th-mono text-[10.5px]" style={{ color: accentColor }}>
                  {live.targetBranchActual || preset.targetBranch}
                  {live.targetHeadSha ? ` @ ${live.targetHeadSha}` : ''}
                </span>
                <span
                  className="rounded px-1 text-[10px] font-semibold"
                  style={{
                    background: live.targetExists ? 'var(--th-cursor-bg)' : 'var(--th-alert-bg)',
                    color: live.targetExists ? 'var(--th-cursor)' : 'var(--th-alert)'
                  }}
                >
                  {live.targetExists ? '路径有效' : '不存在'}
                </span>
                {live.targetDirtyCount > 0 ? (
                  <span
                    className="th-mono rounded px-1 text-[10px] font-semibold"
                    style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
                  >
                    {live.targetDirtyCount} 未提交
                  </span>
                ) : null}
              </div>
              <div
                className="th-mono mt-0.5 break-all text-[11px]"
                style={{ color: 'var(--th-text-primary)' }}
              >
                {preset.targetRepoPath}
              </div>
            </div>
          </>
        ) : preset.promptTemplate ? (
          <p
            className="line-clamp-3 border-t pt-1.5 text-[11px] leading-relaxed"
            style={{ borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }}
          >
            {preset.promptTemplate}
          </p>
        ) : null}
      </div>

      {!isSop && live.pendingSourceCommits.length > 0 ? (
        <div
          className="rounded-lg border"
          style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
        >
          <button
            type="button"
            onClick={onToggleCommits}
            className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold"
            style={{ color: 'var(--th-text-secondary)' }}
          >
            <span className="inline-flex items-center gap-1">
              {commitsOpen ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )}
              <span>待同步源仓提交明细（最近 {live.pendingSourceCommits.length} 条）</span>
            </span>
            <span className="th-mono" style={{ color: accentColor }}>
              共 {pendingCount ?? live.pendingSourceCommits.length} 条
            </span>
          </button>
          {commitsOpen ? (
            <div
              className="scrollbar-sleek flex max-h-36 flex-col gap-1 overflow-y-auto border-t px-2.5 py-2"
              style={{ borderColor: 'var(--th-border-hairline)' }}
            >
              {live.pendingSourceCommits.map((c) => (
                <div
                  key={c.sha}
                  className="flex items-baseline gap-2 text-[11px]"
                  style={{ color: 'var(--th-text-secondary)' }}
                >
                  <span className="th-mono shrink-0 font-semibold" style={{ color: accentColor }}>
                    {c.sha}
                  </span>
                  <span
                    className="th-mono shrink-0 text-[10px]"
                    style={{ color: 'var(--th-text-muted)' }}
                  >
                    {c.date}
                  </span>
                  <span className="truncate" title={c.subject}>
                    {c.subject}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
