import { create } from 'zustand'
import type {
  TeamHubCreateSyncPresetInput,
  TeamHubFrameworkSyncOverview,
  TeamHubLaunchSyncInput,
  TeamHubLaunchSyncResult,
  TeamHubSyncVerificationResult,
  TeamHubUpdateSyncPresetInput
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubBranchesStore } from './use-team-hub-branches-store'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubSyncStoreState = {
  overview: TeamHubFrameworkSyncOverview | null
  modalOpen: boolean
  focusedPresetId: string | null
  loading: boolean
  launchingId: string | null
  savingId: string | null
  verifyingId: string | null
  verifications: Record<string, TeamHubSyncVerificationResult>
  lastError: string | null
  refresh: () => Promise<void>
  openModal: (presetId?: string | null) => void
  closeModal: () => void
  updatePreset: (input: TeamHubUpdateSyncPresetInput) => Promise<boolean>
  createPreset: (input: TeamHubCreateSyncPresetInput) => Promise<boolean>
  deletePreset: (presetId: string) => Promise<void>
  verifyPreset: (presetId: string) => Promise<void>
  setAutoRelay: (enabled: boolean) => Promise<void>
  enqueuePreset: (presetId: string) => Promise<void>
  removeQueued: (presetId: string) => Promise<void>
  clearQueue: () => Promise<void>
  launchSync: (input: TeamHubLaunchSyncInput) => Promise<TeamHubLaunchSyncResult>
  pickDirectory: (defaultPath?: string) => Promise<string | null>
  clearError: () => void
}

export const useTeamHubSyncStore = create<TeamHubSyncStoreState>((set, get) => ({
  overview: null,
  modalOpen: false,
  focusedPresetId: null,
  loading: false,
  launchingId: null,
  savingId: null,
  verifyingId: null,
  verifications: {},
  lastError: null,

  clearError: () => set({ lastError: null }),

  openModal: (presetId) => {
    set({ modalOpen: true, focusedPresetId: presetId ?? null, lastError: null })
    void get().refresh()
  },

  closeModal: () => {
    if (get().launchingId) {
      return
    }
    set({ modalOpen: false, focusedPresetId: null, lastError: null })
  },

  refresh: async () => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    set({ loading: true })
    try {
      const overview = await api.getFrameworkSyncOverview()
      set({ overview, loading: false, lastError: null })
    } catch (err) {
      set({ loading: false, lastError: err instanceof Error ? err.message : String(err) })
    }
  },

  updatePreset: async (input) => {
    const api = window.api?.teamHub
    if (!api) {
      return false
    }
    set({ savingId: input.id, lastError: null })
    try {
      const overview = await api.updateFrameworkSyncPreset(input)
      set({ overview, savingId: null })
      useTeamHubStore.getState().showFeedback('已保存固定任务本地路径与基线配置')
      return true
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      set({ savingId: null, lastError: msg })
      return false
    }
  },

  createPreset: async (input) => {
    const api = window.api?.teamHub
    if (!api) {
      return false
    }
    set({ savingId: '__new__', lastError: null })
    try {
      const overview = await api.createCustomSyncPreset(input)
      set({ overview, savingId: null })
      useTeamHubStore.getState().showFeedback(`已添加固定任务：${input.name}`)
      return true
    } catch (err) {
      set({ savingId: null, lastError: err instanceof Error ? err.message : String(err) })
      return false
    }
  },

  deletePreset: async (presetId) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    set({ savingId: presetId, lastError: null })
    try {
      const overview = await api.deleteCustomSyncPreset(presetId)
      set({ overview, savingId: null })
      useTeamHubStore.getState().showFeedback('已移除自定义固定任务')
    } catch (err) {
      set({ savingId: null, lastError: err instanceof Error ? err.message : String(err) })
    }
  },

  verifyPreset: async (presetId) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    set({ verifyingId: presetId, lastError: null })
    try {
      const res = await api.verifySyncPreset(presetId)
      set((s) => ({ verifyingId: null, verifications: { ...s.verifications, [presetId]: res } }))
      useTeamHubStore.getState().showFeedback(res.summary)
    } catch (err) {
      set({ verifyingId: null, lastError: err instanceof Error ? err.message : String(err) })
    }
  },

  setAutoRelay: async (enabled) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const queue = await api.setSyncAutoRelay(enabled)
    set((s) => ({ overview: s.overview ? { ...s.overview, queue } : s.overview }))
    useTeamHubStore
      .getState()
      .showFeedback(
        enabled ? '已开启队列自动接力：上一项完成后自动启动下一项' : '已关闭自动接力排队'
      )
  },

  enqueuePreset: async (presetId) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const queue = await api.enqueueSyncPreset(presetId)
    set((s) => ({ overview: s.overview ? { ...s.overview, queue } : s.overview }))
    useTeamHubStore.getState().showFeedback('已加入接力等待队列')
  },

  removeQueued: async (presetId) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const queue = await api.removeQueuedSyncPreset(presetId)
    set((s) => ({ overview: s.overview ? { ...s.overview, queue } : s.overview }))
  },

  clearQueue: async () => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const queue = await api.clearSyncQueue()
    set((s) => ({ overview: s.overview ? { ...s.overview, queue } : s.overview }))
  },

  pickDirectory: async (defaultPath) => {
    const api = window.api?.teamHub
    return api ? api.pickDirectoryForSync(defaultPath) : null
  },

  launchSync: async (input) => {
    const api = window.api?.teamHub
    if (!api) {
      return { ok: false, presetId: input.presetId, error: 'Team Hub IPC 未就绪' }
    }
    set({ launchingId: input.presetId, lastError: null })
    try {
      const res = await api.launchFrameworkSync(input)
      if (!res.ok) {
        const msg = res.error || '发起固定任务失败'
        set({ launchingId: null, lastError: msg })
        useTeamHubStore.getState().showFeedback(`启动失败：${msg.slice(0, 80)}`)
        return res
      }
      if (res.queued) {
        set({ launchingId: null, lastError: null })
        useTeamHubStore.getState().showFeedback(res.output || '已加入自动接力队列')
        await get().refresh()
        return res
      }
      set({ launchingId: null, modalOpen: false, focusedPresetId: null, lastError: null })
      const teamStore = useTeamHubStore.getState()
      if (res.taskId) {
        teamStore.bindNewTaskView(res.taskId)
      } else {
        teamStore.cancelNewTaskDraft()
      }
      const presetName =
        get().overview?.items.find((item) => item.preset.id === input.presetId)?.preset.name ||
        input.presetId
      teamStore.showFeedback(`已开启固定任务会话：${presetName}`)
      await Promise.all([
        teamStore.refreshAll(res.taskId ?? undefined),
        useTeamHubProjectsStore.getState().hydrate(),
        get().refresh()
      ])
      if (res.projectPath) {
        void useTeamHubBranchesStore.getState().refresh(res.projectPath)
      }
      return res
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      set({ launchingId: null, lastError: msg })
      return { ok: false, presetId: input.presetId, error: msg }
    }
  }
}))
