import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  TeamHubAgentId,
  TeamHubAgentModelCatalog,
  TeamHubAgentModelSelection,
  TeamHubModelConfigSnapshot,
  TeamHubSaveModelConfigInput
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  KIRO_SETTINGS_PATH,
  discoverAllAgentModelCatalogs,
  readCodexCliDefaults,
  readCursorCliDefaults,
  readKiroCliDefaults
} from './team-hub-models-discovery'
import { applyLiveModelSwitchToTerminal, syncCodexCliConfig } from './team-hub-models-live'

const TEAM_MODELS_PATH = join(homedir(), '.orca', 'team-models.json')
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000

type PersistedTeamModelsFile = {
  version: number
  updatedAt: string | null
  agents: Record<TeamHubAgentId, TeamHubAgentModelSelection>
  taskOverrides: Record<string, Partial<Record<TeamHubAgentId, TeamHubAgentModelSelection>>>
}

let cachedCatalogs: Record<TeamHubAgentId, TeamHubAgentModelCatalog> | null = null
let cachedCatalogsAt = 0

function normalizeSelection(raw: unknown): TeamHubAgentModelSelection {
  if (!raw || typeof raw !== 'object') {
    return { model: '', effort: '' }
  }
  const obj = raw as { model?: unknown; effort?: unknown }
  const model = typeof obj.model === 'string' ? obj.model.trim() : ''
  const effort = model && typeof obj.effort === 'string' ? obj.effort.trim() : ''
  return { model, effort }
}

async function readPersistedModels(): Promise<PersistedTeamModelsFile> {
  const [kiroDef, codexDef, cursorDef] = await Promise.all([
    readKiroCliDefaults(),
    readCodexCliDefaults(),
    readCursorCliDefaults()
  ])
  const fallback: PersistedTeamModelsFile = {
    version: 1,
    updatedAt: null,
    agents: {
      kiro: { model: kiroDef.model || 'claude-opus-5.5', effort: kiroDef.effort || 'high' },
      antigravity: { model: 'gemini-4-neon', effort: 'xhigh' },
      codex: { model: codexDef.model || '', effort: codexDef.effort || '' },
      cursor: { model: cursorDef.model || '', effort: cursorDef.effort || '' }
    },
    taskOverrides: {}
  }

  try {
    const parsed = JSON.parse(
      await readFile(TEAM_MODELS_PATH, 'utf8')
    ) as Partial<PersistedTeamModelsFile>
    const agentsRaw = (parsed.agents || {}) as Partial<Record<TeamHubAgentId, unknown>>
    const overrides: PersistedTeamModelsFile['taskOverrides'] = {}
    if (parsed.taskOverrides && typeof parsed.taskOverrides === 'object') {
      for (const [tid, entry] of Object.entries(parsed.taskOverrides)) {
        if (!entry || typeof entry !== 'object') {
          continue
        }
        const cleaned: Partial<Record<TeamHubAgentId, TeamHubAgentModelSelection>> = {}
        for (const id of ['kiro', 'antigravity', 'codex', 'cursor'] as TeamHubAgentId[]) {
          if (id in entry) {
            cleaned[id] = normalizeSelection((entry as Record<string, unknown>)[id])
          }
        }
        if (Object.keys(cleaned).length > 0) {
          overrides[tid] = cleaned
        }
      }
    }
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      agents: {
        kiro: 'kiro' in agentsRaw ? normalizeSelection(agentsRaw.kiro) : fallback.agents.kiro,
        antigravity:
          'antigravity' in agentsRaw
            ? normalizeSelection(agentsRaw.antigravity)
            : fallback.agents.antigravity,
        codex: 'codex' in agentsRaw ? normalizeSelection(agentsRaw.codex) : fallback.agents.codex,
        cursor:
          'cursor' in agentsRaw ? normalizeSelection(agentsRaw.cursor) : fallback.agents.cursor
      },
      taskOverrides: overrides
    }
  } catch {
    return fallback
  }
}

