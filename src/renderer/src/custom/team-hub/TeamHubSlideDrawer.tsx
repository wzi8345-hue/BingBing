import React from 'react'
import { ArrowUpCircle, Loader2, Moon, Power, RefreshCw, Sun, X } from 'lucide-react'
import type { TeamHubAgentId } from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubInboxDrawer } from './TeamHubInboxDrawer'
import { TeamHubInstallParityCard } from './TeamHubInstallParityCard'
import { TeamHubModelConfigDrawer } from './TeamHubModelConfigDrawer'
import { TeamHubPatrolCard } from './TeamHubPatrolCard'
import { TeamHubProjectRulesEditor } from './TeamHubProjectRulesEditor'
import { TeamHubReceiptsPanel } from './TeamHubReceiptsPanel'
import { STUDIO_AGENTS, computeAgentQuota } from './team-hub-studio-model'
import { useTeamHubModelsStore } from './use-team-hub-models-store'
import { useTeamHubStore, type TeamHubDrawerKind } from './use-team-hub-store'
import { useUpstreamUpdateStore } from './use-upstream-update-store'

const PAIR_GROUPS: { title: string; subtitle: string; agents: TeamHubAgentId[] }[] = [
  {
    title: 'Pair A · 调度 ⇄ 方案互备',
    subtitle: '仅当钢铁侠与美国队长双端均达上限时才挂起方案线',
    agents: ['kiro', 'antigravity']
  },
  {
    title: 'Pair B · 执行 ⇄ 审查互备',
    subtitle: '仅当雷神与浩克双端均达上限时才挂起执行审查线',
    agents: ['codex', 'cursor']
  }
]

const SETTINGS_TABS: { id: TeamHubDrawerKind; label: string }[] = [
  { id: 'models', label: '模型' },
  { id: 'rules', label: '红线' },
  { id: 'ops', label: '巡检 · 账单' },
  { id: 'quota', label: '额度 · 更新' }
]

