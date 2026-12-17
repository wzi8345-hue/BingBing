import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Loader2, RefreshCw, Sparkles, Zap } from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubModelOption
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useAppStore } from '@/store/index'
import { STUDIO_AGENTS } from './team-hub-studio-model'
import { resolveEffectiveAgentSelection, useTeamHubModelsStore } from './use-team-hub-models-store'

type TeamHubInlineModelPopoverProps = {
  agentId: TeamHubAgentId
  selectedTaskId: string
  displayLabel: string
  alignRight?: boolean
  isRunning: boolean
  hasLiveTerminal: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}

function pickEffortForModel(
  modelObj: TeamHubModelOption | undefined,
  currentEffort: string
): string {
  if (!modelObj || modelObj.efforts.length === 0) {
    return ''
  }
  if (currentEffort && modelObj.efforts.some((e) => e.value === currentEffort)) {
    return currentEffort
  }
  return modelObj.defaultEffort || modelObj.efforts[0]?.value || ''
}

export function TeamHubInlineModelPopover({
  agentId,
  selectedTaskId,
  displayLabel,
  alignRight = false,
  isRunning,
  hasLiveTerminal,
  open,
  onOpenChange
}: TeamHubInlineModelPopoverProps): React.JSX.Element {
  const config = useTeamHubModelsStore((s) => s.config)
  const loading = useTeamHubModelsStore((s) => s.loading)
  const savingAgent = useTeamHubModelsStore((s) => s.savingAgent)
  const hydrate = useTeamHubModelsStore((s) => s.hydrate)
  const saveAgentModel = useTeamHubModelsStore((s) => s.saveAgentModel)
  const orcaChoice = useAppStore((s) =>
    agentId !== 'kiro' ? s.settings?.agentLaunchChoices?.[agentId] : undefined
  )

  const [scope, setScope] = useState<'global' | 'task'>('global')
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    const handleOutside = (ev: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        onOpenChange(false)
      }
    }
    const handleKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        onOpenChange(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open, onOpenChange])

  const meta = STUDIO_AGENTS[agentId]
  const catalog = config?.catalogs[agentId]
  const effectiveScope: 'global' | 'task' = agentId === 'kiro' || !selectedTaskId ? 'global' : scope
  const { selection } = resolveEffectiveAgentSelection(
    config,
    agentId,
    effectiveScope === 'task' ? selectedTaskId : null
  )
  const shownSel =
    effectiveScope === 'task' ? selection : (config?.agents[agentId] ?? { model: '', effort: '' })
  const models = catalog?.models ?? []
  const effectiveModelId = shownSel.model || catalog?.cliDefaultModel || models[0]?.id || ''
  const activeModelObj = models.find((m) => m.id === effectiveModelId)
  const efforts = activeModelObj?.efforts ?? []
  const activeEffortValue = shownSel.model
    ? shownSel.effort
    : catalog?.cliDefaultEffort || activeModelObj?.defaultEffort || ''
  const isSaving = savingAgent === agentId
  const canLiveHotSwitch =
    hasLiveTerminal &&
    !isRunning &&
    (agentId === 'kiro' || agentId === 'cursor' || agentId === 'antigravity')

  const orcaMismatch =
    effectiveScope === 'global' &&
    agentId !== 'kiro' &&
    Boolean(
      orcaChoice?.model &&
      effectiveModelId &&
      (orcaChoice.model !== effectiveModelId ||
        (activeEffortValue && orcaChoice.options?.effort !== activeEffortValue))
    )

  const handleToggle = (e: React.MouseEvent): void => {
    e.stopPropagation()
    const nextOpen = !open
    onOpenChange(nextOpen)
    if (nextOpen && !loading) {
      void hydrate(true)
    }
  }

  const handleModelChange = (nextModel: string): void => {
    const nextObj = models.find((m) => m.id === nextModel)
    const nextEffort = nextModel ? pickEffortForModel(nextObj, activeEffortValue) : ''
    void saveAgentModel({
      scope: effectiveScope,
      taskId: selectedTaskId,
      agent: agentId,
      model: nextModel,
      effort: nextEffort,
      applyLive: true
    })
  }

  const handleEffortChange = (nextEffort: string): void => {
    const targetModel = shownSel.model || effectiveModelId
    if (!targetModel) {
      return
    }
    void saveAgentModel({
      scope: effectiveScope,
      taskId: selectedTaskId,
      agent: agentId,
      model: targetModel,
      effort: nextEffort,
      applyLive: true
    })
  }

  return (
    <div ref={wrapRef} className="relative min-w-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={handleToggle}
        title={`点击实时切换 ${meta.fullName} 的模型与推理强度`}
        className="th-mono inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-[10.3px] transition-colors hover:brightness-110"
        style={{
          background: open ? meta.bgVar : 'var(--th-bg-subtle)',
          borderColor: open ? meta.colorVar : 'var(--th-border-hairline)',
          color: open ? meta.colorVar : 'var(--th-text-secondary)'
        }}
      >
        {isSaving ? (
          <Loader2 className="size-2.5 shrink-0 animate-spin" />
        ) : (
          <Sparkles className="size-2.5 shrink-0 opacity-75" style={{ color: meta.colorVar }} />
        )}
        <span className="truncate">{displayLabel}</span>
        <ChevronDown className="size-2.5 shrink-0 opacity-70" />
      </button>

      {open ? (
        <div
          className={`absolute top-full z-40 mt-1.5 w-[310px] rounded-xl border p-3 shadow-xl ${
            alignRight ? 'right-0' : 'left-0'
          }`}
          style={{
            background: 'var(--th-bg-elevated)',
            borderColor: 'var(--th-border-default)',
            boxShadow: '0 18px 42px -12px rgba(0,0,0,0.45)'
          }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
              <span className="size-2 rounded-full" style={{ background: meta.colorVar }} />
              <span>{meta.fullName}</span>
            </span>
            <div className="flex items-center gap-1">
              {agentId !== 'kiro' && selectedTaskId ? (
                <button
                  type="button"
                  onClick={() => setScope((s) => (s === 'global' ? 'task' : 'global'))}
                  className="rounded border px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    background: 'var(--th-bg-subtle)',
                    borderColor: 'var(--th-border-hairline)',
                    color: 'var(--th-text-secondary)'
                  }}
                >
                  {effectiveScope === 'global' ? '全局' : '仅本任务'}
                </button>
              ) : null}
              <button
                type="button"
                disabled={loading}
                onClick={() => void hydrate(true)}
                className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px]"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-hairline)',
                  color: 'var(--th-text-secondary)'
                }}
                title="重新实时拉取最新模型列表"
              >
                <RefreshCw className={`size-2.5 ${loading ? 'animate-spin' : ''}`} />
                <span>刷新</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <select
              value={effectiveModelId}
              disabled={isSaving}
              onChange={(e) => handleModelChange(e.target.value)}
              className="w-full rounded-lg border px-2 py-1.5 text-[11.5px] focus:outline-none"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-default)',
                color: 'var(--th-text-primary)'
              }}
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id})
                  {typeof m.rateMultiplier === 'number' ? ` · ${m.rateMultiplier}x` : ''}
                </option>
              ))}
              {effectiveModelId && !models.some((m) => m.id === effectiveModelId) ? (
                <option value={effectiveModelId}>{effectiveModelId}</option>
              ) : null}
            </select>

            {efforts.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {efforts.map((choice) => {
                  const active = activeEffortValue === choice.value
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleEffortChange(choice.value)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors"
                      style={
                        active
                          ? {
                              background: meta.bgVar,
                              borderColor: meta.colorVar,
                              color: meta.colorVar
                            }
                          : {
                              background: 'var(--th-bg-subtle)',
                              borderColor: 'var(--th-border-hairline)',
                              color: 'var(--th-text-secondary)'
                            }
                      }
                    >
                      {active ? <Check className="size-2.5" /> : null}
                      <span>{choice.label}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
                当前所选模型使用内置自动推理强度
              </div>
            )}

            {orcaMismatch && orcaChoice ? (
              <div
                className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10.5px]"
                style={{
                  background: 'var(--th-kiro-bg)',
                  borderColor: 'rgba(217, 119, 6, 0.35)',
                  color: 'var(--th-kiro)'
                }}
              >
                <span className="truncate">
                  Orca 默认仍为 {orcaChoice.model}
                  {orcaChoice.options?.effort ? ` · ${orcaChoice.options.effort}` : ''}
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleEffortChange(activeEffortValue)}
                  className="shrink-0 rounded px-1.5 py-0.5 font-semibold underline"
                >
                  对齐
                </button>
              </div>
            ) : null}

            <div
              className="flex items-center gap-1.5 text-[10.5px] leading-snug"
              style={{ color: canLiveHotSwitch ? 'var(--th-cursor)' : 'var(--th-text-muted)' }}
            >
              <Zap className="size-3 shrink-0" />
              <span>
                {isRunning
                  ? '正在执行本轮：修改后会实时保存对齐，下轮/下次派发自动生效'
                  : canLiveHotSwitch
                    ? '终端在线空闲：点击即可实时热切当前终端并同步保存'
                    : '点击即实时落盘并同步底层 CLI 与 Orca 配置，下次派发立即可用'}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
