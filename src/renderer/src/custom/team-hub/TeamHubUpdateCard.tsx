import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react'
import type { TeamHubUpstreamUpdatePhase } from '../../../../shared/custom/team-hub/team-hub-types'
import { useUpstreamUpdateStore } from './use-upstream-update-store'

type TeamHubUpdateCardProps = {
  hasBottomToast?: boolean
}

const STEPS: { phase: TeamHubUpstreamUpdatePhase; label: string }[] = [
  { phase: 'preflight', label: '冲突预检' },
  { phase: 'syncing', label: '备份合入' },
  { phase: 'building', label: '后台编译' },
  { phase: 'installing', label: '热替换重启' }
]

function phaseRank(phase: TeamHubUpstreamUpdatePhase): number {
  return STEPS.findIndex((s) => s.phase === phase)
}

function formatPublishedDate(raw: string | null): string | null {
  if (!raw) {
    return null
  }
  const parsed = Date.parse(raw)
  if (Number.isNaN(parsed)) {
    return null
  }
  return new Date(parsed).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function TeamHubUpdateCard({
  hasBottomToast = false
}: TeamHubUpdateCardProps): React.JSX.Element | null {
  const status = useUpstreamUpdateStore((s) => s.status)
  const cardOpen = useUpstreamUpdateStore((s) => s.cardOpen)
  const setCardOpen = useUpstreamUpdateStore((s) => s.setCardOpen)
  const dismissTag = useUpstreamUpdateStore((s) => s.dismissTag)
  const checkForUpdate = useUpstreamUpdateStore((s) => s.checkForUpdate)
  const startUpdate = useUpstreamUpdateStore((s) => s.startUpdate)
  const rollbackUpdate = useUpstreamUpdateStore((s) => s.rollbackUpdate)

  const logRef = useRef<HTMLDivElement | null>(null)
  const [copiedLog, setCopiedLog] = useState(false)
  const logCount = status?.logLines.length ?? 0

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [logCount])

  if (!cardOpen || !status) {
    return null
  }

  const isRunning =
    status.phase === 'preflight' ||
    status.phase === 'syncing' ||
    status.phase === 'building' ||
    status.phase === 'installing'
  const currentRank = phaseRank(status.phase)
  const publishedText = formatPublishedDate(status.publishedAt)
  const bottomClass = hasBottomToast ? 'bottom-[178px]' : 'bottom-5'

  return (
    <div
      role="dialog"
      aria-label="饼饼官方上游更新"
      className={`fixed right-5 ${bottomClass} z-40 w-[404px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0a1222]/96 text-slate-200 shadow-[0_22px_58px_-14px_rgba(0,0,0,0.88),0_0_28px_-10px_rgba(56,189,248,0.4)] backdrop-blur-xl`}
    >
      <div className="h-[2px] w-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400" />

      {/* Header */}
      <div className="flex items-start justify-between gap-2.5 border-b border-slate-800/80 px-4 py-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-100">
            <ArrowUpCircle className="size-4 shrink-0 text-sky-400" />
            <span>饼饼 · 官方版本同步</span>
            {status.releasesBehind > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-sky-200">
                {status.isMajorRelease ? <Sparkles className="size-2.5" /> : null}
                <span>
                  {status.isMajorRelease ? '大版本更新' : `+${status.releasesBehind} 个新版本`}
                </span>
              </span>
            ) : null}
          </div>

          <div className="th-mono flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span>{status.currentTag}</span>
            {status.latestTag && status.releasesBehind > 0 ? (
              <>
                <span className="text-sky-400">→</span>
                <span className="font-semibold text-sky-200">{status.latestTag}</span>
              </>
            ) : null}
            {publishedText ? <span>· 发布于 {publishedText}</span> : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCardOpen(false)}
          className="flex size-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          title="收起更新卡片"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="space-y-3 p-4 text-xs">
        {status.phase === 'checking' ? (
          <div className="flex items-center gap-2.5 py-2 text-slate-300">
            <Loader2 className="size-4 shrink-0 animate-spin text-sky-400" />
            <span>{status.stepLabel || '正在检索 GitHub 官方 stablyai/orca 最新发版...'}</span>
          </div>
        ) : null}

        {status.phase === 'up-to-date' ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-100">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />
              <div className="space-y-0.5">
                <div className="font-semibold">当前已是官方最新稳定版本</div>
                <div className="text-[11.5px] text-emerald-200/80">
                  本地魔改基线 {status.currentTag} 已与 GitHub 官方仓库 stablyai/orca 对齐
                  {status.checkedAt ? `（${status.checkedAt} 检查）` : ''}。
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void checkForUpdate(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                <RefreshCw className="size-3" />
                <span>重新检查</span>
              </button>
              <button
                type="button"
                onClick={() => setCardOpen(false)}
                className="rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-sky-400"
              >
                好的
              </button>
            </div>
          </div>
        ) : null}

        {status.phase === 'available' ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-[11.5px] leading-relaxed text-slate-300">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" />
              <span>
                自动备份当前魔改分支（支持一键回滚）；后台同步与编译期间 4-Agent
                与终端会话不中断，「饼饼」专属界面与图标自动保留。
              </span>
            </div>

            {status.releaseNotes ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                  <span>{status.releaseTitle || `官方更新说明 (${status.latestTag})`}</span>
                  {status.releasesBehind > 1 ? (
                    <span>共领先 {status.releasesBehind} 个版本</span>
                  ) : null}
                </div>
                <div className="scrollbar-sleek max-h-40 overflow-y-auto rounded-xl border border-slate-800/90 bg-slate-950/75 p-2.5 text-[11.5px] leading-relaxed whitespace-pre-wrap text-slate-300">
                  {status.releaseNotes}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2">
                {status.releaseUrl ? (
                  <button
                    type="button"
                    onClick={() => void window.api?.shell?.openUrl(status.releaseUrl || '')}
                    className="inline-flex items-center gap-1 text-[11.5px] text-sky-300 hover:text-sky-200"
                  >
                    <span>GitHub 详情</span>
                    <ExternalLink className="size-3" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => dismissTag(status.latestTag)}
                  className="text-[11.5px] text-slate-400 hover:text-slate-200"
                >
                  忽略此版
                </button>
              </div>

              <button
                type="button"
                onClick={() => void startUpdate(status.latestTag ?? undefined)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_20px_-4px_rgba(56,189,248,0.8)] transition-colors hover:bg-sky-400"
              >
                <ArrowUpCircle className="size-3.5" />
                <span>立即同步并更新</span>
              </button>
            </div>
          </div>
        ) : null}

        {isRunning ? (
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-1.5">
              {STEPS.map((step, idx) => {
                const done = idx < currentRank
                const active = idx === currentRank
                return (
                  <div
                    key={step.phase}
                    className={`rounded-lg border px-2 py-1 text-center text-[10.5px] font-medium ${
                      active
                        ? 'border-sky-400/55 bg-sky-500/20 text-sky-200'
                        : done
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-800 bg-slate-900/60 text-slate-500'
                    }`}
                  >
                    {idx + 1}. {step.label}
                  </div>
                )
              })}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-200">
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                  <Loader2 className="size-3.5 shrink-0 animate-spin text-sky-400" />
                  <span className="truncate">{status.stepLabel}</span>
                </span>
                <span className="th-mono shrink-0 font-semibold text-sky-300">
                  {status.progressPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${Math.max(6, status.progressPercent)}%` }}
                />
              </div>
            </div>

            {status.logLines.length > 0 ? (
              <div
                ref={logRef}
                className="th-mono scrollbar-sleek max-h-36 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-2.5 text-[10.5px] leading-relaxed text-slate-400"
              >
                {status.logLines.slice(-14).map((line, i) => (
                  <div key={`${i}-${line.slice(0, 20)}`} className="break-all">
                    {line}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {status.phase === 'error' ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-400" />
              <div className="space-y-1">
                <div className="font-semibold">{status.stepLabel || '官方更新遇到异常'}</div>
                <div className="text-[11.5px] leading-relaxed text-rose-200/85">
                  {status.errorMessage}
                </div>
              </div>
            </div>

            {status.logLines.length > 0 ? (
              <div
                ref={logRef}
                className="th-mono scrollbar-sleek max-h-40 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-2 text-[10.5px] leading-relaxed text-slate-400"
              >
                {status.logLines.slice(-28).map((line, i) => (
                  <div key={`${i}-${line.slice(0, 20)}`} className="break-all">
                    {line}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {status.logLines.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(status.logLines.join('\n'))
                    setCopiedLog(true)
                    setTimeout(() => setCopiedLog(false), 1800)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-medium text-slate-300 hover:bg-slate-800"
                >
                  <Copy className="size-3" />
                  <span>{copiedLog ? '已复制' : '复制日志'}</span>
                </button>
              ) : null}
              {status.canRollback ? (
                <button
                  type="button"
                  onClick={() => void rollbackUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 font-medium text-amber-200 hover:bg-amber-500/25"
                >
                  <RotateCcw className="size-3.5" />
                  <span>一键回滚</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void checkForUpdate(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                <RefreshCw className="size-3" />
                <span>重新检查</span>
              </button>
              {status.latestTag ? (
                <button
                  type="button"
                  onClick={() => void startUpdate(status.latestTag ?? undefined)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-sky-400"
                >
                  <ArrowUpCircle className="size-3.5" />
                  <span>重试更新</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
