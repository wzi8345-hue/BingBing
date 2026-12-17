import { create } from 'zustand'
import type {
  TeamHubAgentId,
  TeamHubAutoStartStatus,
  TeamHubBoardSnapshot,
  TeamHubFeishuSnapshot,
  TeamHubIntervention,
  TeamHubPlanBundle,
  TeamHubThemeMode
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useAppStore } from '@/store/index'
import { STUDIO_AGENTS } from './team-hub-agent-metrics'
import {
  computeSnapshotTransition,
  readSavedTeamHubTheme,
  saveTeamHubTheme
} from './team-hub-store-helpers'

export type TeamHubInspectorTab = 'relay' | 'transcript' | 'mail' | 'children' | 'plans'
export type TeamHubDrawerKind = 'inbox' | 'feishu' | 'quota' | 'models' | 'rules' | 'ops' | null

type TeamHubStoreState = {
  snapshot: TeamHubBoardSnapshot | null
  feishu: TeamHubFeishuSnapshot | null
  planBundle: TeamHubPlanBundle | null
  fallbackLogs: Partial<Record<TeamHubAgentId, string>>
  autoStart: TeamHubAutoStartStatus | null
  loading: boolean
  cliBusy: boolean
  viewedTaskId: string | null
  draftNewSession: boolean
  themeMode: TeamHubThemeMode
  taskRailOpen: boolean
  selectedAgent: TeamHubAgentId
  selectedDocName: string | null
  inspectorOpen: boolean
  inspectorFullscreen: boolean
  inspectorTab: TeamHubInspectorTab
  drawerKind: TeamHubDrawerKind
  lastAutoPoppedKey: string | null
  dismissedIds: string[]
  seenInterventionIds: string[]
  modalIntervention: TeamHubIntervention | null
  toastIntervention: TeamHubIntervention | null
  feedbackMessage: string | null
  toggleThemeMode: () => void
  setTaskRailOpen: (open: boolean) => void
  inspectAgent: (agent: TeamHubAgentId, tab?: TeamHubInspectorTab, docName?: string) => void
  setInspectorOpen: (open: boolean) => void
  setInspectorFullscreen: (full: boolean) => void
  setInspectorTab: (tab: TeamHubInspectorTab) => void
  setSelectedDocName: (name: string | null) => void
  setDrawerKind: (kind: TeamHubDrawerKind) => void
  showFeedback: (msg: string) => void
  openInterventionModal: (item: TeamHubIntervention) => void
  closeInterventionModal: () => void
  dismissIntervention: (id: string) => void
  hideToast: () => void
  refreshAll: (taskId?: string) => Promise<void>
  refreshFeishu: () => Promise<void>
  refreshAgentLog: (agent: TeamHubAgentId) => Promise<void>
  refreshPlanBundle: (taskId?: string) => Promise<void>
  runCliCommand: (line: string) => Promise<{ ok: boolean; message: string }>
  selectTask: (taskId: string) => Promise<void>
  openNewTaskDraft: () => void
  cancelNewTaskDraft: () => void
  bindNewTaskView: (taskId: string) => void
  ensureBoard: () => Promise<void>
  toggleAutoStart: (enabled: boolean) => Promise<void>
  ingestSnapshot: (snapshot: TeamHubBoardSnapshot) => void
}

let feedbackTimer: ReturnType<typeof setTimeout> | null = null

