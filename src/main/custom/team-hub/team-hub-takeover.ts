import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  TeamHubTakeoverBundleInfo,
  TeamHubTakeoverHistoryItem,
  TeamHubTakeoverInput,
  TeamHubTakeoverInspection,
  TeamHubTakeoverResult,
  TeamHubTakeoverSessionRef
} from '../../../shared/custom/team-hub/team-hub-types'
import { isAiVaultAgent } from '../../../shared/ai-vault/contracts/ai-vault-types'
import { isAiVaultDatabaseAgent } from '../../../shared/ai-vault/contracts/ai-vault-session-handoff'
import { isCursorAcpSessionRow } from '../../../shared/ai-vault/session-display/cursor-acp-session-path'
import { writeAiVaultSessionHandoffSnapshot } from '../../ai-vault/session-handoff-snapshot'
import { launchDirectAgentSession } from './team-hub-direct-launch'
import { createNewTeamHubTask } from './team-hub-projects'
import {
  collectAntigravityArtifacts,
  extractReadableTurnsFromFile,
  inspectTakeoverGitSnapshot,
  stripNoisyData,
  type ExtractedTranscriptTurn
} from './team-hub-takeover-extract'
import {
  renderFullTranscriptMarkdown,
  renderTakeoverBriefAndPrompt
} from './team-hub-takeover-prompt'

const DEFAULT_TAKEOVERS_DIR = join(homedir(), '.orca', 'takeovers')
const DEFAULT_HISTORY_FILE = join(homedir(), '.orca', 'team-takeovers.json')
const MAX_HISTORY = 50

function timestampSlug(now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

function safeSlug(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'session'
  )
}

function normalizePreviewTurns(session: TeamHubTakeoverSessionRef): ExtractedTranscriptTurn[] {
  return (session.previewMessages || [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.text.trim().length > 0)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      text: stripNoisyData(m.text),
      timestamp: m.timestamp ?? null
    }))
}

export async function inspectTakeoverSession(
  session: TeamHubTakeoverSessionRef
): Promise<TeamHubTakeoverInspection> {
  const cleanPath = (session.filePath || '').trim()
  const previewOnly = isAiVaultAgent(session.agent)
    ? isCursorAcpSessionRow({ agent: session.agent, filePath: cleanPath })
    : false
  const isDb = isAiVaultAgent(session.agent) ? isAiVaultDatabaseAgent(session.agent) : false
  const fileStat =
    cleanPath && !isDb && !previewOnly ? await stat(cleanPath).catch(() => null) : null
  const [{ artifacts, fullTranscriptPath }, gitSnap] = await Promise.all([
    collectAntigravityArtifacts(session.agent, cleanPath),
    inspectTakeoverGitSnapshot(session.cwd || '')
  ])

  let firstUserPrompt = session.firstUserPrompt?.trim() || null
  if (!firstUserPrompt && fileStat?.isFile()) {
    const extracted = await extractReadableTurnsFromFile(session.agent, cleanPath)
    firstUserPrompt = extracted.turns.find((t) => t.role === 'user')?.text.slice(0, 600) || null
  }
  if (!firstUserPrompt) {
    firstUserPrompt =
      session.previewMessages.find((m) => m.role === 'user' && m.text.trim())?.text.slice(0, 600) ||
      null
  }

  return {
    rawFileExists: Boolean(fileStat?.isFile()),
    rawFileSizeBytes: fileStat?.size ?? 0,
    fullTranscriptPath,
    previewOnly,
    cwdExists: gitSnap.exists,
    cwdBranch: gitSnap.branch,
    cwdDirtyCount: gitSnap.dirtyCount,
    artifacts,
    firstUserPrompt
  }
}

