import { create } from 'zustand'
import {
  aiVaultAgentLabel,
  type AiVaultSession
} from '../../../../shared/ai-vault/contracts/ai-vault-types'
import type {
  TeamHubTakeoverHistoryItem,
  TeamHubTakeoverSessionRef
} from '../../../../shared/custom/team-hub/team-hub-types'

export function toTakeoverSessionRef(s: AiVaultSession): TeamHubTakeoverSessionRef {
  return {
    id: s.id,
    agent: s.agent,
    agentLabel: aiVaultAgentLabel(s.agent),
    sessionId: s.sessionId,
    title: s.title || s.sessionId,
    cwd: s.cwd ?? null,
    branch: s.branch ?? null,
    model: s.model ?? null,
    filePath: s.filePath || '',
    modifiedAt: s.modifiedAt || s.updatedAt || s.createdAt || '',
    messageCount: s.messageCount || 0,
    totalTokens: s.totalTokens || 0,
    firstUserPrompt: s.firstUserPrompt ?? null,
    lastUserPrompt: s.lastUserPrompt ?? null,
    resumeCommand: s.resumeCommand || null,
    antigravityArtifactPath: s.antigravityArtifactPath ?? null,
    previewMessages: (s.previewMessages || []).map((m) => ({
      role: m.role,
      text: m.text,
      timestamp: m.timestamp ?? null
    }))
  }
}

type TeamHubTakeoverStoreState = {
  modalOpen: boolean
  loading: boolean
  sessions: TeamHubTakeoverSessionRef[]
  history: TeamHubTakeoverHistoryItem[]
  scannedAt: string | null
  error: string | null
  openModal: () => void
  closeModal: () => void
  refresh: (force?: boolean) => Promise<void>
}

export const useTeamHubTakeoverStore = create<TeamHubTakeoverStoreState>((set, get) => ({
  modalOpen: false,
  loading: false,
  sessions: [],
  history: [],
  scannedAt: null,
  error: null,

  openModal: () => {
    set({ modalOpen: true, error: null })
    if (get().sessions.length === 0) {
      void get().refresh(false)
    } else {
      void window.api?.teamHub
        ?.listTakeoverHistory()
        .then((history) => set({ history: history || [] }))
        .catch(() => undefined)
    }
  },

  closeModal: () => set({ modalOpen: false, error: null }),

  refresh: async (force = false) => {
    const aiVault = window.api?.aiVault
    if (!aiVault) {
      set({ error: 'aiVault 会话扫描服务未就绪' })
      return
    }
    set({ loading: true, error: null })
    try {
      const [res, history] = await Promise.all([
        aiVault.listSessions({
          limit: 120,
          includeAntigravityIdeSessions: true,
          force
        }),
        window.api?.teamHub?.listTakeoverHistory().catch(() => []) ?? Promise.resolve([])
      ])
      const rows = (res.sessions || [])
        .filter((s) => !s.subagent)
        .map(toTakeoverSessionRef)
        .sort((a, b) => Date.parse(b.modifiedAt || '0') - Date.parse(a.modifiedAt || '0'))
      set({
        sessions: rows,
        history: history || [],
        scannedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        loading: false
      })
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : String(err) })
    }
  }
}))