export const useTeamHubStore = create<TeamHubStoreState>((set, get) => ({
  snapshot: null,
  feishu: null,
  planBundle: null,
  fallbackLogs: {},
  autoStart: null,
  loading: false,
  cliBusy: false,
  viewedTaskId: null,
  draftNewSession: false,
  themeMode: readSavedTeamHubTheme(),
  taskRailOpen: true,
  selectedAgent: 'kiro',
  selectedDocName: null,
  inspectorOpen: true,
  inspectorFullscreen: false,
  inspectorTab: 'transcript',
  drawerKind: null,
  lastAutoPoppedKey: null,
  dismissedIds: [],
  seenInterventionIds: [],
  modalIntervention: null,
  toastIntervention: null,
  feedbackMessage: null,

  toggleThemeMode: () => {
    const next: TeamHubThemeMode = get().themeMode === 'light' ? 'dark' : 'light'
    saveTeamHubTheme(next)
    set({ themeMode: next })
  },

  setTaskRailOpen: (open) => set({ taskRailOpen: open }),

  inspectAgent: (agent, tab, docName) => {
    set((s) => ({
      selectedAgent: agent,
      inspectorOpen: true,
      inspectorTab: tab ?? s.inspectorTab,
      ...(docName !== undefined ? { selectedDocName: docName } : {})
    }))
    if (tab === 'plans') {
      void get().refreshPlanBundle()
    } else if (agent !== 'kiro') {
      void get().refreshAgentLog(agent)
    }
  },

  setInspectorOpen: (open) =>
    set((s) => ({
      inspectorOpen: open,
      inspectorFullscreen: open ? s.inspectorFullscreen : false
    })),
  setInspectorFullscreen: (full) => set({ inspectorOpen: true, inspectorFullscreen: full }),
  setInspectorTab: (tab) => {
    set({ inspectorTab: tab })
    if (tab === 'plans') {
      void get().refreshPlanBundle()
    }
  },
  setSelectedDocName: (name) => set({ selectedDocName: name }),
  setDrawerKind: (kind) => {
    set({ drawerKind: kind })
    if (kind === 'feishu' || kind === 'inbox') {
      void get().refreshFeishu()
    }
  },

  showFeedback: (msg) => {
    if (feedbackTimer) {
      clearTimeout(feedbackTimer)
    }
    set({ feedbackMessage: msg })
    feedbackTimer = setTimeout(() => set({ feedbackMessage: null }), 4200)
  },

  openInterventionModal: (item) => set({ modalIntervention: item, toastIntervention: null }),
  closeInterventionModal: () => set({ modalIntervention: null }),
  dismissIntervention: (id) => {
    set((s) => ({
      dismissedIds: s.dismissedIds.includes(id) ? s.dismissedIds : [...s.dismissedIds, id],
      modalIntervention: s.modalIntervention?.id === id ? null : s.modalIntervention,
      toastIntervention: s.toastIntervention?.id === id ? null : s.toastIntervention
    }))
  },
  hideToast: () => set({ toastIntervention: null }),

  ingestSnapshot: (snapshot) => {
    const prev = get()
    const snapTaskId = snapshot.selectedTaskId || snapshot.stateTaskId || ''
    if (prev.viewedTaskId && snapTaskId && snapTaskId !== prev.viewedTaskId) {
      return
    }
    const tx = computeSnapshotTransition({
      prevSnapshot: prev.snapshot,
      nextSnapshot: snapshot,
      seenInterventionIds: prev.seenInterventionIds,
      dismissedIds: prev.dismissedIds,
      modalIntervention: prev.modalIntervention,
      toastIntervention: prev.toastIntervention,
      lastAutoPoppedKey: prev.lastAutoPoppedKey,
      isTeamHubActiveView: useAppStore.getState().activeView === 'team-hub'
    })
    if (tx.notifyLatest) {
      void window.api?.teamHub?.notifyIntervention(tx.notifyLatest.title, tx.notifyLatest.summary)
    }
    set({
      snapshot,
      ...(tx.taskChanged ? { planBundle: null, fallbackLogs: {}, selectedDocName: null } : {}),
      seenInterventionIds: tx.nextSeen,
      modalIntervention: tx.nextModal,
      toastIntervention: tx.nextToast,
      ...tx.autoPopPatch
    })
    if (tx.justFinishedWorker) {
      get().showFeedback(
        `${STUDIO_AGENTS[tx.justFinishedWorker].fullName} 已完成本阶段，最终结果已呈现在主交互页`
      )
    } else if (tx.justFinishedTurn) {
      get().showFeedback('钢铁侠 · Kiro 已完成本轮响应，最新结论已实时呈现在主交互页')
    }
    if (
      (tx.taskChanged || tx.justFinishedTurn || tx.justFinishedWorker || tx.turnCountChanged) &&
      tx.nextTaskId
    ) {
      void get().refreshPlanBundle(tx.nextTaskId)
    }
  },

  refreshAll: async (taskId) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const targetId = taskId ?? get().viewedTaskId ?? undefined
    set({ loading: true })
    try {
      const [snap, feishu, autoStart] = await Promise.all([
        api.getSnapshot(targetId),
        api.getFeishuSnapshot(),
        api.getAutoStartStatus()
      ])
      get().ingestSnapshot(snap)
      set({ feishu, autoStart, loading: false })
      const resolvedTask = targetId || snap.selectedTaskId || snap.stateTaskId || ''
      if (resolvedTask) {
        void get().refreshPlanBundle(resolvedTask)
      }
    } catch {
      set({ loading: false })
    }
  },

  refreshFeishu: async () => {
    const feishu = await window.api?.teamHub?.getFeishuSnapshot()
    if (feishu) {
      set({ feishu })
    }
  },

  refreshAgentLog: async (agent) => {
    const pickId = (): string =>
      get().viewedTaskId || get().snapshot?.selectedTaskId || get().snapshot?.stateTaskId || ''
    const taskId = pickId()
    const res = taskId ? await window.api?.teamHub?.getAgentLog(taskId, agent) : null
    if (res?.ok && res.transcript && (!pickId() || pickId() === taskId)) {
      set((s) => ({ fallbackLogs: { ...s.fallbackLogs, [agent]: res.transcript } }))
    }
  },

  refreshPlanBundle: async (taskId) => {
    const pickId = (): string =>
      get().viewedTaskId || get().snapshot?.selectedTaskId || get().snapshot?.stateTaskId || ''
    const targetId = taskId || pickId()
    const planBundle = targetId ? await window.api?.teamHub?.getPlanBundle(targetId) : null
    if (planBundle && (!pickId() || pickId() === targetId)) {
      set({ planBundle })
    }
  },

  runCliCommand: async (line) => {
    const api = window.api?.teamHub
    if (!api) {
      return { ok: false, message: 'Team Hub IPC 未就绪' }
    }
    set({ cliBusy: true })
    try {
      const res = await api.runCli(line, false)
      const msg =
        res.output || res.stdout || res.stderr || res.error || (res.ok ? '已送达主控' : '指令失败')
      set({ cliBusy: false })
      get().showFeedback(
        res.ok ? `已送达 Kiro 主控：${line.slice(0, 48)}` : `执行失败：${msg.slice(0, 80)}`
      )
      void get().refreshAll()
      return { ok: Boolean(res.ok), message: msg }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      set({ cliBusy: false })
      get().showFeedback(`执行异常：${msg}`)
      return { ok: false, message: msg }
    }
  },

  selectTask: async (taskId) => {
    set({
      draftNewSession: false,
      viewedTaskId: taskId,
      planBundle: null,
      fallbackLogs: {},
      selectedDocName: null
    })
    await window.api?.teamHub?.selectTask(taskId)
    await get().refreshAll(taskId)
  },

  openNewTaskDraft: () => set({ draftNewSession: true, inspectorFullscreen: false }),
  cancelNewTaskDraft: () => set({ draftNewSession: false }),
  bindNewTaskView: (taskId) =>
    set({
      draftNewSession: false,
      viewedTaskId: taskId,
      planBundle: null,
      fallbackLogs: {},
      selectedDocName: null
    }),

  ensureBoard: async () => {
    const res = await window.api?.teamHub?.ensureBoardRunning()
    if (!res) {
      return
    }
    get().showFeedback(res.ok ? `team-board 已就绪：${res.url}` : `拉起失败：${res.error || ''}`)
    if (res.ok) {
      await get().refreshAll()
    }
  },

  toggleAutoStart: async (enabled) => {
    const status = await window.api?.teamHub?.setAutoStart(enabled)
    if (!status) {
      return
    }
    set({ autoStart: status })
    get().showFeedback(status.enabled ? '已开启 macOS 开机自启「饼饼」' : '已关闭 macOS 开机自启')
  }
}))
