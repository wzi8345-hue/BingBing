import React, { useEffect, useState } from 'react'
import { Check, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import type { TeamHubProjectRuleItem } from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'

export function TeamHubProjectRulesEditor(): React.JSX.Element {
  const overview = useTeamHubProjectsStore((s) => s.overview)
  const rulesByRepo = useTeamHubProjectsStore((s) => s.rulesByRepo)
  const repoPath = overview?.currentRepoPath || ''
  const currentProject = overview?.projects.find((p) => p.repoPath === repoPath)
  const snapshot = repoPath ? rulesByRepo[repoPath] : undefined

  const [newRuleText, setNewRuleText] = useState('')

  useEffect(() => {
    if (repoPath && !snapshot) {
      void useTeamHubProjectsStore.getState().loadRules(repoPath)
    }
  }, [repoPath, snapshot])

  const rules: TeamHubProjectRuleItem[] = snapshot?.rules ?? []

  const commitRules = (next: TeamHubProjectRuleItem[]): void => {
    if (!repoPath) {
      return
    }
    void useTeamHubProjectsStore.getState().saveRules(repoPath, next)
  }

  const handleAdd = (e: React.FormEvent): void => {
    e.preventDefault()
    const text = newRuleText.trim()
    if (!text) {
      return
    }
    commitRules([...rules, { id: `rule-${Date.now()}`, text, enabled: true }])
    setNewRuleText('')
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className="rounded-lg border px-3 py-2.5 text-xs leading-relaxed"
        style={{
          background: 'var(--th-bg-subtle)',
          borderColor: 'var(--th-border-hairline)',
          color: 'var(--th-text-secondary)'
        }}
      >
        <div
          className="mb-1 inline-flex items-center gap-1.5 font-semibold"
          style={{ color: 'var(--th-text-primary)' }}
        >
          <ShieldAlert className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
          <span>当前项目：{currentProject?.name || '未选择'}</span>
        </div>
        <div>
          以下已开启的项目红线与团队偏好，每次新开 Kiro 会话时会自动注入给 4 个
          Agent，无需反复叮嘱。
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
            style={{
              background: 'var(--th-bg-panel)',
              borderColor: rule.enabled ? 'var(--th-border-default)' : 'var(--th-border-hairline)',
              opacity: rule.enabled ? 1 : 0.65
            }}
          >
            <button
              type="button"
              onClick={() =>
                commitRules(
                  rules.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r))
                )
              }
              className="flex min-w-0 flex-1 items-start gap-2 text-left"
            >
              <span
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border"
                style={{
                  background: rule.enabled ? 'var(--th-kiro)' : 'transparent',
                  borderColor: rule.enabled ? 'var(--th-kiro)' : 'var(--th-border-default)',
                  color: '#fff'
                }}
              >
                {rule.enabled ? <Check className="size-3" strokeWidth={2.8} /> : null}
              </span>
              <span className="leading-relaxed" style={{ color: 'var(--th-text-primary)' }}>
                {rule.text}
              </span>
            </button>
            <button
              type="button"
              onClick={() => commitRules(rules.filter((r) => r.id !== rule.id))}
              className="rounded p-1 hover:bg-black/10"
              style={{ color: 'var(--th-text-muted)' }}
              title="删除此规则"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newRuleText}
          onChange={(e) => setNewRuleText(e.target.value)}
          placeholder="新增一条项目红线（如：涉及数仓必须跑真库对照）"
          className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
          style={{
            background: 'var(--th-bg-subtle)',
            borderColor: 'var(--th-border-default)',
            color: 'var(--th-text-primary)'
          }}
        />
        <button type="submit" disabled={!newRuleText.trim()} className="th-btn-primary !h-8 !px-3">
          <Plus className="size-3.5" />
          <span>添加</span>
        </button>
      </form>
    </div>
  )
}
