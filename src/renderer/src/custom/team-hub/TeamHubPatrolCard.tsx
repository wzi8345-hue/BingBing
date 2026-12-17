import React, { useEffect, useState } from 'react'
import { BellRing, Loader2, Play, Save } from 'lucide-react'
import type {
  TeamHubPatrolConfig,
  TeamHubPatrolRunResult
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubStore } from './use-team-hub-store'

export function TeamHubPatrolCard(): React.JSX.Element {
  const [cfg, setCfg] = useState<TeamHubPatrolConfig | null>(null)
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState(false)
  const [lastResult, setLastResult] = useState<TeamHubPatrolRunResult | null>(null)

  useEffect(() => {
    void window.api?.teamHub?.getPatrolConfig().then((res) => {
      if (res) {
        setCfg(res)
      }
    })
  }, [])

  const handleSave = async (): Promise<void> => {
    if (!cfg || !window.api?.teamHub) {
      return
    }
    setSaving(true)
    try {
      const next = await window.api.teamHub.savePatrolConfig(cfg)
      setCfg(next)
      useTeamHubStore.getState().showFeedback('已保存定时巡检与飞书推送设置')
    } finally {
      setSaving(false)
    }
  }

  const handleRunNow = async (): Promise<void> => {
    if (!window.api?.teamHub || running) {
      return
    }
    setRunning(true)
    try {
      const res = await window.api.teamHub.runPatrolNow()
      setLastResult(res)
      setCfg((prev) => (prev ? { ...prev, lastRunAt: res.ranAt, lastSummary: res.summary } : prev))
      useTeamHubStore.getState().showFeedback(res.summary)
    } finally {
      setRunning(false)
    }
  }

  if (!cfg) {
    return (
      <div className="th-surface-card flex items-center gap-2 text-xs">
        <Loader2 className="size-3.5 animate-spin" />
        <span>正在加载巡检配置...</span>
      </div>
    )
  }

  return (
    <div className="th-surface-card flex flex-col gap-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          <BellRing className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
          <span>定时巡检 & 飞书主动推送</span>
        </span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px]">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
            className="size-3.5 accent-amber-500"
          />
          <span>{cfg.enabled ? '已开启' : '已暂停'}</span>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            每日固定巡检时刻（0–23，留空按间隔）
          </span>
          <input
            type="number"
            min={0}
            max={23}
            value={cfg.dailyHour ?? ''}
            onChange={(e) =>
              setCfg({
                ...cfg,
                dailyHour:
                  e.target.value === '' ? null : Math.max(0, Math.min(23, Number(e.target.value)))
              })
            }
            placeholder="如 18"
            className="th-mono rounded-md border bg-transparent px-2 py-1 focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            轮询间隔（分钟，未设时刻时生效）
          </span>
          <input
            type="number"
            min={15}
            max={1440}
            value={cfg.intervalMinutes}
            onChange={(e) =>
              setCfg({ ...cfg, intervalMinutes: Math.max(15, Number(e.target.value) || 180) })
            }
            className="th-mono rounded-md border bg-transparent px-2 py-1 focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
          飞书自定义机器人 Webhook URL（选填，留空仅发 macOS 桌面通知）
        </span>
        <input
          type="text"
          value={cfg.feishuWebhookUrl}
          onChange={(e) => setCfg({ ...cfg, feishuWebhookUrl: e.target.value })}
          placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
          className="th-mono rounded-md border bg-transparent px-2 py-1 text-[11px] focus:outline-none"
          style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
        />
      </label>

      <div className="flex flex-wrap gap-3 text-[11px]">
        <label className="inline-flex cursor-pointer items-center gap-1">
          <input
            type="checkbox"
            checked={cfg.notifyOnGap}
            onChange={(e) => setCfg({ ...cfg, notifyOnGap: e.target.checked })}
            className="accent-amber-500"
          />
          <span>框架有新提交差距</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1">
          <input
            type="checkbox"
            checked={cfg.notifyOnStall}
            onChange={(e) => setCfg({ ...cfg, notifyOnStall: e.target.checked })}
            className="accent-amber-500"
          />
          <span>Agent 卡死/异常</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1">
          <input
            type="checkbox"
            checked={cfg.notifyOnFinish}
            onChange={(e) => setCfg({ ...cfg, notifyOnFinish: e.target.checked })}
            className="accent-amber-500"
          />
          <span>任务阶段完工</span>
        </label>
      </div>

      {cfg.lastSummary ? (
        <div
          className="rounded-lg border px-2.5 py-2 text-[11px]"
          style={{
            background: 'var(--th-bg-subtle)',
            borderColor: 'var(--th-border-hairline)',
            color: 'var(--th-text-secondary)'
          }}
        >
          <div>
            <strong>上次巡检</strong>（{cfg.lastRunAt || '刚刚'}）：{cfg.lastSummary}
          </div>
          {lastResult?.feishuSent ? (
            <div className="mt-0.5 text-[10.5px]" style={{ color: 'var(--th-cursor)' }}>
              已同步推送至飞书群卡片 ✓
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={running}
          onClick={() => void handleRunNow()}
          className="th-btn-tool !h-7 !px-2.5 !text-[11px]"
        >
          {running ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
          <span>立即巡检</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="th-btn-primary !h-7 !px-3 !text-[11px]"
        >
          {saving ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
          <span>保存设置</span>
        </button>
      </div>
    </div>
  )
}
