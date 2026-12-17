import { spawn } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type {
  TeamHubAgentId,
  TeamHubAgentLogResult,
  TeamHubBoardSnapshot,
  TeamHubCliResult,
  TeamHubWorkerCard
} from '../../../shared/custom/team-hub/team-hub-types'
import { readQueueItems, readTaskShortNames } from './team-hub-files'
import { deriveInterventions } from './team-hub-interventions'
import { isSessionOwnedByOtherTask } from './team-hub-kiro-index'
import { readKiroSessionForTask } from './team-hub-kiro-session'
import {
  collectTaskFamilyIds,
  emptyBoardSnapshot,
  parseAgentOutputs,
  parseGates,
  parseTasks,
  sanitizeAgentOutputsForTask
} from './team-hub-parsers'

export { getTeamHubPlanBundle } from './team-hub-files'

const HOME = homedir()
const ORCA_HOME = join(HOME, '.orca')
const TEAM_BOARD_DIR = join(ORCA_HOME, 'team-board')
const TEAM_BOARD_PORT_FILE = join(TEAM_BOARD_DIR, 'team-board.port')
const TEAM_BOARD_SCRIPT = join(TEAM_BOARD_DIR, 'team_board.py')
const DEFAULT_BOARD_PORT = 18787

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function resolveBoardPort(): Promise<number> {
  try {
    const raw = (await readFile(TEAM_BOARD_PORT_FILE, 'utf8')).trim()
    const port = Number.parseInt(raw, 10)
    if (Number.isFinite(port) && port > 0 && port < 65536) {
      return port
    }
  } catch {
    // Fall back to default port
  }
  return DEFAULT_BOARD_PORT
}

async function getBoardBaseUrl(): Promise<string> {
  const port = await resolveBoardPort()
  return `http://127.0.0.1:${port}`
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`)
    }
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

export async function ensureTeamBoardRunning(): Promise<{
  ok: boolean
  url: string
  error?: string
}> {
  const baseUrl = await getBoardBaseUrl()
  try {
    await fetchJsonWithTimeout(`${baseUrl}/api/health`, {}, 1500)
    return { ok: true, url: baseUrl }
  } catch {
    // Try spawning team_board.py --no-window
  }

  if (!(await fileExists(TEAM_BOARD_SCRIPT))) {
    return { ok: false, url: baseUrl, error: `未找到 ${TEAM_BOARD_SCRIPT}` }
  }

  try {
    const child = spawn('python3', [TEAM_BOARD_SCRIPT, '--no-window'], {
      cwd: TEAM_BOARD_DIR,
      detached: true,
      stdio: 'ignore'
    })
    child.unref()

    for (let attempt = 0; attempt < 9; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      const url = await getBoardBaseUrl()
      try {
        await fetchJsonWithTimeout(`${url}/api/health`, {}, 1000)
        return { ok: true, url }
      } catch {
        // retry
      }
    }
    return { ok: false, url: baseUrl, error: '已尝试拉起 team-board，但端口暂未响应' }
  } catch (error) {
    return {
      ok: false,
      url: baseUrl,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function getTeamHubSnapshot(taskId?: string): Promise<TeamHubBoardSnapshot> {
  const baseUrl = await getBoardBaseUrl()
  const [queueItems, shortNames] = await Promise.all([readQueueItems(), readTaskShortNames()])
  const qs = taskId ? `?task=${encodeURIComponent(taskId)}` : ''

  try {
    const raw = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/state${qs}`,
      {},
      5000
    )
    const orcaObj = (raw.orca as { app?: { running?: boolean; reachable?: boolean } }) || {}
    const stateTaskId = typeof raw.stateTaskId === 'string' ? raw.stateTaskId : null
    const selectedTaskId =
      typeof raw.selectedTaskId === 'string' ? raw.selectedTaskId : taskId || null
    const effectiveTaskId = selectedTaskId || stateTaskId
    const isViewingStateTask = !stateTaskId || !effectiveTaskId || effectiveTaskId === stateTaskId

    const gates = parseGates(raw.gates)
    const tasks = parseTasks(raw.tasks, shortNames)
    const rawWorkers = Array.isArray(raw.workers) ? (raw.workers as TeamHubWorkerCard[]) : []
    const familyIds = collectTaskFamilyIds(effectiveTaskId, tasks, rawWorkers)
    const rawAgentOutputs = parseAgentOutputs(raw.agentOutputs)
    const kiroOut = rawAgentOutputs.find((a) => a.id === 'kiro')
    const kiroSession = await readKiroSessionForTask(
      effectiveTaskId,
      isViewingStateTask ? kiroOut?.usage?.model : null,
      isViewingStateTask ? kiroOut?.usage?.effort : null
    )
    const liveKiroSid = kiroOut?.usage?.sessionId || null
    const liveKiroMismatch =
      !isViewingStateTask ||
      Boolean(kiroSession && liveKiroSid && kiroSession.sessionId !== liveKiroSid) ||
      (!kiroSession && (await isSessionOwnedByOtherTask(liveKiroSid, effectiveTaskId)))

    const agentOutputs = sanitizeAgentOutputsForTask(
      rawAgentOutputs,
      effectiveTaskId,
      kiroSession,
      liveKiroMismatch,
      familyIds
    )
    const workers = effectiveTaskId
      ? rawWorkers.filter(
          (w) =>
            w.parentTaskId === effectiveTaskId || (Boolean(w.taskId) && familyIds.has(w.taskId))
        )
      : rawWorkers
    const rawEvents = Array.isArray(raw.events)
      ? (raw.events as TeamHubBoardSnapshot['events'])
      : []
    const events = effectiveTaskId
      ? rawEvents.filter((ev) => !ev.taskId || familyIds.has(ev.taskId))
      : rawEvents
    const interventions = deriveInterventions(raw).filter(
      (item) =>
        item.kind === 'quota_both' || !effectiveTaskId || !item.taskId || familyIds.has(item.taskId)
    )

    return {
      connected: true,
      boardUrl: baseUrl,
      boardVersion: typeof raw.version === 'string' ? raw.version : null,
      generatedAt:
        typeof raw.generatedAt === 'string' ? raw.generatedAt : new Date().toLocaleTimeString(),
      error: null,
      orcaReachable: Boolean(orcaObj.app?.reachable),
      orcaAppRunning: Boolean(orcaObj.app?.running),
      stateTaskId,
      selectedTaskId,
      sendTarget: (raw.sendTarget as TeamHubBoardSnapshot['sendTarget']) || null,
      run: (raw.run as TeamHubBoardSnapshot['run']) || null,
      coordinator: liveKiroMismatch
        ? null
        : (raw.coordinator as TeamHubBoardSnapshot['coordinator']) || null,
      agentStrip: Array.isArray(raw.agentStrip)
        ? (raw.agentStrip as TeamHubBoardSnapshot['agentStrip'])
        : [],
      agentOutputs,
      pipeline: Array.isArray(raw.pipeline)
        ? (raw.pipeline as TeamHubBoardSnapshot['pipeline'])
        : [],
      budget: (raw.budget as TeamHubBoardSnapshot['budget']) || null,
      gates,
      events,
      tasks,
      workers,
      queueItems,
      interventions,
      kiroSession
    }
  } catch (error) {
    return emptyBoardSnapshot(baseUrl, taskId, queueItems, error)
  }
}

