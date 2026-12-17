import { execFile } from 'node:child_process'
import { access, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import type {
  TeamHubAutoStartStatus,
  TeamHubFeishuApproval,
  TeamHubFeishuSnapshot,
  TeamHubFeishuTaskItem
} from '../../../shared/custom/team-hub/team-hub-types'

import { resolveModRepoRoot } from './team-hub-release-query'

const execFileAsync = promisify(execFile)

const HOME = homedir()
const TEAM_BOARD_SCRIPT = join(HOME, '.orca', 'team-board', 'team_board.py')

const FEISHU_LAUNCH_LABEL =
  process.env.FEISHU_GATEWAY_LABEL?.trim() || 'com.bingbing.feishu-gateway'
const FEISHU_GATEWAY_DB = join(HOME, '.codex', 'feishu-gateway', 'gateway.sqlite')
const FEISHU_RELAY_DB = join(HOME, '.codex', 'feishu-gateway', 'teams', 'team-relay.sqlite3')
const FEISHU_TEAMS_JSON =
  process.env.FEISHU_TEAMS_JSON?.trim() ||
  join(HOME, '.config', 'feishu-codex-gateway', 'teams.json')
const FEISHU_LOG_FILE = join(HOME, 'Library', 'Logs', 'feishu-codex-gateway.log')
const FEISHU_CURRENT_LINK = join(HOME, '.local', 'share', 'feishu-codex-gateway', 'current')

const AUTOSTART_LABEL = 'com.bingbing.app'
const LEGACY_AUTOSTART_PLIST = join(HOME, 'Library', 'LaunchAgents', 'com.bingbing.orca-nexus.plist')
const AUTOSTART_PLIST = join(HOME, 'Library', 'LaunchAgents', `${AUTOSTART_LABEL}.plist`)
const PACKAGED_APP_PATH = '/Applications/饼饼.app'

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function querySqliteReadOnly<T>(dbPath: string, sql: string): Promise<T[]> {
  if (!(await fileExists(dbPath))) {
    return []
  }
  try {
    const { stdout } = await execFileAsync('sqlite3', ['-readonly', '-json', dbPath, sql], {
      timeout: 3000,
      maxBuffer: 2 * 1024 * 1024
    })
    const trimmed = stdout.trim()
    if (!trimmed) {
      return []
    }
    return JSON.parse(trimmed) as T[]
  } catch {
    return []
  }
}

function redactSecrets(line: string): string {
  return line.replace(/(token|secret|key|app_secret)([=: ]+)[^ ,"}]+/gi, '$1$2<REDACTED>')
}

export async function getFeishuGatewaySnapshot(): Promise<TeamHubFeishuSnapshot> {
  const snapshot: TeamHubFeishuSnapshot = {
    running: false,
    pid: null,
    label: FEISHU_LAUNCH_LABEL,
    releaseName: 'feishu-codex-gateway',
    teams: [],
    recentTasks: [],
    pendingApprovals: [],
    recentLogLines: [],
    updatedAt: new Date().toLocaleTimeString(),
    error: null
  }

  if (process.platform === 'darwin') {
    try {
      const { stdout } = await execFileAsync('launchctl', ['list', FEISHU_LAUNCH_LABEL], {
        timeout: 2500
      })
      const pidMatch = /"PID"\s*=\s*(\d+)/.exec(stdout)
      if (pidMatch) {
        snapshot.pid = Number.parseInt(pidMatch[1], 10)
        snapshot.running = snapshot.pid > 0
      }
    } catch {
      snapshot.running = false
    }
  }

  try {
    const { stdout } = await execFileAsync('readlink', [FEISHU_CURRENT_LINK], { timeout: 1500 })
    const target = stdout.trim()
    if (target) {
      snapshot.releaseName = basename(target)
    }
  } catch {
    // ignore
  }

  try {
    const rawTeams = JSON.parse(await readFile(FEISHU_TEAMS_JSON, 'utf8')) as {
      teams?: Record<
        string,
        {
          label?: string
          domain_pack?: string
          owner_run?: string
          branches?: Record<string, { repository?: string }>
        }
      >
    }
    snapshot.teams = Object.entries(rawTeams.teams || {}).map(([id, cfg]) => ({
      id,
      label: cfg.label || id,
      domainPack: cfg.domain_pack || 'default',
      ownerRun: cfg.owner_run || '',
      repository: cfg.branches?.main?.repository || ''
    }))
  } catch {
    // ignore
  }

  const [relayRows, directRows, approvalRows] = await Promise.all([
    querySqliteReadOnly<{
      request_id: string
      team: string
      line: string
      state: string
      text: string
      result: string | null
      created_at: string
      updated_at: string
    }>(
      FEISHU_RELAY_DB,
      'SELECT request_id, team, line, state, text, result, created_at, updated_at FROM requests ORDER BY updated_at DESC LIMIT 10;'
    ),
    querySqliteReadOnly<{
      thread_id: string
      turn_id: string
      status: string
      content: string
      created_at: string
      updated_at: string
    }>(
      FEISHU_GATEWAY_DB,
      'SELECT thread_id, turn_id, status, content, created_at, updated_at FROM task_results ORDER BY updated_at DESC LIMIT 8;'
    ),
    querySqliteReadOnly<{
      token: string
      kind: string
      status: string
      created_at: string
      expires_at: string
    }>(
      FEISHU_GATEWAY_DB,
      "SELECT token, kind, status, created_at, expires_at FROM approvals WHERE status = 'pending' ORDER BY created_at DESC LIMIT 5;"
    )
  ])

  const tasks: TeamHubFeishuTaskItem[] = []
  for (const r of relayRows) {
    tasks.push({
      id: r.request_id,
      source: 'team-relay',
      team: r.team || 'team',
      line: r.line || 'main',
      state: r.state || 'unknown',
      text: (r.text || '').slice(0, 260),
      reply: r.result ? r.result.slice(0, 260) : null,
      createdAt: r.created_at || '',
      updatedAt: r.updated_at || ''
    })
  }
  for (const d of directRows) {
    tasks.push({
      id: `${d.thread_id}:${d.turn_id}`,
      source: 'direct-task',
      team: '飞书直连',
      line: 'codex',
      state: d.status || 'completed',
      text: (d.content || '').slice(0, 260),
      reply: null,
      createdAt: d.created_at || '',
      updatedAt: d.updated_at || ''
    })
  }
  tasks.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
  snapshot.recentTasks = tasks.slice(0, 12)

  snapshot.pendingApprovals = approvalRows.map((a): TeamHubFeishuApproval => ({
    token: a.token.slice(0, 8),
    kind: a.kind,
    status: a.status,
    createdAt: a.created_at,
    expiresAt: a.expires_at
  }))

  try {
    const content = await readFile(FEISHU_LOG_FILE, 'utf8')
    snapshot.recentLogLines = content.trim().split('\n').slice(-18).map(redactSecrets)
  } catch {
    // ignore
  }

  return snapshot
}

export async function getAutoStartStatus(): Promise<TeamHubAutoStartStatus> {
  const supported = process.platform === 'darwin'
  const [plistExists, appExists] = await Promise.all([
    fileExists(AUTOSTART_PLIST),
    fileExists(PACKAGED_APP_PATH)
  ])
  return {
    supported,
    enabled: supported && plistExists,
    plistPath: AUTOSTART_PLIST,
    targetAppPath: PACKAGED_APP_PATH,
    packagedAppExists: appExists
  }
}

export async function setAutoStartEnabled(enabled: boolean): Promise<TeamHubAutoStartStatus> {
  if (process.platform !== 'darwin') {
    return getAutoStartStatus()
  }

  if (!enabled) {
    for (const plist of [AUTOSTART_PLIST, LEGACY_AUTOSTART_PLIST]) {
      try {
        await execFileAsync('launchctl', ['unload', plist], { timeout: 3000 })
      } catch {
        // ignore
      }
      try {
        await unlink(plist)
      } catch {
        // ignore
      }
    }
    return getAutoStartStatus()
  }

  const appExists = await fileExists(PACKAGED_APP_PATH)
  const devRoot = appExists ? '' : await resolveModRepoRoot().catch(() => process.cwd())
  const launcherCmd = appExists
    ? `open -a "${PACKAGED_APP_PATH}"`
    : `"${join(devRoot || process.cwd(), 'local-mod', 'dev.sh')}"`

  const plistContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${AUTOSTART_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>-lc</string>
    <string>python3 "${TEAM_BOARD_SCRIPT}" --no-window >/dev/null 2>&1 || true; ${launcherCmd}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>LimitLoadToSessionType</key>
  <string>Aqua</string>
  <key>StandardOutPath</key>
  <string>${join(HOME, 'Library', 'Logs', 'orca-nexus-autostart.log')}</string>
  <key>StandardErrorPath</key>
  <string>${join(HOME, 'Library', 'Logs', 'orca-nexus-autostart.error.log')}</string>
</dict>
</plist>
`

  await mkdir(join(HOME, 'Library', 'LaunchAgents'), { recursive: true })
  try {
    await unlink(LEGACY_AUTOSTART_PLIST)
  } catch {
    // ignore
  }
  await writeFile(AUTOSTART_PLIST, plistContent, 'utf8')
  return getAutoStartStatus()
}
