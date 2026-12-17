import React from 'react'
import { AlertTriangle, Check, Copy, GitBranch, MessageSquare, Send } from 'lucide-react'
import { useTeamHubBranchesStore } from './use-team-hub-branches-store'
import { useTeamHubStore } from './use-team-hub-store'

export function TeamHubInboxDrawer(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const feishu = useTeamHubStore((s) => s.feishu)
  const cliBusy = useTeamHubStore((s) => s.cliBusy)
  const dismissedIds = useTeamHubStore((s) => s.dismissedIds)
  const branchOverview = useTeamHubBranchesStore((s) => s.overview)

  const interventions = (snapshot?.interventions ?? []).filter(
    (item) => !dismissedIds.includes(item.id)
  )
  const unmergedBranches = (branchOverview?.items ?? []).filter(
    (item) => item.status === 'unmerged' || item.unappliedCount > 0
  )
  const feishuTasks = feishu?.recentTasks ?? []

  const handleCopyFeishuReport = (): void => {
    const taskId = snapshot?.selectedTaskId || snapshot?.stateTaskId || ''
    const task = snapshot?.tasks.find((t) => t.id === taskId)
    const lastReply = snapshot?.kiroSession?.turns.at(-1)?.assistantReply || ''
    const lines = [
      `【饼饼 Team 进展同步】${task?.name || task?.title || '当前任务'}`,
      task ? `状态：${task.status}（协作轮次 ${task.children.length}）` : '',
      unmergedBranches.length > 0
        ? `待合入分支：${unmergedBranches.map((b) => b.branch || b.displayName).join(', ')}`
        : '分支状态：无未合入悬空分支',
      lastReply ? `\n最新结论摘要：\n${lastReply.slice(0, 420)}` : ''
    ]
      .filter(Boolean)
      .join('\n')
    void navigator.clipboard?.writeText(lines)
    useTeamHubStore.getState().showFeedback('已复制结构化进展摘要，可直接粘贴到飞书发送')
  }

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Pending Approval Gates */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--th-kiro)' }}>
            <AlertTriangle className="size-3.5" />
            <span>待你拍板 ({interventions.length})</span>
          </span>
        </div>
        {interventions.length > 0 ? (
          interventions.map((item) => (
            <div key={item.id} className="th-surface-card flex flex-col gap-2">
              <div className="text-[12.8px] font-semibold">{item.title}</div>
              <div
                className="text-xs leading-relaxed"
                style={{ color: 'var(--th-text-secondary)' }}
              >
                {item.summary}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {item.suggestedActions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={cliBusy}
                    onClick={() => {
                      if (act.cliCommand) {
                        void useTeamHubStore.getState().runCliCommand(act.cliCommand)
                      }
                      useTeamHubStore.getState().dismissIntervention(item.id)
                    }}
                    className={act.tone === 'primary' ? 'th-btn-primary !h-7' : 'th-btn-tool !h-7'}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs"
            style={{
              background: 'var(--th-bg-subtle)',
              borderColor: 'var(--th-border-hairline)',
              color: 'var(--th-text-muted)'
            }}
          >
            <Check className="size-3.5" style={{ color: 'var(--th-cursor)' }} />
            <span>当前没有卡住等待拍板的门控</span>
          </div>
        )}
      </section>

      {/* 2. Unmerged Worktree Branches */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--th-alert)' }}>
            <GitBranch className="size-3.5" />
            <span>未合入本地主分支 ({unmergedBranches.length})</span>
          </span>
          <button
            type="button"
            onClick={() => {
              useTeamHubStore.getState().setDrawerKind(null)
              useTeamHubBranchesStore.getState().openModal()
            }}
            className="th-btn-tool !h-6 !px-2 !text-[11px]"
          >
            去分支管理处理 →
          </button>
        </div>
        {unmergedBranches.length > 0 ? (
          unmergedBranches.slice(0, 4).map((b) => (
            <div
              key={b.path}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
              style={{
                background: 'var(--th-bg-panel)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              <div className="min-w-0">
                <div className="truncate font-semibold">{b.branch || b.displayName}</div>
                <div className="th-mono text-[10.8px]" style={{ color: 'var(--th-text-muted)' }}>
                  +{b.unappliedCount} 提交 · {b.changedFilesCount} 文件
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  useTeamHubStore.getState().setDrawerKind(null)
                  useTeamHubBranchesStore.getState().openModal()
                }}
                className="th-btn-tool !h-6 !px-2 !text-[11px]"
              >
                合入/清理
              </button>
            </div>
          ))
        ) : (
          <div
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs"
            style={{
              background: 'var(--th-bg-subtle)',
              borderColor: 'var(--th-border-hairline)',
              color: 'var(--th-text-muted)'
            }}
          >
            <Check className="size-3.5" style={{ color: 'var(--th-cursor)' }} />
            <span>当前项目没有未合入的悬空 Worktree 分支</span>
          </div>
        )}
      </section>

      {/* 3. Feishu Gateway Inbox & Report Sync */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--th-agy)' }}>
            <MessageSquare className="size-3.5" />
            <span>
              飞书机器人 ({feishu?.running ? '在线' : '离线'} · {feishuTasks.length})
            </span>
          </span>
          <button
            type="button"
            onClick={handleCopyFeishuReport}
            className="th-btn-tool !h-6 !px-2 !text-[11px]"
            title="一键复制当前任务结论摘要，快速发回飞书群"
          >
            <Copy className="size-3" />
            <span>复制进展发飞书</span>
          </button>
        </div>

        {feishuTasks.length > 0 ? (
          feishuTasks.slice(0, 6).map((task) => (
            <div key={task.id} className="th-surface-card flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <strong style={{ color: 'var(--th-agy)' }}>{task.team}</strong>
                <span className="th-mono" style={{ color: 'var(--th-text-muted)' }}>
                  {task.state} · {task.updatedAt.slice(5, 16)}
                </span>
              </div>
              <div className="line-clamp-3 text-xs leading-relaxed">{task.text}</div>
              <div className="pt-0.5">
                <button
                  type="button"
                  disabled={cliBusy}
                  onClick={() => {
                    void useTeamHubStore
                      .getState()
                      .runCliCommand(`[来自飞书·${task.team}] ${task.text}`)
                    useTeamHubStore.getState().setDrawerKind(null)
                  }}
                  className="th-btn-primary !h-7 !px-2.5 !text-[11.5px]"
                >
                  <Send className="size-3" />
                  <span>转交钢铁侠跟进</span>
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="th-surface-card text-xs" style={{ color: 'var(--th-text-muted)' }}>
            飞书机器人当前暂无待转交消息。
          </div>
        )}
      </section>
    </div>
  )
}
