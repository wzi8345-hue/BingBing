import { create } from 'zustand'
import type {
  TeamHubCreateTaskInput,
  TeamHubCreateTaskResult,
  TeamHubProjectRuleItem,
  TeamHubProjectRulesSnapshot,
  TeamHubProjectsOverview
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubBranchesStore } from './use-team-hub-branches-store'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubProjectsStoreState = {
  overview: TeamHubProjectsOverview | null
  rulesByRepo: Record<string, TeamHubProjectRulesSnapshot>
  loading: boolean
  creating: boolean
  lastError: string | null
  hydrate: () => Promise<void>
  selectProject: (repoPath: string) => Promise<void>
  pickAndAddProject: () => Promise<string | null>
  createNewTask: (input: TeamHubCreateTaskInput) => Promise<TeamHubCreateTaskResult>
  loadRules: (repoPath: string) => Promise<void>
  saveRules: (repoPath: string, rules: TeamHubProjectRuleItem[]) => Promise<void>
  toggleArchiveTask: (taskId: string, archived: boolean) => Promise<void>
  clearError: () => void
}

export const useTeamHubProjectsStore = create<TeamHubProjectsStoreState>((set, get) => ({
  overview: null,
  rulesByRepo: {},
  loading: false,
  creating: false,
  lastError: null,

  clearError: () => set({ lastError: null }),

  hydrate: async () => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    set({ loading: true })
    try {
      const overview = await api.getProjectsOverview()
      set({ overview, loading: false })
      if (overview.currentRepoPath) {
        void get().loadRules(overview.currentRepoPath)
      }
    } catch {
      set({ loading: false })
    }
  },

  loadRules: async (repoPath) => {
    const api = window.api?.teamHub
    const clean = repoPath.trim().replace(/\/+$/, '')
    if (!api || !clean) {
      return
    }
    try {
      const snap = await api.getProjectRules(clean)
      set((s) => ({ rulesByRepo: { ...s.rulesByRepo, [clean]: snap } }))
    } catch {
      // ignore transient read failure
    }
  },

  saveRules: async (repoPath, rules) => {
    const api = window.api?.teamHub
    const clean = repoPath.trim().replace(/\/+$/, '')
    if (!api || !clean) {
      return
    }
    const snap = await api.saveProjectRules(clean, rules)
    set((s) => ({ rulesByRepo: { ...s.rulesByRepo, [clean]: snap } }))
    useTeamHubStore.getState().showFeedback('已保存项目红线规则，下次新开会话自动注入')
  },

  toggleArchiveTask: async (taskId, archived) => {
    const api = window.api?.teamHub
    if (!api || !taskId) {
      return
    }
    const archivedTaskIds = await api.toggleArchiveTask(taskId, archived)
    set((s) => ({
      overview: s.overview ? { ...s.overview, archivedTaskIds } : s.overview
    }))
    useTeamHubStore.getState().showFeedback(archived ? '已归档该任务' : '已从归档还原该任务')
  },

  selectProject: async (repoPath) => {
    const api = window.api?.teamHub
    if (!api || !repoPath) {
      return
    }
    set({ loading: true, lastError: null })
    try {
      const overview = await api.setActiveProject(repoPath)
      set({ overview, loading: false })
      const picked = overview.projects.find((p) => p.repoPath === overview.currentRepoPath)
      useTeamHubStore.getState().showFeedback(`已切换默认开发项目：${picked?.name || repoPath}`)
      void useTeamHubBranchesStore.getState().refresh(overview.currentRepoPath)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      set({ loading: false, lastError: msg })
      useTeamHubStore.getState().showFeedback(`切换项目失败：${msg}`)
    }
  },

  pickAndAddProject: async () => {
    const api = window.api?.teamHub
    if (!api) {
      return null
    }
    set({ loading: true, lastError: null })
    try {
      const overview = await api.pickAndAddProject()
      if (!overview) {
        set({ loading: false })
        return null
      }
      set({ overview, loading: false })
      const picked = overview.projects.find((p) => p.repoPath === overview.currentRepoPath)
      useTeamHubStore
        .getState()
        .showFeedback(`已导入并选中项目：${picked?.name || overview.currentRepoPath}`)
      void useTeamHubBranchesStore.getState().refresh(overview.currentRepoPath)
      return overview.currentRepoPath
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      set({ loading: false, lastError: msg })
      useTeamHubStore.getState().showFeedback(`导入项目失败：${msg}`)
      return null
    }
  },

  createNewTask: async (input) => {
    const api = window.api?.teamHub
    if (!api) {
      return { ok: false, error: 'Team Hub IPC 未就绪' }
    }
    set({ creating: true, lastError: null })
    try {
      const res = await api.createNewTask(input)
      if (!res.ok) {
        const msg = res.error || '新开 Kiro 会话失败'
        set({ creating: false, lastError: msg })
        useTeamHubStore.getState().showFeedback(`创建失败：${msg.slice(0, 80)}`)
        return res
      }
      set({ creating: false, lastError: null })
      await get().hydrate()
      const picked = get().overview?.projects.find((p) => p.repoPath === input.projectPath)
      const teamStore = useTeamHubStore.getState()
      if (res.taskId) {
        teamStore.bindNewTaskView(res.taskId)
      } else {
        teamStore.cancelNewTaskDraft()
      }
      teamStore.showFeedback(`已为项目「${picked?.name || input.projectPath}」开启全新 Kiro 会话`)
      await teamStore.refreshAll(res.taskId ?? undefined)
      void useTeamHubBranchesStore.getState().refresh(input.projectPath)
      return res
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      set({ creating: false, lastError: msg })
      useTeamHubStore.getState().showFeedback(`创建异常：${msg}`)
      return { ok: false, error: msg }
    }
  }
}))