export function TeamHubSlideDrawer(): React.JSX.Element | null {
  const drawerKind = useTeamHubStore((s) => s.drawerKind)
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const autoStart = useTeamHubStore((s) => s.autoStart)
  const themeMode = useTeamHubStore((s) => s.themeMode)
  const setDrawerKind = useTeamHubStore((s) => s.setDrawerKind)
  const refreshFeishu = useTeamHubStore((s) => s.refreshFeishu)
  const toggleAutoStart = useTeamHubStore((s) => s.toggleAutoStart)
  const toggleThemeMode = useTeamHubStore((s) => s.toggleThemeMode)
  const modelsLoading = useTeamHubModelsStore((s) => s.loading)
  const hydrateModels = useTeamHubModelsStore((s) => s.hydrate)
  const updateStatus = useUpstreamUpdateStore((s) => s.status)

  if (!drawerKind) {
    return null
  }

  const isInbox = drawerKind === 'inbox' || drawerKind === 'feishu'
  const updatePhase = updateStatus?.phase ?? 'idle'
  const updateBusy =
    updatePhase === 'preflight' ||
    updatePhase === 'syncing' ||
    updatePhase === 'building' ||
    updatePhase === 'installing'
  const hasOfficialUpdate = updatePhase === 'available' && Boolean(updateStatus?.latestTag)

  return (
    <div
      className="fixed inset-x-0 top-[46px] bottom-0 z-40 flex justify-end bg-black/35 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setDrawerKind(null)
        }
      }}
    >
      <div
        className="flex h-full w-[min(460px,92vw)] flex-col border-l"
        style={{
          background: 'var(--th-bg-elevated)',
          borderColor: 'var(--th-border-default)',
          boxShadow: 'var(--th-shadow-md)'
        }}
      >
        <div
          className="flex h-[46px] shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: 'var(--th-border-hairline)' }}
        >
          <span className="text-[13.5px] font-semibold">
            {isInbox ? '待我处理 · 拍板 / 未合分支 / 飞书' : '饼饼 · 团队与偏好设置'}
          </span>
          <div className="flex items-center gap-1.5">
            {isInbox ? (
              <button
                type="button"
                onClick={() => void refreshFeishu()}
                className="th-btn-tool !px-2"
                title="刷新待办与飞书收件箱"
              >
                <RefreshCw className="size-3.5" />
              </button>
            ) : drawerKind === 'models' ? (
              <button
                type="button"
                disabled={modelsLoading}
                onClick={() => void hydrateModels(true)}
                className="th-btn-tool !px-2"
                title="重新实时探测 4 个 Agent 的最新模型目录"
              >
                <RefreshCw className={`size-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
              </button>
            ) : null}
            <button type="button" onClick={() => setDrawerKind(null)} className="th-btn-tool !px-2">
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {!isInbox ? (
          <div
            className="flex shrink-0 items-center gap-1 border-b px-4 py-2"
            style={{ borderColor: 'var(--th-border-hairline)' }}
          >
            {SETTINGS_TABS.map((tab) => {
              const active = drawerKind === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDrawerKind(tab.id)}
                  className="h-[27px] rounded-md border px-2.5 text-xs transition-colors"
                  style={{
                    background: active ? 'var(--th-kiro-bg)' : 'transparent',
                    borderColor: active ? 'var(--th-kiro)' : 'transparent',
                    color: active ? 'var(--th-kiro)' : 'var(--th-text-muted)',
                    fontWeight: active ? 600 : 500
                  }}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        ) : null}

        <div className="scrollbar-sleek flex flex-1 flex-col gap-3 overflow-y-auto p-4">
          {isInbox ? (
            <TeamHubInboxDrawer />
          ) : drawerKind === 'models' ? (
            <TeamHubModelConfigDrawer />
          ) : drawerKind === 'rules' ? (
            <TeamHubProjectRulesEditor />
          ) : drawerKind === 'ops' ? (
            <>
              <TeamHubPatrolCard />
              <TeamHubReceiptsPanel />
            </>
          ) : (
            <>
              {snapshot?.budget?.overallLine ? (
                <div
                  className="rounded-lg border px-3 py-2.5 text-xs leading-relaxed"
                  style={{
                    background: 'var(--th-bg-subtle)',
                    borderColor: 'var(--th-border-hairline)',
                    color: 'var(--th-text-secondary)'
                  }}
                >
                  {snapshot.budget.overallLine}
                </div>
              ) : null}

              {PAIR_GROUPS.map((group) => (
                <div key={group.title} className="th-surface-card flex flex-col gap-2.5">
                  <div>
                    <div className="text-[13px] font-semibold">{group.title}</div>
                    <div className="text-[11.5px]" style={{ color: 'var(--th-text-muted)' }}>
                      {group.subtitle}
                    </div>
                  </div>
                  {group.agents.map((id) => {
                    const meta = STUDIO_AGENTS[id]
                    const q = computeAgentQuota(id, snapshot?.budget?.agents?.[id])
                    return (
                      <div key={id} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium">{meta.fullName}</span>
                          <span
                            className="th-mono"
                            style={{
                              color: q.blocked ? 'var(--th-alert)' : 'var(--th-text-secondary)'
                            }}
                          >
                            {q.text}
                          </span>
                        </div>
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-full"
                          style={{ background: 'var(--th-bg-subtle)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(3, q.percent)}%`,
                              background: q.blocked ? 'var(--th-alert)' : meta.colorVar
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}

              <div className="th-surface-card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold">工作室外观主题</div>
                  <div className="text-[11.5px]" style={{ color: 'var(--th-text-muted)' }}>
                    当前：{themeMode === 'light' ? '冰瓷微光（浅色）' : '星穹暗（深色）'}
                  </div>
                </div>
                <button type="button" onClick={toggleThemeMode} className="th-btn-tool">
                  {themeMode === 'light' ? (
                    <>
                      <Moon className="size-3.5" />
                      <span>切换星穹暗</span>
                    </>
                  ) : (
                    <>
                      <Sun className="size-3.5" />
                      <span>切换冰瓷微光</span>
                    </>
                  )}
                </button>
              </div>

              <div className="th-surface-card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
                    <ArrowUpCircle className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
                    <span>同步官方 Orca 发版更新</span>
                  </div>
                  <div
                    className="th-mono mt-0.5 truncate text-[11px]"
                    style={{ color: 'var(--th-text-muted)' }}
                  >
                    当前基线 {updateStatus?.currentTag ?? 'v1.4.309'}
                    {hasOfficialUpdate ? ` → 最新 ${updateStatus?.latestTag}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (hasOfficialUpdate || updateBusy) {
                      useUpstreamUpdateStore.getState().setCardOpen(true)
                    } else {
                      void useUpstreamUpdateStore.getState().checkForUpdate(true)
                    }
                  }}
                  className={hasOfficialUpdate ? 'th-btn-primary' : 'th-btn-tool'}
                >
                  {updateBusy || updatePhase === 'checking' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ArrowUpCircle className="size-3.5" />
                  )}
                  <span>
                    {updateBusy
                      ? `更新中 ${updateStatus?.progressPercent ?? 0}%`
                      : hasOfficialUpdate
                        ? `立即更新`
                        : '检查更新'}
                  </span>
                </button>
              </div>

              <div className="th-surface-card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
                    <Power className="size-3.5" style={{ color: 'var(--th-cursor)' }} />
                    <span>macOS 开机自动启动「饼饼」</span>
                  </div>
                  <div
                    className="th-mono mt-0.5 truncate text-[11px]"
                    style={{ color: 'var(--th-text-muted)' }}
                  >
                    {autoStart?.enabled ? '已启用开机自启 ✓' : '未启用'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleAutoStart(!autoStart?.enabled)}
                  className={autoStart?.enabled ? 'th-btn-tool' : 'th-btn-primary'}
                >
                  {autoStart?.enabled ? '关闭自启' : '开启自启'}
                </button>
              </div>
              <TeamHubInstallParityCard />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