export async function buildTakeoverBundle(
  input: TeamHubTakeoverInput,
  takeoversDir = DEFAULT_TAKEOVERS_DIR
): Promise<{ bundle: TeamHubTakeoverBundleInfo; prompt: string }> {
  const { session, projectPath, contextMode, instruction } = input
  const cleanFile = (session.filePath || '').trim()
  const knownAgent = isAiVaultAgent(session.agent) ? session.agent : null
  const previewOnly = knownAgent
    ? isCursorAcpSessionRow({ agent: knownAgent, filePath: cleanFile })
    : false
  const isDb = Boolean(knownAgent && isAiVaultDatabaseAgent(knownAgent))

  const [{ artifacts, fullTranscriptPath }, gitSnap] = await Promise.all([
    collectAntigravityArtifacts(session.agent, cleanFile),
    inspectTakeoverGitSnapshot(projectPath)
  ])

  let snapshotPathFromDb: string | null = null
  if (isDb && knownAgent) {
    const saved = await writeAiVaultSessionHandoffSnapshot({
      agent: knownAgent,
      filePath: cleanFile,
      sessionId: session.sessionId
    }).catch(() => ({ transcriptPath: undefined }))
    snapshotPathFromDb = saved.transcriptPath ?? null
  }

  const extracted =
    !isDb && !previewOnly && cleanFile
      ? await extractReadableTurnsFromFile(session.agent, cleanFile)
      : { turns: [], truncated: false }
  const turns = extracted.turns.length > 0 ? extracted.turns : normalizePreviewTurns(session)

  const dirName = `takeover_${timestampSlug()}_${safeSlug(session.agent)}_${safeSlug(session.title || session.sessionId)}`
  const bundleDir = join(takeoversDir, dirName)
  await mkdir(bundleDir, { recursive: true })

  let transcriptPath: string | null = snapshotPathFromDb
  if (!transcriptPath && turns.length > 0) {
    transcriptPath = join(bundleDir, 'FULL_TRANSCRIPT.md')
    await writeFile(
      transcriptPath,
      renderFullTranscriptMarkdown({
        session,
        turns,
        truncated: extracted.truncated,
        rawFile: cleanFile
      }),
      'utf8'
    )
  }

  const rawSourcePath = !isDb && !previewOnly && cleanFile ? cleanFile : null
  const briefPath = join(bundleDir, 'TAKEOVER_BRIEF.md')
  const { briefMarkdown, prompt } = renderTakeoverBriefAndPrompt({
    session,
    projectPath,
    contextMode,
    instruction,
    previewOnly,
    turns,
    transcriptPath,
    rawSourcePath,
    fullTranscriptPath,
    briefPath,
    artifacts,
    gitSnap
  })
  await writeFile(briefPath, briefMarkdown, 'utf8')

  return {
    bundle: {
      bundleDir,
      briefPath,
      transcriptPath,
      rawSourcePath,
      fullTranscriptPath,
      extractedTurns: turns.length,
      transcriptTruncated: extracted.truncated,
      artifacts,
      gitBranch: gitSnap.branch,
      gitHeadSha: gitSnap.headSha,
      gitDirtyCount: gitSnap.dirtyCount
    },
    prompt
  }
}

export async function listTakeoverHistory(
  historyFile = DEFAULT_HISTORY_FILE
): Promise<TeamHubTakeoverHistoryItem[]> {
  try {
    const parsed = JSON.parse(await readFile(historyFile, 'utf8')) as unknown
    if (Array.isArray(parsed)) {
      return parsed as TeamHubTakeoverHistoryItem[]
    }
  } catch {
    // ignore missing history
  }
  return []
}

async function recordTakeoverHistory(
  item: TeamHubTakeoverHistoryItem,
  historyFile = DEFAULT_HISTORY_FILE
): Promise<void> {
  const prev = await listTakeoverHistory(historyFile)
  await mkdir(dirname(historyFile), { recursive: true })
  await writeFile(
    historyFile,
    `${JSON.stringify([item, ...prev].slice(0, MAX_HISTORY), null, 2)}\n`,
    'utf8'
  )
}

export async function executeSessionTakeover(
  input: TeamHubTakeoverInput
): Promise<TeamHubTakeoverResult> {
  const cleanProject = input.projectPath.trim().replace(/\/+$/, '')
  if (!cleanProject) {
    return { ok: false, targetMode: input.targetMode, error: '请先选择接管后的本地项目目录' }
  }
  const st = await stat(cleanProject).catch(() => null)
  if (!st?.isDirectory()) {
    return { ok: false, targetMode: input.targetMode, error: `目标项目目录不存在：${cleanProject}` }
  }

  const { bundle, prompt } = await buildTakeoverBundle({ ...input, projectPath: cleanProject })
  const shortName = `接管-${safeSlug(input.session.title || input.session.agent).slice(0, 14)}`
  const baseHist = {
    id: `tk_${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    sourceAgent: input.session.agent,
    sourceTitle: input.session.title || input.session.sessionId,
    sourceSessionId: input.session.sessionId,
    projectPath: cleanProject,
    targetMode: input.targetMode,
    contextMode: input.contextMode,
    bundleDir: bundle.bundleDir
  }

  if (input.targetMode === 'direct') {
    const res = await launchDirectAgentSession({
      agent: input.directAgent || 'codex',
      projectPath: cleanProject,
      shortName,
      prompt
    })
    if (!res.ok) {
      return { ok: false, targetMode: 'direct', bundle, error: res.error || '快车道直连接管失败' }
    }
    await recordTakeoverHistory({
      ...baseHist,
      taskId: null,
      directSessionId: res.session?.id ?? null
    }).catch(() => undefined)
    return {
      ok: true,
      targetMode: 'direct',
      directSessionId: res.session?.id ?? null,
      bundle,
      message: res.message || `已打包 ${bundle.extractedTurns} 条对话并直连接管`
    }
  }

  const res = await createNewTeamHubTask({
    projectPath: cleanProject,
    shortName,
    mode: input.taskMode || 'standard',
    prompt
  })
  if (!res.ok) {
    return {
      ok: false,
      targetMode: 'team',
      bundle,
      error: res.error || '创建 4-Agent 接管任务失败'
    }
  }
  await recordTakeoverHistory({
    ...baseHist,
    taskId: res.taskId ?? null,
    directSessionId: null
  }).catch(() => undefined)
  return {
    ok: true,
    targetMode: 'team',
    taskId: res.taskId ?? null,
    bundle,
    message: `已打包 ${bundle.extractedTurns} 条对话${bundle.artifacts.length > 0 ? ` + ${bundle.artifacts.length} 个产物` : ''}，交由钢铁侠 Kiro 接管继续执行`
  }
}