async function writePersistedModels(data: PersistedTeamModelsFile): Promise<void> {
  await mkdir(dirname(TEAM_MODELS_PATH), { recursive: true })
  await writeFile(TEAM_MODELS_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
}

async function syncKiroCliSettings(model: string, effort: string): Promise<void> {
  let settings: Record<string, unknown> = {}
  try {
    const raw = await readFile(KIRO_SETTINGS_PATH, 'utf8')
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      settings = parsed as Record<string, unknown>
    }
  } catch {
    // start from clean settings object
  }

  if (model) {
    settings['chat.defaultModel'] = model
    const modelDefaults =
      settings['chat.modelDefaults'] && typeof settings['chat.modelDefaults'] === 'object'
        ? { ...(settings['chat.modelDefaults'] as Record<string, Record<string, unknown>>) }
        : {}

    if (effort && model !== 'auto') {
      const prevEntry =
        modelDefaults[model] && typeof modelDefaults[model] === 'object'
          ? { ...modelDefaults[model] }
          : {}
      const prevOutput =
        prevEntry.output_config && typeof prevEntry.output_config === 'object'
          ? { ...(prevEntry.output_config as Record<string, unknown>) }
          : {}
      prevOutput.effort = effort
      prevEntry.output_config = prevOutput
      modelDefaults[model] = prevEntry
      settings['chat.modelDefaults'] = modelDefaults
    }
  }

  await mkdir(dirname(KIRO_SETTINGS_PATH), { recursive: true })
  await writeFile(KIRO_SETTINGS_PATH, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
}

async function getCatalogs(
  forceRefresh = false
): Promise<Record<TeamHubAgentId, TeamHubAgentModelCatalog>> {
  const now = Date.now()
  if (!forceRefresh && cachedCatalogs && now - cachedCatalogsAt < CATALOG_CACHE_TTL_MS) {
    return cachedCatalogs
  }
  cachedCatalogs = await discoverAllAgentModelCatalogs()
  cachedCatalogsAt = Date.now()
  return cachedCatalogs
}

export async function getTeamHubModelConfig(
  forceRefresh = false
): Promise<TeamHubModelConfigSnapshot> {
  const [persisted, catalogs] = await Promise.all([
    readPersistedModels(),
    getCatalogs(forceRefresh)
  ])
  return {
    configPath: TEAM_MODELS_PATH,
    updatedAt: persisted.updatedAt,
    agents: persisted.agents,
    taskOverrides: persisted.taskOverrides,
    catalogs
  }
}

export async function saveTeamHubModelConfig(
  input: TeamHubSaveModelConfigInput
): Promise<TeamHubModelConfigSnapshot> {
  const persisted = await readPersistedModels()
  const selection = normalizeSelection({ model: input.model, effort: input.effort })
  const taskId = input.taskId?.trim() || ''

  if (input.scope === 'task' && taskId && input.agent !== 'kiro') {
    const nextOverrides = { ...persisted.taskOverrides }
    const taskEntry = { ...nextOverrides[taskId] }
    if (input.clearTaskOverride) {
      delete taskEntry[input.agent]
    } else {
      taskEntry[input.agent] = selection
    }
    if (Object.keys(taskEntry).length === 0) {
      delete nextOverrides[taskId]
    } else {
      nextOverrides[taskId] = taskEntry
    }
    persisted.taskOverrides = nextOverrides
  } else {
    persisted.agents[input.agent] = selection
  }

  persisted.updatedAt = new Date().toISOString()
  await writePersistedModels(persisted)

  if (input.agent === 'kiro') {
    await syncKiroCliSettings(selection.model, selection.effort)
    if (cachedCatalogs?.kiro) {
      cachedCatalogs = {
        ...cachedCatalogs,
        kiro: {
          ...cachedCatalogs.kiro,
          cliDefaultModel: selection.model || cachedCatalogs.kiro.cliDefaultModel,
          cliDefaultEffort: selection.effort || cachedCatalogs.kiro.cliDefaultEffort
        }
      }
    }
  } else if (input.agent === 'codex' && input.scope === 'global' && selection.model) {
    await syncCodexCliConfig(selection.model, selection.effort)
    if (cachedCatalogs?.codex) {
      cachedCatalogs = {
        ...cachedCatalogs,
        codex: {
          ...cachedCatalogs.codex,
          cliDefaultModel: selection.model,
          cliDefaultEffort: selection.effort || cachedCatalogs.codex.cliDefaultEffort
        }
      }
    }
  }

  const liveSwitch =
    input.applyLive !== false && !input.clearTaskOverride
      ? await applyLiveModelSwitchToTerminal({
          agent: input.agent,
          model: selection.model,
          effort: selection.effort,
          handle: input.liveTerminalHandle,
          busy: input.agentBusy
        })
      : null

  const catalogs = await getCatalogs(false)
  return {
    configPath: TEAM_MODELS_PATH,
    updatedAt: persisted.updatedAt,
    agents: persisted.agents,
    taskOverrides: persisted.taskOverrides,
    catalogs,
    liveSwitch
  }
}
