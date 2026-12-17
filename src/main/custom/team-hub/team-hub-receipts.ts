import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  TeamHubAgentId,
  TeamHubBoardSnapshot,
  TeamHubTaskReceipt,
  TeamHubTaskReceiptAgentRow
} from '../../../shared/custom/team-hub/team-hub-types'
import { parseBoardTimestampMs } from './team-hub-watchdog'

const DEFAULT_RECEIPTS_FILE = join(homedir(), '.orca', 'team-task-receipts.json')
const MAX_RECEIPTS = 80

export function formatDurationLabel(sec: number | null): string {
  if (sec === null || sec < 0 || !Number.isFinite(sec)) {
    return '—'
  }
  if (sec < 60) {
    return `${Math.round(sec)}s`
  }
  const mins = Math.floor(sec / 60)
  const remSec = Math.round(sec % 60)
  if (mins < 60) {
    return `${mins}m ${remSec}s`
  }
  const hrs = Math.floor(mins / 60)
  return `${hrs}h ${mins % 60}m`
}

export function buildTaskReceipt(
  snapshot: TeamHubBoardSnapshot,
  projectName = 'default-project',
  diffStats?: { files: number; additions: number; deletions: number } | null
): TeamHubTaskReceipt | null {
  const taskId = snapshot.selectedTaskId || snapshot.stateTaskId
  if (!taskId) {
    return null
  }
  const task = snapshot.tasks.find((t) => t.id === taskId)
  if (!task) {
    return null
  }
  const turns = snapshot.kiroSession?.taskId === taskId ? snapshot.kiroSession.turns : []
  const startCandidates: number[] = []
  const endCandidates: number[] = []
  const createdMs = parseBoardTimestampMs(task.createdAt)
  if (createdMs !== null) {
    startCandidates.push(createdMs)
  }
  const completedMs = parseBoardTimestampMs(task.completedAt)
  if (completedMs !== null) {
    endCandidates.push(completedMs)
  }
  for (const t of turns) {
    if (typeof t.startedAtMs === 'number') {
      startCandidates.push(t.startedAtMs)
    }
    if (typeof t.endedAtMs === 'number') {
      endCandidates.push(t.endedAtMs)
    }
  }
  const minStart = startCandidates.length > 0 ? Math.min(...startCandidates) : null
  const maxEnd = endCandidates.length > 0 ? Math.max(...endCandidates) : null
  const durationSec =
    minStart !== null && maxEnd !== null && maxEnd >= minStart
      ? Math.round((maxEnd - minStart) / 1000)
      : null

  const creditVals = turns
    .map((t) => t.credits)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  const totalCredits =
    creditVals.length > 0 ? Math.round(creditVals.reduce((a, b) => a + b, 0) * 100) / 100 : null

  const agentOrder: TeamHubAgentId[] = ['kiro', 'antigravity', 'codex', 'cursor']
  const agents: TeamHubTaskReceiptAgentRow[] = agentOrder
    .map((ag) => {
      const dispatches = snapshot.workers.filter((w) => w.agent.toLowerCase() === ag)
      const out = snapshot.agentOutputs.find((o) => o.id === ag)
      const status =
        task.agents[ag]?.status ||
        out?.status ||
        dispatches[0]?.dispatchStatus ||
        (ag === 'kiro' && turns.length > 0 ? 'done' : 'none')
      const model =
        ag === 'kiro'
          ? snapshot.kiroSession?.model || out?.usage?.model || null
          : out?.usage?.model || null
      return {
        agent: ag,
        dispatches: ag === 'kiro' ? turns.length : dispatches.length,
        status,
        model
      }
    })
    .filter(
      (row) => row.dispatches > 0 || (row.status && row.status !== 'none' && row.status !== 'idle')
    )

  const workerDispatchCount = snapshot.workers.length
  const reworkCount = Math.max(0, workerDispatchCount - 3)

  return {
    taskId,
    name: task.name || task.idShort || task.id,
    title: task.title || '',
    projectName,
    status: task.status,
    createdAt: task.createdAt ?? null,
    completedAt: task.completedAt ?? null,
    durationSec,
    durationLabel: formatDurationLabel(durationSec),
    turnCount: turns.length,
    reworkCount,
    totalCredits,
    diffFilesCount: diffStats ? diffStats.files : null,
    diffAdditions: diffStats ? diffStats.additions : null,
    diffDeletions: diffStats ? diffStats.deletions : null,
    agents,
    savedAt: new Date().toISOString()
  }
}

export async function listTaskReceipts(
  receiptsFile = DEFAULT_RECEIPTS_FILE
): Promise<TeamHubTaskReceipt[]> {
  try {
    const parsed = JSON.parse(await readFile(receiptsFile, 'utf8')) as unknown
    if (Array.isArray(parsed)) {
      return parsed as TeamHubTaskReceipt[]
    }
  } catch {
    // ignore missing ledger
  }
  return []
}

export async function upsertTaskReceipt(
  receipt: TeamHubTaskReceipt,
  receiptsFile = DEFAULT_RECEIPTS_FILE
): Promise<TeamHubTaskReceipt[]> {
  const prev = await listTaskReceipts(receiptsFile)
  const filtered = prev.filter((item) => item.taskId !== receipt.taskId)
  const next = [receipt, ...filtered].slice(0, MAX_RECEIPTS)
  await mkdir(dirname(receiptsFile), { recursive: true })
  await writeFile(receiptsFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}
