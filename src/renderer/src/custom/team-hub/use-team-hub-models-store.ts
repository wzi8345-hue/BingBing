import { create } from 'zustand'
import type {
  TeamHubAgentId,
  TeamHubAgentModelSelection,
  TeamHubModelConfigSnapshot,
  TeamHubSaveModelConfigInput
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useAppStore } from '@/store/index'
import { isKiroActivelyRunning, isWorkerActivelyRunning } from './team-hub-studio-model'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubModelsStoreState = {
  config: TeamHubModelConfigSnapshot | null
  loading: boolean
  savingAgent: TeamHubAgentId | null
  error: string | null
  hydrate: (forceRefresh?: boolean) => Promise<void>
  saveAgentModel: (input: TeamHubSaveModelConfigInput) => Promise<boolean>
}

export function resolveEffectiveAgentSelection(
  config: TeamHubModelConfigSnapshot | null,
  agent: TeamHubAgentId,
  taskId?: string | null
): { selection: TeamHubAgentModelSelection; isTaskOverride: boolean } {
  if (!config) {
    return { selection: { model: '', effort: '' }, isTaskOverride: false }
  }
  const tid = taskId?.trim() || ''
  const taskOverride = tid && agent !== 'kiro' ? config.taskOverrides[tid]?.[agent] : undefined
  if (taskOverride) {
    return { selection: taskOverride, isTaskOverride: true }
  }
  return {
    selection: config.agents[agent] || { model: '', effort: '' },
    isTaskOverride: false
  }
}

function syncOrcaAgentLaunchChoice(
  agent: Exclude<TeamHubAgentId, 'kiro'>,
  model: string,
  effort: string
): void {
  const appState = useAppStore.getState()
  const prevChoices = appState.settings?.agentLaunchChoices ?? {}
  const nextChoices = { ...prevChoices }
  if (model) {
    const prevOpts = { ...prevChoices[agent]?.options }
    if (effort) {
      prevOpts.effort = effort
    } else {
      delete prevOpts.effort
    }
    nextChoices[agent] = {
      model,
      ...(Object.keys(prevOpts).length > 0 ? { options: prevOpts } : {})
    }
  } else {
    delete nextChoices[agent]
  }
  void appState.updateSettings({ agentLaunchChoices: nextChoices })
}

function resolveLiveAgentTerminal(agent: TeamHubAgentId): {
  handle: string | null
  busy: boolean
} {
  const snap = useTeamHubStore.getState().snapshot
  if (!snap) {
    return { handle: null, busy: false }
  }
  const out = snap.agentOutputs.find((o) => o.id === agent)
  if (agent === 'kiro') {
    const handle = out?.handle || snap.coordinator?.handle || null
    const connected = Boolean(handle && !out?.sessionEnded && !snap.coordinator?.sessionEnded)
    return { handle: connected ? handle : null, busy: isKiroActivelyRunning(snap) }
  }
  const worker = snap.workers.find((w) => w.agent.toLowerCase() === agent)
  const handle = out?.live ? out.handle || worker?.handle || null : null
  const busy = isWorkerActivelyRunning(out)
  return { handle, busy }
}

export const useTeamHubModelsStore = create<TeamHubModelsStoreState>((set) => ({
  config: null,
  loading: false,
  savingAgent: null,
  error: null,

  hydrate: async (forceRefresh = false) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    set({ loading: true, error: null })
    try {
      const config = await api.getModelConfig(forceRefresh)
      set({ config, loading: false, error: null })
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err)
      })
    }
  },

  saveAgentModel: async (input) => {
    const api = window.api?.teamHub
    if (!api) {
      return false
    }
    set({ savingAgent: input.agent, error: null })
    try {
      const liveInfo = resolveLiveAgentTerminal(input.agent)
      const config = await api.saveModelConfig({
        ...input,
        liveTerminalHandle: input.liveTerminalHandle ?? liveInfo.handle,
        agentBusy: input.agentBusy ?? liveInfo.busy,
        applyLive: input.applyLive ?? true
      })
      set({ config, savingAgent: null, error: null })
      if (input.scope === 'global' && input.agent !== 'kiro') {
        syncOrcaAgentLaunchChoice(input.agent, input.model, input.effort)
      }
      const label = `${input.model || 'CLI 默认'}${input.effort ? ` · ${input.effort}` : ''}`
      const msg = input.clearTaskOverride
        ? '已恢复继承全局默认模型配置'
        : config.liveSwitch?.detail
          ? `${label} — ${config.liveSwitch.detail}`
          : `模型配置已更新：${label}`
      useTeamHubStore.getState().showFeedback(msg)
      return true
    } catch (err) {
      set({
        savingAgent: null,
        error: err instanceof Error ? err.message : String(err)
      })
      return false
    }
  }
}))
