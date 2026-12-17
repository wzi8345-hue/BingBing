import React, { useEffect, useState } from 'react'
import { ArrowUpRight, Loader2, Zap } from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubDirectSessionRecord
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubFastLanePanelProps = {
  lane: 'team' | 'direct'
  directAgent: TeamHubAgentId
  onChangeLane: (lane: 'team' | 'direct') => void
  onChangeDirectAgent: (agent: TeamHubAgentId) => void
  refreshSignal: number
}

const DIRECT_AGENTS: { id: TeamHubAgentId; label: string; hint: string }[] = [
  { id: 'codex', label: '雷神 · Codex', hint: '最快直改代码 / 单测' },
  { id: 'antigravity', label: '美队 · Antigravity', hint: '快速调研 / 架构方案' },
  { id: 'cursor', label: '浩克 · Cursor', hint: '独立审查 / 排查定位' }
]

export function TeamHubFastLanePanel({
  lane,
  directAgent,
  onChangeLane,
  onChangeDirectAgent,
  refreshSignal
}: TeamHubFastLanePanelProps): React.JSX.Element {
  const [sessions, setSessions] = useState<TeamHubDirectSessionRecord[]>([])
  const [escalatingId, setEscalatingId] = useState<string | null>(null)

  useEffect(() => {
    void window.api?.teamHub?.listDirectSessions().then((list) => {
      if (Array.isArray(list)) {
        setSessions(list.slice(0, 4))
      }
    })
  }, [refreshSignal, lane])

  const handleEscalate = async (rec: TeamHubDirectSessionRecord): Promise<void> => {
    const api = window.api?.teamHub
    if (!api || escalatingId) {
      return
    }
    setEscalatingId(rec.id)
    try {
      const res = await api.escalateDirectSession({ sessionId: rec.id, mode: 'standard' })
      const store = useTeamHubStore.getState()
      if (res.ok) {
        if (res.taskId) {
          store.bindNewTaskView(res.taskId)
        }
        store.showFeedback(`已将「${rec.shortName}」升级为 4-Agent 正式任务`)
        await store.refreshAll(res.taskId ?? undefined)
      } else {
        store.showFeedback(`升级失败：${res.error || '未知错误'}`)
      }
    } finally {
      setEscalatingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        className="inline-flex w-fit items-center gap-1 rounded-lg border p-0.5 text-[11.5px]"
        style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
      >
        <button
          type="button"
          onClick={() => onChangeLane('team')}
          className="rounded-md px-2.5 py-1 font-medium transition-colors"
          style={
            lane === 'team'
              ? {
                  background: 'var(--th-bg-elevated)',
                  color: 'var(--th-text-primary)',
                  boxShadow: 'var(--th-shadow-sm)'
                }
              : { color: 'var(--th-text-muted)' }
          }
        >
          4-Agent 正式流水线（推荐）
        </button>
        <button
          type="button"
          onClick={() => onChangeLane('direct')}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors"
          style={
            lane === 'direct'
              ? { background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }
              : { color: 'var(--th-text-muted)' }
          }
        >
          <Zap className="size-3" />
          <span>快车道 · 跳过 Kiro 直连</span>
        </button>
      </div>

      {lane === 'direct' ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {DIRECT_AGENTS.map((ag) => {
              const active = directAgent === ag.id
              return (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => onChangeDirectAgent(ag.id)}
                  className="flex flex-col items-start gap-0.5 rounded-lg border px-2.5 py-2 text-left text-xs"
                  style={{
                    background: active ? 'var(--th-kiro-bg)' : 'var(--th-bg-subtle)',
                    borderColor: active ? 'var(--th-kiro)' : 'var(--th-border-hairline)'
                  }}
                >
                  <span className="font-semibold">{ag.label}</span>
                  <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
                    {ag.hint}
                  </span>
                </button>
              )
            })}
          </div>

          {sessions.length > 0 ? (
            <div
              className="flex flex-col gap-1.5 rounded-lg border px-3 py-2 text-[11px]"
              style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
                最近快车道直连会话（发现变复杂可一键升级）
              </span>
              {sessions.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between gap-2">
                  <span className="truncate" style={{ color: 'var(--th-text-muted)' }}>
                    <strong style={{ color: 'var(--th-text-primary)' }}>{rec.shortName}</strong> ·{' '}
                    {rec.prompt.slice(0, 48)}
                  </span>
                  {rec.escalatedTaskId ? (
                    <span className="shrink-0 text-[10.5px]" style={{ color: 'var(--th-cursor)' }}>
                      已升级 ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={escalatingId !== null}
                      onClick={() => void handleEscalate(rec)}
                      className="inline-flex shrink-0 items-center gap-0.5 font-semibold hover:underline"
                      style={{ color: 'var(--th-kiro)' }}
                    >
                      {escalatingId === rec.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <ArrowUpRight className="size-3" />
                      )}
                      <span>升为 4-Agent</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
