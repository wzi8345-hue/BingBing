import React, { useEffect, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, Copy, Loader2, Trash2 } from 'lucide-react'
import type { TeamHubAppInstallParity } from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubStore } from './use-team-hub-store'

export function TeamHubInstallParityCard(): React.JSX.Element {
  const [parity, setParity] = useState<TeamHubAppInstallParity | null>(null)
  const [loading, setLoading] = useState(false)
  const [pruning, setPruning] = useState(false)
  const [copied, setCopied] = useState(false)

  const refresh = async (): Promise<void> => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    setLoading(true)
    try {
      setParity(await api.getAppInstallParity())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const handleCopy = async (): Promise<void> => {
    if (!parity?.syncCommand) {
      return
    }
    await navigator.clipboard.writeText(parity.syncCommand).catch(() => undefined)
    setCopied(true)
    useTeamHubStore.getState().showFeedback('已复制同步安装命令，粘贴到系统终端执行即可')
    setTimeout(() => setCopied(false), 2000)
  }

  const handlePrune = async (): Promise<void> => {
    const api = window.api?.teamHub
    if (!api || pruning) {
      return
    }
    setPruning(true)
    try {
      const res = await api.pruneOldStageBundles(2)
      useTeamHubStore
        .getState()
        .showFeedback(
          res.ok
            ? res.removedNames.length > 0
              ? `已清理 ${res.removedNames.length} 个旧暂存包，释放约 ${res.freedMb} MB`
              : '暂存包已是最精简状态（保留最新 2 份）'
            : res.error || '清理失败'
        )
      await refresh()
    } finally {
      setPruning(false)
    }
  }

  return (
    <div className="th-surface-card flex flex-col gap-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          {parity?.isSynced ? (
            <CheckCircle2 className="size-3.5" style={{ color: 'var(--th-cursor)' }} />
          ) : (
            <AlertTriangle className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
          )}
          <span>应用程序安装一致性 & 暂存包</span>
        </div>
        {loading ? <Loader2 className="size-3 animate-spin opacity-60" /> : null}
      </div>

      {parity ? (
        <>
          <div
            className="th-mono flex flex-col gap-1 rounded-lg border px-2.5 py-2 text-[10.8px]"
            style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
          >
            <div>
              当前运行：v{parity.runningVersion}
              {parity.runningMtime ? ` · ${parity.runningMtime}` : ''}
            </div>
            <div>
              /Applications/饼饼.app：
              {parity.installedExists
                ? `v${parity.installedVersion || '?'} · ${parity.installedMtime || ''}`
                : '尚未安装'}
            </div>
            <div>
              dist/stage-* 暂存包：{parity.stageCount} 份（共约 {parity.stageTotalMb} MB）
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {parity.stageCount > 2 ? (
              <button
                type="button"
                disabled={pruning}
                onClick={() => void handlePrune()}
                className="th-btn-tool !h-7 !px-2.5 !text-[11px]"
              >
                {pruning ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Trash2 className="size-3" />
                )}
                <span>清理旧暂存包（留 2 份）</span>
              </button>
            ) : (
              <span className="text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                暂存目录干净
              </span>
            )}

            {parity.needsInstall && parity.syncCommand ? (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="th-btn-primary !h-7 !px-2.5 !text-[11px]"
              >
                {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                <span>{copied ? '已复制命令' : '复制同步到「应用程序」命令'}</span>
              </button>
            ) : (
              <span className="text-[11px] font-semibold" style={{ color: 'var(--th-cursor)' }}>
                与应用程序目录一致 ✓
              </span>
            )}
          </div>
        </>
      ) : null}
    </div>
  )
}
