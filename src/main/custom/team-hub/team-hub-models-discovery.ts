import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type {
  TeamHubAgentId,
  TeamHubAgentModelCatalog,
  TeamHubModelEffortChoice,
  TeamHubModelOption
} from '../../../shared/custom/team-hub/team-hub-types'

const execFileAsync = promisify(execFile)
const HOME = homedir()
const LOCAL_BIN = join(HOME, '.local', 'bin')
const ORCA_BIN = process.env.ORCA?.trim() || '/opt/homebrew/bin/orca'
const KIRO_BIN = join(LOCAL_BIN, 'kiro-cli')

export const MODEL_CMD_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  PATH: `${LOCAL_BIN}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH || ''}`
}

export const KIRO_SETTINGS_PATH = join(HOME, '.kiro', 'settings', 'cli.json')
const CODEX_CONFIG_PATH = join(HOME, '.codex', 'config.toml')
const CURSOR_CONFIG_PATH = join(HOME, '.cursor', 'cli-config.json')

const KIRO_EFFORT_CHOICES: TeamHubModelEffortChoice[] = [
  { value: 'low', label: 'Low · 轻量' },
  { value: 'medium', label: 'Medium · 均衡' },
  { value: 'high', label: 'High · 深度' },
  { value: 'xhigh', label: 'XHigh · 极深' },
  { value: 'max', label: 'Max · 极限' }
]

const CODEX_FALLBACK_EFFORTS: TeamHubModelEffortChoice[] = [
  { value: 'low', label: 'Low · 轻量' },
  { value: 'medium', label: 'Medium · 均衡' },
  { value: 'high', label: 'High · 深度' },
  { value: 'xhigh', label: 'XHigh · 极深' },
  { value: 'max', label: 'Max · 极限' },
  { value: 'ultra', label: 'Ultra · 旗舰' },
  { value: 'persistent', label: 'Persistent · 持久' }
]

const CURSOR_CLI_EFFORT_SET = new Set([
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'extra-high',
  'max'
])

const EFFORT_LABELS: Record<string, string> = {
  none: 'None · 关闭',
  minimal: 'Minimal · 极简',
  low: 'Low · 轻量',
  medium: 'Medium · 均衡',
  high: 'High · 深度',
  xhigh: 'XHigh · 极深',
  'extra-high': 'Extra High · 极深',
  max: 'Max · 极限',
  ultra: 'Ultra · 旗舰',
  persistent: 'Persistent · 持久'
}

function labelEffort(value: string, rawLabel?: string): string {
  return EFFORT_LABELS[value] || rawLabel || value
}

export async function readKiroCliDefaults(): Promise<{
  model: string | null
  effort: string | null
}> {
  try {
    const raw = JSON.parse(await readFile(KIRO_SETTINGS_PATH, 'utf8')) as Record<string, unknown>
    const model = typeof raw['chat.defaultModel'] === 'string' ? raw['chat.defaultModel'] : null
    const defaults = raw['chat.modelDefaults'] as
      | Record<string, { output_config?: { effort?: string } }>
      | undefined
    const effort =
      model && typeof defaults?.[model]?.output_config?.effort === 'string'
        ? defaults[model].output_config.effort
        : null
    return { model, effort }
  } catch {
    return { model: null, effort: null }
  }
}

export async function readCodexCliDefaults(): Promise<{
  model: string | null
  effort: string | null
}> {
  try {
    const text = await readFile(CODEX_CONFIG_PATH, 'utf8')
    const model = /^model\s*=\s*"([^"]+)"/m.exec(text)?.[1] ?? null
    const effort = /^model_reasoning_effort\s*=\s*"([^"]+)"/m.exec(text)?.[1] ?? null
    return { model, effort }
  } catch {
    return { model: null, effort: null }
  }
}

export async function readCursorCliDefaults(): Promise<{
  model: string | null
  effort: string | null
}> {
  try {
    const raw = JSON.parse(await readFile(CURSOR_CONFIG_PATH, 'utf8')) as {
      selectedModel?: { modelId?: string; parameters?: { id?: string; value?: string }[] }
      model?: { modelId?: string }
    }
    const model = raw.selectedModel?.modelId || raw.model?.modelId || null
    const effortParam = raw.selectedModel?.parameters?.find((p) => p.id === 'reasoning_effort')
    const effort =
      effortParam?.value && CURSOR_CLI_EFFORT_SET.has(effortParam.value) ? effortParam.value : null
    return { model, effort }
  } catch {
    return { model: null, effort: null }
  }
}

function extractFirstJson(raw: string): Record<string, unknown> | null {
  const idx = raw.indexOf('{')
  if (idx === -1) {
    return null
  }
  try {
    return JSON.parse(raw.slice(idx)) as Record<string, unknown>
  } catch {
    return null
  }
}

