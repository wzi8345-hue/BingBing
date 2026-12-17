import { execFile } from 'node:child_process'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type {
  TeamHubAgentId,
  TeamHubDirectLaunchInput,
  TeamHubDirectLaunchResult,
  TeamHubDirectSessionRecord,
  TeamHubEscalateDirectInput,
  TeamHubEscalateDirectResult
} from '../../../shared/custom/team-hub/team-hub-types'
import { getTeamHubModelConfig } from './team-hub-models'
import { MODEL_CMD_ENV } from './team-hub-models-discovery'
import { createNewTeamHubTask } from './team-hub-projects'

const execFileAsync = promisify(execFile)
const ORCA_BIN = process.env.ORCA?.trim() || '/opt/homebrew/bin/orca'
const DEFAULT_SESSIONS_FILE = join(homedir(), '.orca', 'team-direct-sessions.json')
const MAX_SESSIONS = 25

const AGENT_NAMES: Record<TeamHubAgentId, string> = {
  kiro: '钢铁侠·Kiro',
  antigravity: '美国队长·Antigravity',
  codex: '雷神·Codex',
  cursor: '浩克·Cursor'
}

export async function listDirectAgentSessions(
  sessionsFile = DEFAULT_SESSIONS_FILE
): Promise<TeamHubDirectSessionRecord[]> {
  try {
    const parsed = JSON.parse(await readFile(sessionsFile, 'utf8')) as unknown
    if (Array.isArray(parsed)) {
      return parsed as TeamHubDirectSessionRecord[]
    }
  } catch {
    // ignore missing file
  }
  return []
}

async function saveDirectAgentSessions(
  records: TeamHubDirectSessionRecord[],
  sessionsFile = DEFAULT_SESSIONS_FILE
): Promise<void> {
  await mkdir(dirname(sessionsFile), { recursive: true })
  await writeFile(
    sessionsFile,
    `${JSON.stringify(records.slice(0, MAX_SESSIONS), null, 2)}\n`,
    'utf8'
  )
}

export async function launchDirectAgentSession(
  input: TeamHubDirectLaunchInput,
  sessionsFile = DEFAULT_SESSIONS_FILE
): Promise<TeamHubDirectLaunchResult> {
  const cleanRepo = input.projectPath.trim().replace(/\/+$/, '')
  const prompt = input.prompt.trim()
  if (!cleanRepo) {
    return { ok: false, error: '请先选择要打开的本地项目目录' }
  }
  if (!prompt) {
    return { ok: false, error: '请输入要发送给直连 Agent 的具体任务内容' }
  }
  const st = await stat(cleanRepo).catch(() => null)
  if (!st?.isDirectory()) {
    return { ok: false, error: `项目目录不存在：${cleanRepo}` }
  }

  let model: string | null = null
  let effort: string | null = null
  try {
    const cfg = await getTeamHubModelConfig(false)
    const sel = cfg.agents[input.agent]
    const cat = cfg.catalogs[input.agent]
    model = sel?.model || cat?.cliDefaultModel || null
    effort = sel?.effort || cat?.cliDefaultEffort || null
  } catch {
    // fall back to agent default
  }

  const surface: 'chat' | 'terminal' = input.surface === 'chat' ? 'chat' : 'terminal'
  const args = [
    'agent',
    'launch',
    '--agent',
    input.agent,
    '--worktree',
    `path:${cleanRepo}`,
    '--surface',
    surface,
    '--prompt',
    prompt,
    '--focus',
    '--json'
  ]
  if (model) {
    args.push('--model', model)
    if (effort) {
      args.push('--effort', effort)
    }
  }

  try {
    const { stdout, stderr } = await execFileAsync(ORCA_BIN, args, {
      cwd: cleanRepo,
      env: MODEL_CMD_ENV,
      timeout: 35_000,
      maxBuffer: 4 * 1024 * 1024
    })
    const idx = stdout.indexOf('{')
    const parsed =
      idx !== -1
        ? (JSON.parse(stdout.slice(idx)) as {
            ok?: boolean
            result?: {
              handle?: string
              terminalHandle?: string
              outcome?: { kind?: string; handle?: string }
            }
            error?: { message?: string }
          })
        : null
    if (parsed && parsed.ok === false) {
      return { ok: false, error: parsed.error?.message || stderr.trim() || '直连启动失败' }
    }
    const handle =
      parsed?.result?.outcome?.handle ||
      parsed?.result?.handle ||
      parsed?.result?.terminalHandle ||
      null
    const outcomeKind = parsed?.result?.outcome?.kind || surface
    const record: TeamHubDirectSessionRecord = {
      id: `direct_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      agent: input.agent,
      projectPath: cleanRepo,
      projectName: basename(cleanRepo),
      shortName: input.shortName?.trim() || `${AGENT_NAMES[input.agent]}·快车道`,
      prompt,
      model,
      effort,
      surface,
      handle,
      outcomeKind,
      createdAt: new Date().toISOString(),
      escalatedTaskId: null
    }
    const prev = await listDirectAgentSessions(sessionsFile)
    await saveDirectAgentSessions([record, ...prev], sessionsFile)
    return {
      ok: true,
      session: record,
      message: `已跳过 Kiro 总控，直连启动 ${AGENT_NAMES[input.agent]}${model ? `（${model}${effort ? `/${effort}` : ''}）` : ''}`
    }
  } catch (err) {
    const e = err as { stderr?: string; stdout?: string; message?: string }
    const detail = [e.stderr, e.stdout, e.message].filter(Boolean).join('\n').trim()
    return { ok: false, error: detail.slice(0, 500) || '直连启动 Agent 失败' }
  }
}

export async function escalateDirectSessionToTeam(
  input: TeamHubEscalateDirectInput,
  sessionsFile = DEFAULT_SESSIONS_FILE
): Promise<TeamHubEscalateDirectResult> {
  const sessions = await listDirectAgentSessions(sessionsFile)
  const idx = sessions.findIndex((s) => s.id === input.sessionId)
  if (idx === -1) {
    return { ok: false, sessionId: input.sessionId, error: '未找到对应的快车道会话记录' }
  }
  const rec = sessions[idx]
  const escalatedPrompt = [
    `【由快车道直连会话升级为 4-Agent 正式任务】`,
    `- 原直连 Agent：${AGENT_NAMES[rec.agent]}${rec.handle ? `（句柄：${rec.handle}）` : ''}`,
    `- 目标项目：\`${rec.projectPath}\``,
    `- 原始需求：\n${rec.prompt}`,
    input.extraNote?.trim() ? `\n- 升级补充说明：\n${input.extraNote.trim()}` : '',
    `\n请先检查该项目中是否已有未提交或刚完成的改动，再按标准 4-Agent 流程补齐方案、执行、审查与验收。`
  ]
    .filter(Boolean)
    .join('\n')

  const res = await createNewTeamHubTask({
    projectPath: rec.projectPath,
    shortName: `升级-${rec.shortName.slice(0, 14)}`,
    mode: input.mode || 'standard',
    prompt: escalatedPrompt
  })
  if (res.ok && res.taskId) {
    sessions[idx] = { ...rec, escalatedTaskId: res.taskId }
    await saveDirectAgentSessions(sessions, sessionsFile).catch(() => undefined)
  }
  return { ...res, sessionId: rec.id }
}
