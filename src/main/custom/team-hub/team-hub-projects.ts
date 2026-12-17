import { execFile } from 'node:child_process'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type {
  TeamHubCreateTaskInput,
  TeamHubCreateTaskResult,
  TeamHubProjectItem,
  TeamHubProjectsOverview
} from '../../../shared/custom/team-hub/team-hub-types'
import { selectTeamHubTask } from './team-hub-board-client'
import { pathExists, readTeamRepoPath, runGit } from './team-hub-branches-git'
import { MODEL_CMD_ENV } from './team-hub-models-discovery'
import { resolveModRepoRoot } from './team-hub-release-query'
import {
  buildTaskModeAndRulesPrefix,
  getTeamHubProjectRules,
  readArchivedTaskIds,
  readTaskProjectMap,
  recordTaskProject
} from './team-hub-rules'

const execFileAsync = promisify(execFile)
const HOME = homedir()
const ORCA_DIR = join(HOME, '.orca')
const TEAM_REPO_FILE = join(ORCA_DIR, 'team-repo')
const TEAM_STATE_FILE = join(ORCA_DIR, 'team-state')
const TEAM_BIN = join(HOME, '.local', 'bin', 'team')
const ORCA_BIN = process.env.ORCA?.trim() || '/opt/homebrew/bin/orca'

type RawOrcaProject = {
  id?: string
  displayName?: string
  kind?: string
  sourceRepoIds?: string[]
}

type RawOrcaWorktree = {
  path?: string
  displayName?: string
  isMainWorktree?: boolean
  prunable?: boolean
  projectId?: string
  repoId?: string
}

function normPath(p: string): string {
  return p.trim().replace(/\/+$/, '')
}

async function runOrcaJson<T>(args: string[], timeout = 12_000): Promise<T | null> {
  try {
    const { stdout } = await execFileAsync(ORCA_BIN, args, {
      env: MODEL_CMD_ENV,
      timeout,
      maxBuffer: 6 * 1024 * 1024
    })
    const idx = stdout.indexOf('{')
    if (idx === -1) {
      return null
    }
    return JSON.parse(stdout.slice(idx)) as T
  } catch {
    return null
  }
}

async function fetchOrcaProjectsAndWorktrees(): Promise<{
  projects: RawOrcaProject[]
  worktrees: RawOrcaWorktree[]
}> {
  const [projRes, wtRes] = await Promise.all([
    runOrcaJson<{ result?: { projects?: RawOrcaProject[] } }>(['project', 'list', '--json']),
    runOrcaJson<{ result?: { worktrees?: RawOrcaWorktree[] } }>(['worktree', 'list', '--json'])
  ])
  return {
    projects: Array.isArray(projRes?.result?.projects) ? projRes.result.projects : [],
    worktrees: Array.isArray(wtRes?.result?.worktrees) ? wtRes.result.worktrees : []
  }
}

async function readStateTaskId(): Promise<string | null> {
  try {
    const raw = await readFile(TEAM_STATE_FILE, 'utf8')
    const m = /^TASK_ID=(task_[0-9a-f]{12})/m.exec(raw)
    return m?.[1] ?? null
  } catch {
    return null
  }
}

async function deriveOrcaProjectId(repoPath: string, kind: 'git' | 'folder'): Promise<string> {
  const fallbackName = basename(repoPath).replace(/[^a-zA-Z0-9._-]/g, '-') || 'project'
  if (kind === 'folder') {
    return `local:${fallbackName.toLowerCase()}`
  }
  const remote = await runGit(repoPath, ['remote', 'get-url', 'origin'], 4000)
  const url = remote.ok ? remote.stdout.trim() : ''
  const gh = /github\.com[:/]([^/]+)\/([^/.]+?)(?:\.git)?$/i.exec(url)
  if (gh) {
    return `github:${gh[1].toLowerCase()}/${gh[2].toLowerCase()}`
  }
  const generic = /(?:https?:\/\/|git@)([^/:]+)[:/](.+?)(?:\.git)?$/i.exec(url)
  if (generic) {
    return `git:${generic[1].toLowerCase()}/${generic[2].toLowerCase()}`
  }
  return `local:${fallbackName.toLowerCase()}`
}

async function ensureProjectRegisteredInOrca(repoPath: string): Promise<void> {
  const clean = normPath(repoPath)
  const { worktrees } = await fetchOrcaProjectsAndWorktrees()
  if (worktrees.some((w) => w.path && normPath(w.path) === clean)) {
    return
  }
  const kind: 'git' | 'folder' = (await pathExists(join(clean, '.git'))) ? 'git' : 'folder'
  const projectId = await deriveOrcaProjectId(clean, kind)
  await runOrcaJson(
    [
      'project',
      'setup-existing-folder',
      '--project',
      projectId,
      '--host',
      'local',
      '--path',
      clean,
      '--kind',
      kind,
      '--display-name',
      basename(clean),
      '--json'
    ],
    15_000
  )
}

