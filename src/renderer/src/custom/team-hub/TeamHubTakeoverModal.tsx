import React, { useMemo, useState } from 'react'
import { AlertCircle, ArrowRightLeft, History, Loader2, RefreshCw, Search, X } from 'lucide-react'
import { TeamHubTakeoverDetail } from './TeamHubTakeoverDetail'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'
import { useTeamHubTakeoverStore } from './use-team-hub-takeover-store'

const FILTER_AGENTS = [
  { id: 'all', label: '全部' },
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'codex', label: 'Codex' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'kiro', label: 'Kiro' },
  { id: 'claude', label: 'Claude' },
  { id: 'other', label: '其他' }
]
const PRIMARY_SET = new Set(['antigravity', 'codex', 'cursor', 'kiro', 'claude'])

function formatShortTime(raw: string): string {
  const ms = Date.parse(raw)
  if (Number.isNaN(ms)) {
    return ''
  }
  return new Date(ms).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

export function TeamHubTakeoverModal(): React.JSX.Element | null {
  const modalOpen = useTeamHubTakeoverStore((s) => s.modalOpen)
  const loading = useTeamHubTakeoverStore((s) => s.loading)
  const sessions = useTeamHubTakeoverStore((s) => s.sessions)
  const history = useTeamHubTakeoverStore((s) => s.history)
  const scannedAt = useTeamHubTakeoverStore((s) => s.scannedAt)
  const error = useTeamHubTakeoverStore((s) => s.error)
  const currentRepo = useTeamHubProjectsStore((s) => s.overview?.currentRepoPath || '')
  const { closeModal, refresh } = useTeamHubTakeoverStore.getState()

  const [agentFilter, setAgentFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sessions.filter((s) => {
      if (agentFilter === 'other') {
        if (PRIMARY_SET.has(s.agent)) {
          return false
        }
      } else if (agentFilter !== 'all' && s.agent !== agentFilter) {
        return false
      }
      if (!q) {
        return true
      }
      return `${s.title} ${s.agentLabel || s.agent} ${s.cwd || ''} ${s.branch || ''} ${s.lastUserPrompt || ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [sessions, agentFilter, query])

  if (!modalOpen) {
    return null
  }

  const selectedSession =
    (selectedId ? filtered.find((s) => s.id === selectedId) : undefined) ?? filtered[0] ?? null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="跨 Agent 会话接管"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeModal()
        }
      }}
    >
      <div
        className="relative flex h-[min(88vh,840px)] w-[min(1180px,96vw)] flex-col overflow-hidden rounded-2xl border"
        style={{
          background: 'var(--th-bg-elevated)',
          borderColor: 'var(--th-border-default)',
          boxShadow: '0 28px 80px -18px rgba(0, 0, 0, 0.72)'
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2.5 border-b px-5 py-3"
          style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <ArrowRightLeft className="size-4" style={{ color: 'var(--th-agy)' }} />
            <span className="text-[15px] font-semibold">全 Agent 会话一键接管</span>
            <span
              className="th-mono rounded-md border px-2 py-0.5 text-[10.5px]"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-hairline)',
                color: 'var(--th-text-muted)'
              }}
            >
              复用 ai-vault · 支持 26 家 App
            </span>
          </div>

          <div className="flex items-center gap-2">
            {scannedAt ? (
              <span
                className="th-mono hidden text-[11px] sm:inline"
                style={{ color: 'var(--th-text-muted)' }}
              >
                {sessions.length} 条 · {scannedAt}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="th-btn-tool"
              style={
                showHistory ? { borderColor: 'var(--th-agy)', color: 'var(--th-agy)' } : undefined
              }
            >
              <History className="size-3.5" />
              <span>接管记录 ({history.length})</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void refresh(true)}
              className="th-btn-tool"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>重新扫描</span>
            </button>
            <button type="button" onClick={closeModal} className="th-btn-tool !px-2">
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5"
          style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
        >
          <div className="flex flex-wrap items-center gap-1">
            {FILTER_AGENTS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setAgentFilter(chip.id)}
                className="rounded-md border px-2 py-1 text-[11px] font-medium"
                style={
                  agentFilter === chip.id
                    ? {
                        borderColor: 'var(--th-agy)',
                        background: 'var(--th-agy-bg)',
                        color: 'var(--th-agy)'
                      }
                    : { borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }
                }
              >
                {chip.label}
              </button>
            ))}
          </div>
          <div
            className="flex w-full items-center gap-1.5 rounded-lg border px-2.5 py-1 sm:w-[260px]"
            style={{ background: 'var(--th-bg-elevated)', borderColor: 'var(--th-border-default)' }}
          >
            <Search className="size-3.5 shrink-0" style={{ color: 'var(--th-text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜会话标题 / 项目路径 / 分支..."
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--th-text-primary)' }}
            />
          </div>
        </div>

        {error ? (
          <div
            className="flex items-center gap-2 border-b px-5 py-2 text-xs"
            style={{
              background: 'var(--th-alert-bg)',
              color: 'var(--th-alert)',
              borderColor: 'var(--th-border-hairline)'
            }}
          >
            <AlertCircle className="size-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {showHistory ? (
          <div className="scrollbar-sleek flex flex-1 flex-col gap-2 overflow-y-auto p-5 text-xs">
            {history.length === 0 ? (
              <div className="py-16 text-center" style={{ color: 'var(--th-text-muted)' }}>
                暂无跨 Agent 接管历史记录。
              </div>
            ) : (
              history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
                  style={{
                    background: 'var(--th-bg-panel)',
                    borderColor: 'var(--th-border-hairline)'
                  }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{h.sourceTitle}</div>
                    <div
                      className="th-mono mt-0.5 truncate text-[10.5px]"
                      style={{ color: 'var(--th-text-muted)' }}
                    >
                      {h.sourceAgent} → {h.targetMode === 'team' ? '4-Agent Team' : '快车道直连'} ·{' '}
                      {h.contextMode === 'full' ? '全量' : '聚焦'} · {h.projectPath}
                    </div>
                  </div>
                  {h.taskId ? (
                    <button
                      type="button"
                      onClick={() => {
                        closeModal()
                        void useTeamHubStore.getState().selectTask(h.taskId || '')
                      }}
                      className="th-btn-tool shrink-0 !h-7 !px-2.5 !text-[11px]"
                    >
                      打开任务 →
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Left Session List */}
            <div
              className="scrollbar-sleek flex w-[380px] shrink-0 flex-col gap-1.5 overflow-y-auto border-r p-3"
              style={{ background: 'var(--th-bg-rail)', borderColor: 'var(--th-border-hairline)' }}
            >
              {loading && sessions.length === 0 ? (
                <div
                  className="flex items-center justify-center gap-2 py-16 text-xs"
                  style={{ color: 'var(--th-text-muted)' }}
                >
                  <Loader2 className="size-4 animate-spin" style={{ color: 'var(--th-agy)' }} />
                  <span>正在扫描各 Agent App 近期会话...</span>
                </div>
              ) : filtered.length === 0 ? (
                <div
                  className="py-16 text-center text-xs"
                  style={{ color: 'var(--th-text-muted)' }}
                >
                  当前筛选条件下未找到匹配会话。
                </div>
              ) : (
                filtered.map((s) => {
                  const active = selectedSession?.id === s.id
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className="flex flex-col gap-1 rounded-lg border px-3 py-2 text-left transition-colors"
                      style={{
                        background: active ? 'var(--th-agy-bg)' : 'var(--th-bg-elevated)',
                        borderColor: active ? 'var(--th-agy)' : 'var(--th-border-hairline)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
                        <span className="font-semibold" style={{ color: 'var(--th-agy)' }}>
                          {s.agentLabel || s.agent}
                        </span>
                        <span className="th-mono" style={{ color: 'var(--th-text-muted)' }}>
                          {formatShortTime(s.modifiedAt)}
                        </span>
                      </div>
                      <div
                        className="line-clamp-2 text-[12px] font-semibold"
                        style={{ color: 'var(--th-text-primary)' }}
                      >
                        {s.title}
                      </div>
                      <div
                        className="th-mono flex items-center justify-between gap-2 text-[10px]"
                        style={{ color: 'var(--th-text-muted)' }}
                      >
                        <span className="truncate">
                          {s.cwd ? s.cwd.split('/').pop() : '未知目录'}
                        </span>
                        <span className="shrink-0">{s.messageCount} 消息</span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {/* Right Inspector */}
            <div className="min-w-0 flex-1 overflow-hidden">
              {selectedSession ? (
                <TeamHubTakeoverDetail
                  key={selectedSession.id}
                  session={selectedSession}
                  defaultProjectPath={currentRepo || ''}
                  onDone={closeModal}
                />
              ) : (
                <div
                  className="flex h-full items-center justify-center text-xs"
                  style={{ color: 'var(--th-text-muted)' }}
                >
                  请在左侧选择任意一个 Agent App 的历史会话。
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
