import React from 'react'
import { Cpu, ShieldAlert } from 'lucide-react'
import { AGENT_ORDER, STUDIO_AGENTS } from './team-hub-studio-model'
import { resolveEffectiveAgentSelection, useTeamHubModelsStore } from './use-team-hub-models-store'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubModelPreviewBarProps = {
  activeRulesCount: number
  disabled: boolean
}

export function TeamHubModelPreviewBar({
  activeRulesCount,
  disabled
}: TeamHubModelPreviewBarProps): React.JSX.Element {
  const modelConfig = useTeamHubModelsStore((s) => s.config)

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11.5px]"
      style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span style={{ color: 'var(--th-text-muted)' }}>当前模型配置：</span>
        {AGENT_ORDER.map((id) => {
          const meta = STUDIO_AGENTS[id]
          const { selection } = resolveEffectiveAgentSelection(modelConfig, id)
          const label = selection.model
            ? `${selection.model}${selection.effort ? `/${selection.effort}` : ''}`
            : '默认'
          return (
            <span
              key={id}
              className="th-mono inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.8px]"
              style={{ background: meta.bgVar, color: meta.colorVar }}
            >
              <strong>{meta.shortName}</strong>
              <span>{label}</span>
            </span>
          )
        })}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => useTeamHubStore.getState().setDrawerKind('rules')}
          className="th-btn-tool !h-6 !px-2 !text-[11px]"
        >
          <ShieldAlert className="size-3" style={{ color: 'var(--th-kiro)' }} />
          <span>项目红线 ({activeRulesCount})</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => useTeamHubStore.getState().setDrawerKind('models')}
          className="th-btn-tool !h-6 !px-2 !text-[11px]"
        >
          <Cpu className="size-3" />
          <span>调整模型</span>
        </button>
      </div>
    </div>
  )
}