export async function getTeamHubAgentLog(
  taskId: string,
  agent: TeamHubAgentId
): Promise<TeamHubAgentLogResult> {
  const baseUrl = await getBoardBaseUrl()
  try {
    const raw = await fetchJsonWithTimeout<Record<string, unknown>>(
      `${baseUrl}/api/log?task=${encodeURIComponent(taskId)}&agent=${encodeURIComponent(agent)}`,
      {},
      5000
    )
    const text =
      [raw.transcript, raw.text, raw.content, raw.preview].find(
        (v): v is string => typeof v === 'string'
      ) ?? ''
    const lines = Array.isArray(raw.lines)
      ? raw.lines.map(String)
      : text
        ? text.split('\n').slice(-260)
        : []
    return {
      ok: raw.ok !== false,
      agent,
      taskId,
      dispatchId: typeof raw.dispatchId === 'string' ? raw.dispatchId : null,
      transcript: text,
      lines,
      truncated: Boolean(raw.truncated),
      source: typeof raw.source === 'string' ? raw.source : undefined,
      error: typeof raw.error === 'string' ? raw.error : undefined
    }
  } catch (error) {
    return {
      ok: false,
      agent,
      taskId,
      transcript: '',
      lines: [],
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function runTeamHubCli(line: string, dryRun = false): Promise<TeamHubCliResult> {
  const trimmed = line.trim()
  if (!trimmed) {
    return { ok: false, error: '命令不能为空' }
  }
  const baseUrl = await getBoardBaseUrl()
  try {
    return await fetchJsonWithTimeout<TeamHubCliResult>(
      `${baseUrl}/api/cli`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ line: trimmed, dryRun })
      },
      30000
    )
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export async function selectTeamHubTask(taskId: string): Promise<TeamHubCliResult> {
  const baseUrl = await getBoardBaseUrl()
  try {
    return await fetchJsonWithTimeout<TeamHubCliResult>(
      `${baseUrl}/api/use`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId })
      },
      10000
    )
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
