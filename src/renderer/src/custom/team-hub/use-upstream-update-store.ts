import { create } from 'zustand'
import type { TeamHubUpstreamUpdateStatus } from '../../../../shared/custom/team-hub/team-hub-types'

const DISMISSED_UPDATE_KEY = 'orca-bingbing:upstream-update:dismissed'

function readDismissedTag(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_UPDATE_KEY)
  } catch {
    return null
  }
}

type UpstreamUpdateStoreState = {
  status: TeamHubUpstreamUpdateStatus | null
  cardOpen: boolean
  dismissedTag: string | null
  ingestStatus: (status: TeamHubUpstreamUpdateStatus) => void
  hydrate: () => Promise<void>
  checkForUpdate: (userInitiated?: boolean) => Promise<void>
  startUpdate: (targetTag?: string) => Promise<void>
  rollbackUpdate: () => Promise<void>
  setCardOpen: (open: boolean) => void
  dismissTag: (tag: string | null) => void
}

export const useUpstreamUpdateStore = create<UpstreamUpdateStoreState>((set, get) => ({
  status: null,
  cardOpen: false,
  dismissedTag: readDismissedTag(),

  ingestStatus: (status) => {
    const prev = get()
    const shouldAutoPop =
      status.phase === 'available' &&
      (status.userInitiated || (status.isMajorRelease && status.latestTag !== prev.dismissedTag))
    const keepOpen =
      status.phase === 'preflight' ||
      status.phase === 'syncing' ||
      status.phase === 'building' ||
      status.phase === 'installing' ||
      status.phase === 'error'
    set({
      status,
      ...(shouldAutoPop || keepOpen ? { cardOpen: true } : {})
    })
  },

  hydrate: async () => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const status = await api.getUpstreamUpdateStatus()
    get().ingestStatus(status)
  },

  checkForUpdate: async (userInitiated = true) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    if (userInitiated) {
      set({ cardOpen: true })
    }
    const status = await api.checkUpstreamUpdate(userInitiated)
    get().ingestStatus(status)
  },

  startUpdate: async (targetTag) => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    set({ cardOpen: true })
    const status = await api.startUpstreamUpdate(targetTag)
    get().ingestStatus(status)
  },

  rollbackUpdate: async () => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    const status = await api.rollbackUpstreamUpdate()
    get().ingestStatus(status)
  },

  setCardOpen: (open) => set({ cardOpen: open }),

  dismissTag: (tag) => {
    if (tag) {
      try {
        window.localStorage.setItem(DISMISSED_UPDATE_KEY, tag)
      } catch {
        // ignore
      }
    }
    set({ cardOpen: false, dismissedTag: tag ?? get().dismissedTag })
  }
}))
