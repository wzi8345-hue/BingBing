import React, { useState } from 'react'
import { ChevronDown, ChevronRight, FileDiff, Loader2, RefreshCw } from 'lucide-react'
import type { TeamHubWorkerDiffResult } from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubWorkerDiffPanelProps = {
  worktreePath: string
  baseRef?: string
}

function statusColor(status: string): string {
  if (status === 'A' || status === '?') {
    return '#10b981'
  }
  if (status === 'D') {
    return '#f43f5e'
  }
  return '#f59e0b'
}

export function TeamHubWorkerDiffPanel({
  worktreePath,
  baseRef
}: TeamHubWorkerDiffPanelProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [patchOpen, setPatchOpen] = useState(false)
  const [diff, setDiff] = useState<TeamHubWorkerDiffResult | null>(null)

  const loadDiff = async (): Promise<void> => {
    const api = window.api?.teamHub
    if (!api || !worktreePath) {
      return
    }
    setLoading(true)
    try {
      const res = await api.getWorktreeDiff(worktreePath, baseRef)
      setDiff(res)
    } finally {
      setLoading(false)
    }
  }

  const handleToggle = (): void => {
    const next = !open
    setOpen(next)
    if (next && !diff && !loading) {
      void loadDiff()
    }
  }

  return (
    <div
      className="rounded-lg border"
      style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
        <button
          type="button"
          onClick={handleToggle}
          className="inline-flex items-center gap-1.5 font-semibold"
          style={{ color: 'var(--th-text-secondary)' }}
        >
          {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          <FileDiff className="size-3.5" style={{ color: 'var(--th-agy)' }} />
          <span>代码改动 Diff</span>
          {diff?.ok ? (
            diff.files.length > 0 ? (
              <span className="th-mono inline-flex items-center gap-1 font-semibold">
                <span style={{ color: 'var(--th-text-muted)' }}>{diff.files.length} 文件</span>
                <span style={{ color: '#10b981' }}>+{diff.totalAdditions}</span>
                <span style={{ color: '#f43f5e' }}>-{diff.totalDeletions}</span>
              </span>
            ) : (
              <span style={{ color: 'var(--th-text-muted)' }}>（无改动）</span>
            )
          ) : null}
        </button>

        {open ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadDiff()}
            className="inline-flex items-center gap-1 text-[10.5px] hover:underline"
            style={{ color: 'var(--th-text-muted)' }}
          >
            {loading ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <RefreshCw className="size-3" />
            )}
            <span>刷新</span>
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          className="flex flex-col gap-2 border-t px-2.5 py-2"
          style={{ borderColor: 'var(--th-border-hairline)' }}
        >
          {loading && !diff ? (
            <div
              className="flex items-center gap-1.5 text-[11px]"
              style={{ color: 'var(--th-text-muted)' }}
            >
              <Loader2 className="size-3 animate-spin" />
              <span>正在计算 worktree diff...</span>
            </div>
          ) : !diff?.ok ? (
            <div className="text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
              {diff?.error || '未能读取该 worktree 的 diff'}
            </div>
          ) : diff.files.length === 0 ? (
            <div className="text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
              当前 worktree 相对于基线没有待展示的代码改动。
            </div>
          ) : (
            <>
              <div className="scrollbar-sleek flex max-h-36 flex-col gap-1 overflow-y-auto">
                {diff.files.map((f) => (
                  <div
                    key={f.path}
                    className="th-mono flex items-center justify-between gap-2 text-[10.8px]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="w-3 shrink-0 font-bold"
                        style={{ color: statusColor(f.status) }}
                      >
                        {f.status}
                      </span>
                      <span
                        className="truncate"
                        style={{ color: 'var(--th-text-primary)' }}
                        title={f.path}
                      >
                        {f.path}
                      </span>
                    </div>
                    <span className="shrink-0">
                      <span style={{ color: '#10b981' }}>+{f.additions}</span>{' '}
                      <span style={{ color: '#f43f5e' }}>-{f.deletions}</span>
                    </span>
                  </div>
                ))}
              </div>

              {diff.patch ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setPatchOpen((v) => !v)}
                    className="text-[10.8px] font-semibold hover:underline"
                    style={{ color: 'var(--th-agy)' }}
                  >
                    {patchOpen ? '收起完整 Patch ↑' : '展开行级 Patch 详情 ↓'}
                    {diff.truncated ? '（已截断前 60KB）' : ''}
                  </button>
                  {patchOpen ? (
                    <pre
                      className="th-mono scrollbar-sleek mt-1.5 max-h-72 overflow-y-auto whitespace-pre-wrap break-all rounded-md border p-2 text-[10.5px] leading-relaxed"
                      style={{
                        background: 'var(--th-bg-terminal)',
                        borderColor: 'var(--th-border-hairline)',
                        color: '#cbd5e1'
                      }}
                    >
                      {diff.patch.split('\n').map((line, idx) => {
                        const color =
                          line.startsWith('+') && !line.startsWith('+++')
                            ? '#4ade80'
                            : line.startsWith('-') && !line.startsWith('---')
                              ? '#fb7185'
                              : line.startsWith('@@')
                                ? '#38bdf8'
                                : undefined
                        return (
                          <span key={idx} style={color ? { color } : undefined}>
                            {line}
                            {'\n'}
                          </span>
                        )
                      })}
                    </pre>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