export async function listTeamHubProjects(): Promise<TeamHubProjectsOverview> {
  const [
    { projects: rawProjects, worktrees },
    teamRepoRaw,
    modRepoRaw,
    taskProjectMap,
    archivedTaskIds
  ] = await Promise.all([
    fetchOrcaProjectsAndWorktrees(),
    readTeamRepoPath(),
    resolveModRepoRoot().catch(() => ''),
    readTaskProjectMap(),
    readArchivedTaskIds()
  ])

  const currentRepoPath = teamRepoRaw ? normPath(teamRepoRaw) : ''
  const byRepoPath = new Map<string, TeamHubProjectItem>()

  for (const proj of rawProjects) {
    const repoIds = new Set(Array.isArray(proj.sourceRepoIds) ? proj.sourceRepoIds : [])
    const ownedWts = worktrees.filter(
      (w) =>
        Boolean(w.path) &&
        !w.prunable &&
        ((proj.id && w.projectId === proj.id) || (w.repoId && repoIds.has(w.repoId)))
    )
    const mainWt = ownedWts.find((w) => w.isMainWorktree) ?? ownedWts[0]
    if (!mainWt?.path) {
      continue
    }
    const cleanRepo = normPath(mainWt.path)
    if (!(await pathExists(cleanRepo))) {
      continue
    }
    const hubWt = ownedWts.find(
      (w) =>
        w.path &&
        (basename(normPath(w.path)) === 'agent-group' ||
          w.displayName?.trim().toLowerCase() === 'agent-group')
    )
    const kind: 'git' | 'folder' = proj.kind === 'folder' ? 'folder' : 'git'
    const name =
      kind === 'folder'
        ? mainWt.displayName?.trim() || proj.displayName?.trim() || basename(cleanRepo)
        : proj.displayName?.trim() || basename(cleanRepo)

    byRepoPath.set(cleanRepo, {
      id: proj.id || cleanRepo,
      name,
      repoPath: cleanRepo,
      kiroWorktreePath: hubWt?.path ? normPath(hubWt.path) : cleanRepo,
      kind,
      isCurrentDefault: cleanRepo === currentRepoPath,
      registeredInOrca: true
    })
  }

  const extraCandidates = [currentRepoPath, modRepoRaw ? normPath(modRepoRaw) : '']
  for (const cand of extraCandidates) {
    if (!cand || byRepoPath.has(cand) || !(await pathExists(cand))) {
      continue
    }
    const kind: 'git' | 'folder' = (await pathExists(join(cand, '.git'))) ? 'git' : 'folder'
    byRepoPath.set(cand, {
      id: `local:${basename(cand)}`,
      name: basename(cand),
      repoPath: cand,
      kiroWorktreePath: cand,
      kind,
      isCurrentDefault: cand === currentRepoPath,
      registeredInOrca: false
    })
  }

  const items = [...byRepoPath.values()].sort((a, b) => {
    if (a.isCurrentDefault !== b.isCurrentDefault) {
      return a.isCurrentDefault ? -1 : 1
    }
    if (a.kind !== b.kind) {
      return a.kind === 'git' ? -1 : 1
    }
    return a.name.localeCompare(b.name)
  })

  return {
    currentRepoPath: currentRepoPath || items[0]?.repoPath || '',
    projects: items,
    taskProjectMap,
    archivedTaskIds
  }
}

export async function setActiveTeamHubProject(repoPath: string): Promise<TeamHubProjectsOverview> {
  const clean = normPath(repoPath)
  const st = await stat(clean).catch(() => null)
  if (!st?.isDirectory()) {
    throw new Error(`项目目录不存在：${clean}`)
  }
  await ensureProjectRegisteredInOrca(clean)
  await mkdir(dirname(TEAM_REPO_FILE), { recursive: true })
  await writeFile(TEAM_REPO_FILE, `${clean}\n`, 'utf8')
  return listTeamHubProjects()
}

export async function createNewTeamHubTask(
  input: TeamHubCreateTaskInput
): Promise<TeamHubCreateTaskResult> {
  const prompt = input.prompt.trim()
  const cleanRepo = normPath(input.projectPath || '')
  if (!prompt) {
    return { ok: false, error: '请输入新任务的具体需求内容' }
  }
  if (!cleanRepo) {
    return { ok: false, error: '请先选择要开发的本地项目' }
  }

  try {
    const [overview, rulesSnap] = await Promise.all([
      setActiveTeamHubProject(cleanRepo),
      getTeamHubProjectRules(cleanRepo)
    ])
    const project = overview.projects.find((p) => normPath(p.repoPath) === cleanRepo)
    const kiroWorktreePath = project?.kiroWorktreePath || cleanRepo
    const cleanShort = (input.shortName || '').trim().replace(/^#+/, '').replace(/\s+/g, '-')
    const prefix = buildTaskModeAndRulesPrefix(input.mode, rulesSnap.rules)
    const fullBody = prefix ? `${prefix}\n\n${prompt}` : prompt
    const taskArg = cleanShort ? `#${cleanShort} ${fullBody}` : fullBody

    const env: NodeJS.ProcessEnv = {
      ...MODEL_CMD_ENV,
      TEAM_REPO: cleanRepo,
      TEAM_LAUNCH_WORKTREE: `path:${kiroWorktreePath}`,
      TEAM_FORCE_NEW_SESSION: '1'
    }
    if (input.targetCwd?.trim()) {
      env.TEAM_TARGET_CWD = normPath(input.targetCwd)
    }
    const { stdout, stderr } = await execFileAsync(TEAM_BIN, ['--new', taskArg], {
      cwd: cleanRepo,
      timeout: 75_000,
      maxBuffer: 4 * 1024 * 1024,
      env
    })
    const combined = [stdout, stderr].filter(Boolean).join('\n').trim()
    const matches = [...combined.matchAll(/task_[0-9a-f]{12}/g)]
    const newTaskId = matches.at(-1)?.[0] || (await readStateTaskId())
    if (newTaskId) {
      await recordTaskProject(newTaskId, cleanRepo)
      await selectTeamHubTask(newTaskId).catch(() => undefined)
    }
    return {
      ok: true,
      taskId: newTaskId,
      projectPath: cleanRepo,
      output: combined || '已开启全新 Kiro 会话并创建新任务'
    }
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string }
    const detail = [e.stderr, e.stdout, e.message].filter(Boolean).join('\n').trim()
    return {
      ok: false,
      projectPath: cleanRepo,
      error: detail.slice(0, 600) || '新开 Kiro 会话失败'
    }
  }
}
