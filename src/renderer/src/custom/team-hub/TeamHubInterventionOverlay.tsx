import React, { useEffect, useState } from 'react'
import { useAppStore } from '@/store/index'
import { TeamHubUpdateCard } from './TeamHubUpdateCard'
import { useTeamHubStore } from './use-team-hub-store'
import { useUpstreamUpdateStore } from './use-upstream-update-store'
import './team-hub-styles.css'

/**
 * Globally mounted in AppWorkspaceShell:
 * 1. Subscribes once to main-process teamHub snapshot pushes so the sidebar/rail badge stays live.
 * 2. Automatically displays either the high-priority HUD modal (when in Team Hub) or a non-blocking
 *    bottom-right alert toast (when working in another Orca view) whenever human intervention is needed.
 */
export function TeamHubInterventionOverlay(): React.JSX.Element | null {
  const modalItem = useTeamHubStore((s) => s.modalIntervention)
  const toastItem = useTeamHubStore((s) => s.toastIntervention)
  const ingestSnapshot = useTeamHubStore((s) => s.ingestSnapshot)
  const refreshAll = useTeamHubStore((s) => s.refreshAll)
  const openInterventionModal = useTeamHubStore((s) => s.openInterventionModal)
  const closeInterventionModal = useTeamHubStore((s) => s.closeInterventionModal)
  const dismissIntervention = useTeamHubStore((s) => s.dismissIntervention)
  const hideToast = useTeamHubStore((s) => s.hideToast)
  const runCliCommand = useTeamHubStore((s) => s.runCliCommand)
  const openTeamHubPage = useAppStore((s) => s.openTeamHubPage)

  const [note, setNote] = useState('')

  useEffect(() => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    void refreshAll()
    void useUpstreamUpdateStore.getState().hydrate()
    const unsubscribe = api.onSnapshotUpdate((snapshot) => {
      ingestSnapshot(snapshot)
    })
    const unsubscribeUpdate = api.onUpstreamUpdateStatus((status) => {
      useUpstreamUpdateStore.getState().ingestStatus(status)
    })
    return () => {
      unsubscribe()
      unsubscribeUpdate()
    }
  }, [ingestSnapshot, refreshAll])

  const executeAction = async (cliCommand?: string): Promise<void> => {
    if (!modalItem) {
      return
    }
    const trimmedNote = note.trim()
    const isDemo = modalItem.id.startsWith('demo-')

    if (!isDemo) {
      if (trimmedNote) {
        await runCliCommand(`/instruct ${trimmedNote}`)
      }
      if (cliCommand) {
        await runCliCommand(cliCommand)
      }
    } else {
      useTeamHubStore
        .getState()
        .showFeedback(
          cliCommand
            ? `【演练回执】已模拟执行 ${cliCommand}${trimmedNote ? `（附带指示：${trimmedNote}）` : ''}`
            : '【演练回执】已确认处理'
        )
    }
    setNote('')
    dismissIntervention(modalItem.id)
  }

  return (
    <div className="orca-team-hub">
      {/* 居中强提醒 HUD 弹窗 */}
      {modalItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Team 需要你介入裁定"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-rose-500/50 bg-[#0a1120] text-slate-200 shadow-[0_0_64px_-12px_rgba(251,113,133,0.5)]">
            <div className="th-laser-bar" />
            <div className="flex items-center justify-between border-b border-rose-500/20 bg-rose-500/10 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="th-pulse-ring h-2.5 w-2.5 rounded-full bg-rose-400 text-rose-400" />
                <span className="text-sm font-semibold text-rose-100">
                  需要你介入裁定 · Team 流水线已自动挂起
                </span>
              </div>
              <button
                type="button"
                onClick={closeInterventionModal}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="th-mono flex items-center justify-between text-xs text-slate-400">
                <span>
                  来源：{modalItem.sourceAgent} · 任务 {modalItem.taskId || '当前活跃单'}
                </span>
                <span className="rounded border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-rose-200">
                  {modalItem.kind === 'quota_both'
                    ? '双端额度过线'
                    : modalItem.kind === 'watchdog_stall'
                      ? 'Agent 卡死 / 异常救援'
                      : modalItem.kind === 'exec_block'
                        ? '执行中途阻塞'
                        : '方案拍板门控'}
                </span>
              </div>

              <div className="text-base font-semibold text-slate-100">{modalItem.title}</div>
              <p className="text-sm leading-relaxed text-slate-300">{modalItem.summary}</p>

              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 focus-within:border-sky-400/70">
                <span className="th-mono shrink-0 text-xs text-amber-400">/instruct</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="可选：附带你的裁定或补充约束，将自动写入活交接"
                  className="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/85 bg-[#060b15] px-5 py-3.5 text-xs">
              <button
                type="button"
                onClick={() => dismissIntervention(modalItem.id)}
                className="rounded-lg bg-slate-800/90 px-3 py-2 text-slate-300 hover:bg-slate-700"
              >
                稍后处理
              </button>
              {modalItem.suggestedActions
                .filter((a) => a.id !== 'dismiss')
                .map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => void executeAction(action.cliCommand)}
                    className={
                      action.tone === 'primary'
                        ? 'rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950 shadow-[0_0_22px_-4px_rgba(56,189,248,0.85)] hover:bg-sky-400'
                        : action.tone === 'danger'
                          ? 'rounded-lg bg-rose-500 px-4 py-2 font-semibold text-white hover:bg-rose-400'
                          : 'rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-amber-200 hover:bg-amber-500/25'
                    }
                  >
                    {action.label}
                  </button>
                ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* 右下角全局轻浮窗（当你在别的工作区时自动弹出） */}
      {toastItem && !modalItem ? (
        <div className="fixed right-5 bottom-5 z-40 w-[360px] overflow-hidden rounded-2xl border border-rose-500/50 bg-[#0b1324]/95 text-slate-200 shadow-[0_18px_50px_-10px_rgba(0,0,0,0.9),0_0_30px_-8px_rgba(251,113,133,0.5)] backdrop-blur-xl">
          <div className="th-laser-bar" />
          <div className="space-y-2.5 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="th-pulse-ring h-2 w-2 rounded-full bg-rose-400 text-rose-400" />
                <span className="text-xs font-semibold text-rose-200">{toastItem.title}</span>
              </div>
              <button
                type="button"
                onClick={hideToast}
                className="text-xs text-slate-500 hover:text-slate-200"
              >
                ✕
              </button>
            </div>
            <p className="line-clamp-3 text-xs leading-relaxed text-slate-300">
              {toastItem.summary}
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => openInterventionModal(toastItem)}
                className="flex-1 rounded-lg border border-rose-400/45 bg-rose-500/20 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
              >
                展开详情并拍板
              </button>
              <button
                type="button"
                onClick={() => {
                  hideToast()
                  openTeamHubPage()
                }}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                进入 Team
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 右下角官方 GitHub 版本自动检测与一键更新弹窗 */}
      <TeamHubUpdateCard hasBottomToast={Boolean(toastItem && !modalItem)} />
    </div>
  )
}
