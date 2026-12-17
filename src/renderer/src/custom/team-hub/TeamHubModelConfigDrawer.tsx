import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Cpu, Loader2, RefreshCw, RotateCcw, Sparkles } from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubModelOption
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useAppStore } from '@/store/index'
import { AGENT_ORDER, STUDIO_AGENTS, resolveStudioAgents } from './team-hub-studio-model'
import { resolveEffectiveAgentSelection, useTeamHubModelsStore } from './use-team-hub-models-store'
import { useTeamHubStore } from './use-team-hub-store'

type ScopeMode = 'task' | 'global'

function pickNextEffort(modelObj: TeamHubModelOption | undefined, prevEffort: string): string {
  if (!modelObj || modelObj.efforts.length === 0) {
    return ''
  }
  if (prevEffort && modelObj.efforts.some((e) => e.value === prevEffort)) {
    return prevEffort
  }
  return modelObj.defaultEffort || modelObj.efforts[0]?.value || ''
}

export function TeamHubModelConfigDrawer(): React.JSX.Element {
  const snapshot = useTeamHubStore((s) => s.snapshot)
  const fallbackLogs = useTeamHubStore((s) => s.fallbackLogs)
  const orcaLaunchChoices = useAppStore((s) => s.settings?.agentLaunchChoices)
  const config = useTeamHubModelsStore((s) => s.config)
  const loading = useTeamHubModelsStore((s) => s.loading)
  const savingAgent = useTeamHubModelsStore((s) => s.savingAgent)
  const error = useTeamHubModelsStore((s) => s.error)
  const hydrate = useTeamHubModelsStore((s) => s.hydrate)
  const saveAgentModel = useTeamHubModelsStore((s) => s.saveAgentModel)

  const selectedTaskId = snapshot?.selectedTaskId || snapshot?.stateTaskId || ''
  const selectedTask = snapshot?.tasks.find((t) => t.id === selectedTaskId)
  const taskLabel = selectedTask?.name || snapshot?.sendTarget?.name || selectedTaskId
  const [scope, setScope] = useState<ScopeMode>('global')
  const studioCards = useMemo(
    () => resolveStudioAgents(snapshot, fallbackLogs),
    [snapshot, fallbackLogs]
  )

  useEffect(() => {
    void hydrate(true)
  }, [hydrate])

  useEffect(() => {
    if (!selectedTaskId && scope === 'task') {
      setScope('global')
    }
  }, [selectedTaskId, scope])

  if (loading && !config) {
    return (
      <div className="th-surface-card flex items-center gap-2.5 py-6 text-xs">
        <Loader2 className="size-4 animate-spin" style={{ color: 'var(--th-kiro)' }} />
        <span>正在实时探测 4 个 Agent（Kiro / Agy / Codex / Cursor）支持的模型与推理档位...</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Scope Switcher */}
      <div className="th-surface-card flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Cpu className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
            <span>生效范围</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void hydrate(true)}
              className="th-btn-tool !h-7 !px-2 !text-[11px]"
              title="重新实时探测 4 个 Agent CLI 可用模型"
            >
              <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
              <span>刷新模型</span>
            </button>
            <div
              className="inline-flex rounded-lg border p-0.5 text-[11.5px]"
              style={{
                background: 'var(--th-bg-subtle)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              <button
                type="button"
                onClick={() => setScope('global')}
                className="rounded-md px-2.5 py-1 font-medium transition-colors"
                style={
                  scope === 'global'
                    ? { background: 'var(--th-bg-elevated)', color: 'var(--th-text-primary)' }
                    : { color: 'var(--th-text-muted)' }
                }
              >
                全局默认
              </button>
              {selectedTaskId ? (
                <button
                  type="button"
                  onClick={() => setScope('task')}
                  className="rounded-md px-2.5 py-1 font-medium transition-colors"
                  style={
                    scope === 'task'
                      ? { background: 'var(--th-bg-elevated)', color: 'var(--th-text-primary)' }
                      : { color: 'var(--th-text-muted)' }
                  }
                >
                  仅当前任务
                </button>
              ) : null}
            </div>
          </div>
        </div>
        <div className="text-[11.5px] leading-relaxed" style={{ color: 'var(--th-text-muted)' }}>
          {scope === 'task' && selectedTaskId
            ? `当前任务「${taskLabel}」的专属模型与推理档位覆盖（保存后写入 ~/.orca/team-models.json，下一次阶段派发立即生效；钢铁侠 Kiro 同步写入本地 CLI 全局配置，新开任务生效）。`
            : '作为全部新建任务的默认模型与推理策略；可随时针对单个复杂任务切到「仅当前任务」单独调高档位。'}
        </div>
      </div>

      {error ? (
        <div
          className="rounded-lg border px-3 py-2 text-xs"
          style={{
            background: 'var(--th-alert-bg)',
            borderColor: 'rgba(225, 29, 72, 0.35)',
            color: 'var(--th-alert)'
          }}
        >
          探测或保存模型配置时出现异常：{error}
        </div>
      ) : null}

      {/* Per-Agent Cards */}
      {AGENT_ORDER.map((agentId: TeamHubAgentId) => {
        const meta = STUDIO_AGENTS[agentId]
        const catalog = config?.catalogs[agentId]
        const effectiveScope: ScopeMode = agentId === 'kiro' ? 'global' : scope
        const { selection, isTaskOverride } = resolveEffectiveAgentSelection(
          config,
          agentId,
          effectiveScope === 'task' ? selectedTaskId : null
        )
        const globalSel = config?.agents[agentId] ?? { model: '', effort: '' }
        const shownSel = effectiveScope === 'task' ? selection : globalSel
        const models = catalog?.models ?? []
        const effectiveModelId = shownSel.model || catalog?.cliDefaultModel || models[0]?.id || ''
        const activeModelObj = models.find((m) => m.id === effectiveModelId)
        const efforts = activeModelObj?.efforts ?? []
        const activeEffortValue = shownSel.model
          ? shownSel.effort
          : catalog?.cliDefaultEffort || activeModelObj?.defaultEffort || ''
        const isSaving = savingAgent === agentId
        const orcaChoice = agentId !== 'kiro' ? orcaLaunchChoices?.[agentId] : undefined
        const orcaMismatch =
          effectiveScope === 'global' &&
          agentId !== 'kiro' &&
          Boolean(
            orcaChoice?.model &&
            effectiveModelId &&
            (orcaChoice.model !== effectiveModelId ||
              (activeEffortValue && orcaChoice.options?.effort !== activeEffortValue))
          )
        const liveCard = studioCards[agentId]
        const liveModelText = liveCard?.statusKey === 'running' ? liveCard.activity.modelLabel : ''
        const defaultLabel = catalog?.cliDefaultModel
          ? `跟随 CLI 默认 (${catalog.cliDefaultModel}${catalog.cliDefaultEffort ? ` · ${catalog.cliDefaultEffort}` : ''})`
          : '跟随本机 CLI 默认'

        const handleModelChange = (nextModel: string): void => {
          const nextObj = models.find((m) => m.id === nextModel)
          const nextEffort = nextModel ? pickNextEffort(nextObj, activeEffortValue) : ''
          void saveAgentModel({
            scope: effectiveScope,
            taskId: selectedTaskId,
            agent: agentId,
            model: nextModel,
            effort: nextEffort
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
            effort: nextEffort
          })
        }

        return (
          <div key={agentId} className="th-surface-card flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: meta.colorVar }}
                  />
                  <span>{meta.fullName}</span>
                  {isTaskOverride && effectiveScope === 'task' ? (
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ background: meta.bgVar, color: meta.colorVar }}
                    >
                      本任务覆盖
                    </span>
                  ) : null}
                  {isSaving ? (
                    <Loader2 className="size-3 animate-spin" style={{ color: meta.colorVar }} />
                  ) : null}
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                  {meta.roleLabel} · 共 {models.length} 个实测可用模型
                </div>
              </div>

              {isTaskOverride && effectiveScope === 'task' ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    void saveAgentModel({
                      scope: 'task',
                      taskId: selectedTaskId,
                      agent: agentId,
                      model: '',
                      effort: '',
                      clearTaskOverride: true
                    })
                  }
                  className="th-btn-tool !h-6 !px-2 !text-[11px]"
                  title="清除本任务覆盖，恢复继承全局默认"
                >
                  <RotateCcw className="size-3" />
                  <span>恢复全局</span>
                </button>
              ) : null}
            </div>

            {/* Model Select */}
            <label className="flex flex-col gap-1">
              <span
                className="text-[11px] font-medium"
                style={{ color: 'var(--th-text-secondary)' }}
              >
                模型（Model）
              </span>
              <select
                value={shownSel.model}
                disabled={isSaving}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-default)',
                  color: 'var(--th-text-primary)'
                }}
              >
                {agentId !== 'kiro' ? <option value="">{defaultLabel}</option> : null}
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id})
                    {typeof m.rateMultiplier === 'number' ? ` · ${m.rateMultiplier}x cr` : ''}
                    {m.isDefault ? ' [默认]' : ''}
                  </option>
                ))}
                {shownSel.model && !models.some((m) => m.id === shownSel.model) ? (
                  <option value={shownSel.model}>{shownSel.model}（当前已存）</option>
                ) : null}
              </select>
            </label>

            {/* Reasoning Effort Pills */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span
                  className="inline-flex items-center gap-1 font-medium"
                  style={{ color: 'var(--th-text-secondary)' }}
                >
                  <Sparkles className="size-3" style={{ color: meta.colorVar }} />
                  <span>推理模式（Reasoning Effort）</span>
                </span>
                {activeEffortValue ? (
                  <span className="th-mono text-[10.5px]" style={{ color: meta.colorVar }}>
                    {activeEffortValue}
                  </span>
                ) : null}
              </div>

              {efforts.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {efforts.map((choice) => {
                    const active = activeEffortValue === choice.value
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleEffortChange(choice.value)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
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
                        {active ? <Check className="size-3" /> : null}
                        <span>{choice.label}</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
                  所选模型「{activeModelObj?.label || effectiveModelId}
                  」使用内置自动推理档位，无需额外指定 `--effort`。
                </div>
              )}
            </div>

            {orcaMismatch && orcaChoice ? (
              <div
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
                style={{
                  background: 'var(--th-kiro-bg)',
                  borderColor: 'rgba(217, 119, 6, 0.35)',
                  color: 'var(--th-kiro)'
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>
                    Orca 底层默认仍为 {orcaChoice.model}
                    {orcaChoice.options?.effort ? ` · ${orcaChoice.options.effort}` : ''}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleEffortChange(activeEffortValue)}
                  className="th-btn-tool !h-6 !px-2 !text-[10.5px]"
                >
                  立即对齐
                </button>
              </div>
            ) : null}

            {liveModelText ? (
              <div className="text-[11px]" style={{ color: 'var(--th-text-secondary)' }}>
                运行中工人当前模型：<span className="th-mono font-medium">{liveModelText}</span>
                （修改后下次阶段派发生效）
              </div>
            ) : null}

            {catalog?.error ? (
              <div className="text-[11px]" style={{ color: 'var(--th-alert)' }}>
                探测警告：{catalog.error}
              </div>
            ) : null}

            <div
              className="text-[10.8px] leading-relaxed"
              style={{ color: 'var(--th-text-muted)' }}
            >
              {catalog?.applyHint}
            </div>
          </div>
        )
      })}
    </div>
  )
}