async function discoverKiroCatalog(): Promise<TeamHubAgentModelCatalog> {
  const defaults = await readKiroCliDefaults()
  const base: TeamHubAgentModelCatalog = {
    agent: 'kiro',
    models: [],
    cliDefaultModel: defaults.model,
    cliDefaultEffort: defaults.effort,
    applyMode: 'kiro-settings',
    applyHint:
      '同步写入 ~/.kiro/settings/cli.json；新开任务 (/new) 或新会话立即生效（不打断当前对话）',
    fetchedAt: new Date().toLocaleTimeString(),
    error: null
  }

  try {
    const { stdout } = await execFileAsync(
      KIRO_BIN,
      ['chat', '--list-models', '--format', 'json'],
      {
        env: MODEL_CMD_ENV,
        timeout: 15_000,
        maxBuffer: 2 * 1024 * 1024
      }
    )
    const parsed = extractFirstJson(stdout)
    const rows = Array.isArray(parsed?.models) ? (parsed.models as Record<string, unknown>[]) : []
    base.models = rows
      .filter((r) => typeof r.model_id === 'string' && r.model_id.trim())
      .map((r): TeamHubModelOption => {
        const id = String(r.model_id)
        const rate = typeof r.rate_multiplier === 'number' ? r.rate_multiplier : null
        return {
          id,
          label: typeof r.model_name === 'string' ? r.model_name : id,
          description: typeof r.description === 'string' ? r.description : null,
          isDefault: id === parsed?.default_model,
          defaultEffort: id === 'auto' ? null : 'high',
          efforts: id === 'auto' ? [] : KIRO_EFFORT_CHOICES,
          rateMultiplier: rate
        }
      })
  } catch (err) {
    base.error = err instanceof Error ? err.message : String(err)
  }

  if (defaults.model && !base.models.some((m) => m.id === defaults.model)) {
    base.models.unshift({
      id: defaults.model,
      label: defaults.model,
      efforts: defaults.model === 'auto' ? [] : KIRO_EFFORT_CHOICES,
      defaultEffort: defaults.effort
    })
  }
  return base
}

async function discoverOrcaWorkerCatalog(
  agent: 'antigravity' | 'codex' | 'cursor'
): Promise<TeamHubAgentModelCatalog> {
  const defaults =
    agent === 'codex'
      ? await readCodexCliDefaults()
      : agent === 'cursor'
        ? await readCursorCliDefaults()
        : { model: 'gemini-4-neon', effort: 'xhigh' }

  const applyHint =
    agent === 'antigravity'
      ? '派发方案阶段 / 总控接管时自动透传 worker-start --model --effort'
      : agent === 'codex'
        ? '派发执行阶段 / 兜底审查时自动透传 worker-start --model --effort'
        : '派发审查阶段 / 兜底执行时自动透传 worker-start --model --effort'

  const base: TeamHubAgentModelCatalog = {
    agent,
    models: [],
    cliDefaultModel: defaults.model,
    cliDefaultEffort: defaults.effort,
    applyMode: 'worker-start',
    applyHint,
    fetchedAt: new Date().toLocaleTimeString(),
    error: null
  }

  try {
    const { stdout } = await execFileAsync(
      ORCA_BIN,
      ['agent', 'models', '--agent', agent, '--json'],
      { env: MODEL_CMD_ENV, timeout: 20_000, maxBuffer: 4 * 1024 * 1024 }
    )
    const parsed = extractFirstJson(stdout)
    const result = parsed?.result as { models?: Record<string, unknown>[] } | undefined
    const rows = Array.isArray(result?.models) ? result.models : []
    base.models = rows
      .filter((r) => typeof r.id === 'string' && r.id.trim())
      .map((r): TeamHubModelOption => {
        const id = String(r.id)
        const rawEfforts = Array.isArray(r.efforts)
          ? (r.efforts as { value?: string; label?: string }[])
          : []
        const efforts: TeamHubModelEffortChoice[] = rawEfforts
          .filter((e) => typeof e.value === 'string' && e.value.trim())
          .filter((e) => agent !== 'cursor' || CURSOR_CLI_EFFORT_SET.has(String(e.value)))
          .map((e) => ({
            value: String(e.value),
            label: labelEffort(String(e.value), e.label)
          }))
        const defEff =
          typeof r.defaultEffort === 'string' &&
          (agent !== 'cursor' || CURSOR_CLI_EFFORT_SET.has(r.defaultEffort))
            ? r.defaultEffort
            : null
        return {
          id,
          label: typeof r.label === 'string' ? r.label : id,
          description: typeof r.description === 'string' ? r.description : null,
          isDefault: Boolean(r.isDefault),
          defaultEffort: defEff,
          efforts
        }
      })
  } catch (err) {
    base.error = err instanceof Error ? err.message : String(err)
  }

  if (defaults.model && !base.models.some((m) => m.id === defaults.model)) {
    base.models.unshift({
      id: defaults.model,
      label: `${defaults.model} (本机 CLI 配置)`,
      defaultEffort: defaults.effort,
      efforts: agent === 'codex' ? CODEX_FALLBACK_EFFORTS : []
    })
  }
  return base
}

export async function discoverAllAgentModelCatalogs(): Promise<
  Record<TeamHubAgentId, TeamHubAgentModelCatalog>
> {
  const [kiro, antigravity, codex, cursor] = await Promise.all([
    discoverKiroCatalog(),
    discoverOrcaWorkerCatalog('antigravity'),
    discoverOrcaWorkerCatalog('codex'),
    discoverOrcaWorkerCatalog('cursor')
  ])
  return { kiro, antigravity, codex, cursor }
}
