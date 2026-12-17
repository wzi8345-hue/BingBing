import { execFile } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type {
  TeamHubAgentId,
  TeamHubLiveSwitchResult
} from '../../../shared/custom/team-hub/team-hub-types'
import { MODEL_CMD_ENV } from './team-hub-models-discovery'

const execFileAsync = promisify(execFile)
const CODEX_CONFIG_PATH = join(homedir(), '.codex', 'config.toml')
const ORCA_BIN = process.env.ORCA?.trim() || '/opt/homebrew/bin/orca'

const CURSOR_VARIANT_SUFFIX_RE =
  /-(?:none|minimal|low|medium|high|xhigh|extra-high|max|fast|thinking)$/

export function composeCursorMidSessionModel(modelId: string, effort: string): string {
  const trimmed = modelId.trim()
  if (!trimmed || trimmed === 'auto' || trimmed === 'default') {
    return 'auto'
  }
  if (CURSOR_VARIANT_SUFFIX_RE.test(trimmed)) {
    return trimmed
  }
  const cleanEffort = effort.trim()
  const effortSuffix = cleanEffort ? `-${cleanEffort === 'extra-high' ? 'xhigh' : cleanEffort}` : ''
  const thinkingSuffix = trimmed.startsWith('claude-') && effortSuffix ? '-thinking' : ''
  return `${trimmed}${thinkingSuffix}${effortSuffix}`
}

export function updateCodexConfigTomlText(rawToml: string, model: string, effort: string): string {
  const lines = rawToml ? rawToml.split(/\r?\n/) : []
  const firstSectionIdx = lines.findIndex((l) => /^\s*\[/.test(l))
  const headerEnd = firstSectionIdx === -1 ? lines.length : firstSectionIdx
  const header = lines.slice(0, headerEnd)
  const rest = lines.slice(headerEnd)

  let foundModel = false
  let foundEffort = false
  const nextHeader = header.map((line) => {
    if (model && /^\s*model\s*=/.test(line)) {
      foundModel = true
      return `model = "${model}"`
    }
    if (effort && /^\s*model_reasoning_effort\s*=/.test(line)) {
      foundEffort = true
      return `model_reasoning_effort = "${effort}"`
    }
    return line
  })

  const insertIdx = (() => {
    let idx = nextHeader.length
    while (idx > 0 && nextHeader[idx - 1].trim() === '') {
      idx -= 1
    }
    return idx
  })()

  const toInsert: string[] = []
  if (model && !foundModel) {
    toInsert.push(`model = "${model}"`)
  }
  if (effort && !foundEffort) {
    toInsert.push(`model_reasoning_effort = "${effort}"`)
  }
  if (toInsert.length > 0) {
    nextHeader.splice(insertIdx, 0, ...toInsert)
  }

  return `${[...nextHeader, ...rest].join('\n').replace(/\n+$/, '')}\n`
}

export async function syncCodexCliConfig(model: string, effort: string): Promise<void> {
  if (!model) {
    return
  }
  let raw = ''
  try {
    raw = await readFile(CODEX_CONFIG_PATH, 'utf8')
  } catch {
    // create fresh config if missing
  }
  const updated = updateCodexConfigTomlText(raw, model, effort)
  await mkdir(dirname(CODEX_CONFIG_PATH), { recursive: true })
  await writeFile(CODEX_CONFIG_PATH, updated, 'utf8')
}

export function buildLiveSwitchCommands(
  agent: TeamHubAgentId,
  model: string,
  effort: string
): string[] {
  const m = model.trim()
  const e = effort.trim()
  if (agent === 'kiro') {
    if (!m) {
      return []
    }
    return e && m !== 'auto' ? [`/model ${m}`, `/effort ${e}`] : [`/model ${m}`]
  }
  if (agent === 'cursor') {
    return m ? [`/model ${composeCursorMidSessionModel(m, e)}`] : []
  }
  if (agent === 'antigravity') {
    return e ? [`/effort ${e}`] : []
  }
  // Codex TUI `/model` opens an interactive picker rather than accepting args;
  // persist to ~/.codex/config.toml + team-models.json + Orca agentLaunchChoices instead.
  return []
}

async function sendTerminalSlashCommand(handle: string, command: string): Promise<void> {
  await execFileAsync(
    ORCA_BIN,
    ['terminal', 'send', '--terminal', handle, '--text', command, '--enter', '--json'],
    { env: MODEL_CMD_ENV, timeout: 10_000, maxBuffer: 1024 * 1024 }
  )
}

export async function applyLiveModelSwitchToTerminal(args: {
  agent: TeamHubAgentId
  model: string
  effort: string
  handle?: string | null
  busy?: boolean
}): Promise<TeamHubLiveSwitchResult> {
  const handle = args.handle?.trim() || ''
  if (!args.model) {
    return { applied: false, detail: '已恢复跟随默认配置，下次派发时生效' }
  }
  if (!handle) {
    return {
      applied: false,
      detail: '配置已实时落盘并对齐，下次派发该 Agent 时自动按新模型与推理档位启动'
    }
  }
  if (args.busy) {
    return {
      applied: false,
      detail: '配置已保存并对齐（该 Agent 正在执行当前轮，未中断；下一轮/下次派发自动生效）'
    }
  }

  const commands = buildLiveSwitchCommands(args.agent, args.model, args.effort)
  if (commands.length === 0) {
    return {
      applied: false,
      detail:
        args.agent === 'codex'
          ? '已同步 ~/.codex/config.toml、team-models.json 与 Orca 配置（Codex TUI 不支持无交互热切模型，下次派发或重开终端立即生效）'
          : '配置已同步保存，下次派发立即生效'
    }
  }

  try {
    for (let i = 0; i < commands.length; i += 1) {
      await sendTerminalSlashCommand(handle, commands[i])
      if (i + 1 < commands.length) {
        await new Promise((resolve) => setTimeout(resolve, 450))
      }
    }
    return {
      applied: true,
      detail: `已实时热切当前终端（${commands.join(' → ')}）并同步保存`
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      applied: false,
      detail: `配置已保存，但实时终端指令发送失败（下次派发仍会自动生效）：${msg.slice(0, 80)}`
    }
  }
}
