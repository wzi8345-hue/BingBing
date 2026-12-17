import { create } from 'zustand'
import type {
  TeamHubBranchActionResult,
  TeamHubBranchOverview,
  TeamHubBranchWorktreeItem
} from '../../../../shared/custom/team-hub/team-hub-types'
import { useTeamHubStore } from './use-team-hub-store'

export type TeamHubBranchFilter = 'all' | 'unmerged' | 'dirty' | 'merged' | 'prunable'

type TeamHubBranchesStoreState = {
  modalOpen: boolean
  overview: TeamHubBranchOverview | null
  selectedRepoPath: string | null
  loading: boolean
  busyKey: string | null
  activeFilter: TeamHubBranchFilter
  searchQuery: string
  selectedPaths: string[]
  lastAction: TeamHubBranchActionResult | null
  openModal: () => void
  closeModal: () => void
  setFilter: (filter: TeamHubBranchFilter) => void
  setSearchQuery: (q: string) => void
  toggleSelectPath: (path: string) => void
  setSelectedPaths: (paths: string[]) => void
  clearActionBanner: () => void
  refresh: (repoPath?: string) => Promise<void>
  mergeBranch: (branch: string) => Promise<TeamHubBranchActionResult | null>
  removeWorktree: (
    item: TeamHubBranchWorktreeItem,
    opts?: { deleteBranch?: boolean; force?: boolean }
  ) => Promise<TeamHubBranchActionResult | null>
  batchRemove: (
    items: TeamHubBranchWorktreeItem[],
    deleteBranch?: boolean
  ) => Promise<TeamHubBranchActionResult | null>
  pruneStale: () => Promise<TeamHubBranchActionResult | null>
}

export const useTeamHubBranchesStore = create<TeamHubBranchesStoreState>((set, get) => ({
  modalOpen: false,
  overview: null,
  selectedRepoPath: null,
  loading: false,
  busyKey: null,
  activeFilter: 'all',
  searchQuery: '',
  selectedPaths: [],
  lastAction: null,

  openModal: () => {
    set({ modalOpen: true, lastAction: null })
    void get().refresh(get().selectedRepoPath ?? undefined)
  },

  closeModal: () => set({ modalOpen: false, lastAction: null }),

  setFilter: (activeFilter) => set({ activeFilter, selectedPaths: [] }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  clearActionBanner: () => set({ lastAction: null }),

  toggleSelectPath: (path) =>
    set((s) => ({
      selectedPaths: s.selectedPaths.includes(path)
        ? s.selectedPaths.filter((p) => p !== path)
        : [...s.selectedPaths, path]
    })),

  setSelectedPaths: (selectedPaths) => set({ selectedPaths }),

  refresh: async (repoPath) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const target = repoPath ?? get().selectedRepoPath ?? undefined
    set({ loading: true })
    try {
      const overview = await api.getBranchOverview(target)
      set({
        overview,
        selectedRepoPath: overview.repoPath || target || null,
        loading: false,
        selectedPaths: []
      })
    } catch (err) {
      set({
        loading: false,
        lastAction: {
          ok: false,
          message: err instanceof Error ? err.message : String(err)
        }
      })
    }
  },

  mergeBranch: async (branch) => {
    const api = window.api?.teamHub
    const repoPath = get().overview?.repoPath
    if (!api || !repoPath) {
      return null
    }
    set({ busyKey: `merge:${branch}`, lastAction: null })
    try {
      const res = await api.mergeWorktreeBranch(repoPath, branch)
      set({ busyKey: null, lastAction: res })
      useTeamHubStore.getState().showFeedback(res.message)
      if (res.ok) {
        await get().refresh(repoPath)
      }
      return res
    } catch (err) {
      const res: TeamHubBranchActionResult = {
        ok: false,
        message: err instanceof Error ? err.message : String(err)
      }
      set({ busyKey: null, lastAction: res })
      return res
    }
  },

  removeWorktree: async (item, opts) => {
    const api = window.api?.teamHub
    const repoPath = get().overview?.repoPath
    if (!api || !repoPath) {
      return null
    }
    set({ busyKey: item.path, lastAction: null })
    try {
      const res = await api.removeWorktreeBranch({
        repoPath,
        worktreePath: item.path,
        branch: item.branch,
        orcaManaged: item.orcaManaged,
        deleteBranch: opts?.deleteBranch ?? true,
        force: opts?.force ?? false,
        squashMerged: item.status === 'squash-merged'
      })
      set({ busyKey: null, lastAction: res })
      useTeamHubStore.getState().showFeedback(res.message)
      await get().refresh(repoPath)
      return res
    } catch (err) {
      const res: TeamHubBranchActionResult = {
        ok: false,
        message: err instanceof Error ? err.message : String(err)
      }
      set({ busyKey: null, lastAction: res })
      return res
    }
  },

  batchRemove: async (items, deleteBranch = true) => {
    const api = window.api?.teamHub
    const repoPath = get().overview?.repoPath
    if (!api || !repoPath || items.length === 0) {
      return null
    }
    set({ busyKey: 'batch', lastAction: null })
    try {
      const res = await api.batchRemoveWorktrees({
        repoPath,
        items: items.map((item) => ({
          worktreePath: item.path,
          branch: item.branch,
          orcaManaged: item.orcaManaged,
          deleteBranch,
          force: false,
          squashMerged: item.status === 'squash-merged'
        }))
      })
      set({ busyKey: null, lastAction: res, selectedPaths: [] })
      useTeamHubStore.getState().showFeedback(res.message)
      await get().refresh(repoPath)
      return res
    } catch (err) {
      const res: TeamHubBranchActionResult = {
        ok: false,
        message: err instanceof Error ? err.message : String(err)
      }
      set({ busyKey: null, lastAction: res })
      return res
    }
  },

  pruneStale: async () => {
    const api = window.api?.teamHub
    const repoPath = get().overview?.repoPath
    if (!api || !repoPath) {
      return null
    }
    set({ busyKey: 'prune', lastAction: null })
    try {
      const res = await api.pruneStaleWorktrees(repoPath)
      set({ busyKey: null, lastAction: res })
      useTeamHubStore.getState().showFeedback(res.message)
      await get().refresh(repoPath)
      return res
    } catch (err) {
      const res: TeamHubBranchActionResult = {
        ok: false,
        message: err instanceof Error ? err.message : String(err)
      }
      set({ busyKey: null, lastAction: res })
      return res
    }
  }
}))
