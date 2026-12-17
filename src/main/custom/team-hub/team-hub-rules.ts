import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type {
  TeamHubProjectRuleItem,
  TeamHubProjectRulesSnapshot,
  TeamHubTaskMode
} from '../../../shared/custom/team-hub/team-hub-types'

const ORCA_DIR = join(homedir(), '.orca')
const RULES_FILE = join(ORCA_DIR, 'team-project-rules.json')
const ARCHIVED_FILE = join(ORCA_DIR, 'team-archived-tasks.json')
const TASK_PROJECTS_FILE = join(ORCA_DIR, 'team-task-projects.json')

export async function readTaskProjectMap(): Promise<Record<string, string>> {
  try {
    const parsed = JSON.parse(await readFile(TASK_PROJECTS_FILE, 'utf8')) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>
    }
  } catch {
    // ignore missing map
  }
  return {}
}

export async function recordTaskProject(taskId: string, repoPath: string): Promise<void> {
  const cleanTid = taskId.trim()
  const cleanRepo = normPath(repoPath)
  if (!cleanTid || !cleanRepo) {
    return
  }
  const prev = await readTaskProjectMap()
  prev[cleanTid] = cleanRepo
  await mkdir(ORCA_DIR, { recursive: true })
  await writeFile(TASK_PROJECTS_FILE, `${JSON.stringify(prev, null, 2)}\n`, 'utf8')
}

const DEFAULT_RULES: TeamHubProjectRuleItem[] = [
  { id: 'rule-no-push', text: '仅合入本地 main 分支，未经确认绝不 push 远端', enabled: true },
  { id: 'rule-verify', text: '代码改动必须附带可复现测试或真实对照验证结果', enabled: true },
  { id: 'rule-minimal', text: '优先最小根因修复，不在错误设计上继续打补丁', enabled: true }
]

type PersistedRulesStore = {
  version: number
  projects: Record<string, { rules: TeamHubProjectRuleItem[]; updatedAt: string }>
}

function normPath(p: string): string {
  return p.trim().replace(/\/+$/, '')
}

async function readRulesStore(): Promise<PersistedRulesStore> {
  try {
    const raw = JSON.parse(await readFile(RULES_FILE, 'utf8')) as Partial<PersistedRulesStore>
    if (raw && typeof raw.projects === 'object' && raw.projects !== null) {
      return { version: 1, projects: raw.projects }
    }
  } catch {
    // initialize default store lazily
  }
  return { version: 1, projects: {} }
}

export async function getTeamHubProjectRules(
  repoPath: string
): Promise<TeamHubProjectRulesSnapshot> {
  const key = normPath(repoPath)
  if (!key) {
    return { repoPath: '', rules: DEFAULT_RULES.map((r) => ({ ...r })), updatedAt: null }
  }
  const store = await readRulesStore()
  const entry = store.projects[key]
  if (!entry || !Array.isArray(entry.rules)) {
    return { repoPath: key, rules: DEFAULT_RULES.map((r) => ({ ...r })), updatedAt: null }
  }
  return { repoPath: key, rules: entry.rules, updatedAt: entry.updatedAt || null }
}

export async function saveTeamHubProjectRules(
  repoPath: string,
  rules: TeamHubProjectRuleItem[]
): Promise<TeamHubProjectRulesSnapshot> {
  const key = normPath(repoPath)
  const cleaned: TeamHubProjectRuleItem[] = rules
    .map((r, idx) => ({
      id: String(r.id || `rule-${idx + 1}`).trim(),
      text: String(r.text || '').trim(),
      enabled: Boolean(r.enabled)
    }))
    .filter((r) => r.text.length > 0)
    .slice(0, 20)

  const updatedAt = new Date().toISOString()
  if (key) {
    const store = await readRulesStore()
    store.projects[key] = { rules: cleaned, updatedAt }
    await mkdir(ORCA_DIR, { recursive: true })
    await writeFile(RULES_FILE, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
  }
  return { repoPath: key, rules: cleaned, updatedAt }
}

export function buildTaskModeAndRulesPrefix(
  mode: TeamHubTaskMode | undefined,
  rules: TeamHubProjectRuleItem[]
): string {
  const parts: string[] = []
  if (mode === 'quick') {
    parts.push('【协作模式：快速直修】跳过冗长重方案，确认根因后直接最小改动并运行验证。')
  } else if (mode === 'readonly') {
    parts.push(
      '【协作模式：只读诊断】仅排查代码、日志与运行态并输出结论，不修改文件、不新建 worktree。'
    )
  }
  const activeRules = rules.filter((r) => r.enabled && r.text.trim()).map((r) => r.text.trim())
  if (activeRules.length > 0) {
    parts.push(`【项目红线】${activeRules.join('；')}`)
  }
  return parts.join('\n')
}

export async function readArchivedTaskIds(): Promise<string[]> {
  try {
    const parsed = JSON.parse(await readFile(ARCHIVED_FILE, 'utf8')) as unknown
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    }
  } catch {
    // ignore missing file
  }
  return []
}

export async function toggleArchivedTaskId(taskId: string, archived: boolean): Promise<string[]> {
  const cleanId = taskId.trim()
  const prev = await readArchivedTaskIds()
  if (!cleanId) {
    return prev
  }
  const next = archived
    ? prev.includes(cleanId)
      ? prev
      : [...prev, cleanId]
    : prev.filter((id) => id !== cleanId)
  await mkdir(ORCA_DIR, { recursive: true })
  await writeFile(ARCHIVED_FILE, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}
