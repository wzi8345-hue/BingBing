import { execFile, spawn } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const HOME = homedir()
const DEFAULT_MOD_REPO = join(HOME, 'BingBing')
const REPO_POINTER_FILE = join(HOME, '.orca', 'bingbing-mod-repo.json')
const GITHUB_RELEASES_API = 'https://api.github.com/repos/stablyai/orca/releases?per_page=20'
const SEMVER_TAG_RE = /^v(\d+)\.(\d+)\.(\d+)$/

function buildCleanChildEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  delete env.NODE_ENV
  delete env.ELECTRON_RUN_AS_NODE
  const extraPaths = [
    join(HOME, '.cargo', 'bin'),
    join(HOME, '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin'
  ]
  env.PATH = `${extraPaths.join(':')}:${env.PATH || ''}`
  return env
}

export const ENRICHED_ENV: NodeJS.ProcessEnv = buildCleanChildEnv()

export function extractFailureReason(fullOut: string, fallback: string): string {
  const lines = fullOut.split(/\r?\n/).map(stripAnsi).filter(Boolean)
  const hit = lines
    .toReversed()
    .find((l) =>
      /(?:\[ERR\]|error TS\d+|ERR_PNPM|ENOENT|EACCES|Command failed|exited with code|fatal:|missing \/Applications|Permission denied)/i.test(
        l
      )
    )
  return hit ? `${fallback}：${hit.slice(0, 180)}` : fallback
}

export function stripAnsi(line: string): string {
  // oxlint-disable-next-line no-control-regex
  return line.replace(/\u001B\[[0-9;]*[A-Za-z]/g, '').trim()
}

export async function runStreamingScript(
  scriptPath: string,
  args: string[],
  cwd: string,
  onLine: (line: string) => void
): Promise<{ code: number; fullOut: string }> {
  return new Promise((resolve) => {
    const child = spawn('/bin/bash', [scriptPath, ...args], {
      cwd,
      env: ENRICHED_ENV,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let fullOut = ''
    const handleChunk = (buf: Buffer): void => {
      const text = buf.toString('utf8')
      fullOut += text
      for (const raw of text.split(/\r?\n/)) {
        const cleaned = stripAnsi(raw)
        if (cleaned) {
          onLine(cleaned)
        }
      }
    }
    child.stdout.on('data', handleChunk)
    child.stderr.on('data', handleChunk)
    child.on('error', (err) => {
      onLine(`进程启动异常: ${err.message}`)
      resolve({ code: 1, fullOut })
    })
    child.on('close', (code) => {
      resolve({ code: code ?? 1, fullOut })
    })
  })
}

type GitHubReleaseRow = {
  tag_name?: string
  name?: string
  body?: string
  html_url?: string
  published_at?: string
  draft?: boolean
  prerelease?: boolean
}

export type UpstreamReleaseDiscovery = {
  repoRoot: string
  currentTag: string
  latestTag: string
  releasesBehind: number
  isMajorRelease: boolean
  releaseTitle: string
  releaseNotes: string
  releaseUrl: string
  publishedAt: string | null
}

async function exists(p: string): Promise<boolean> {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

export async function resolveModRepoRoot(): Promise<string> {
  const envRoot = process.env.ORCA_MOD_REPO_ROOT?.trim()
  if (envRoot && (await exists(join(envRoot, 'local-mod', 'sync-upstream.sh')))) {
    return envRoot
  }
  try {
    const raw = JSON.parse(await readFile(REPO_POINTER_FILE, 'utf8')) as { repoRoot?: string }
    if (raw.repoRoot && (await exists(join(raw.repoRoot, 'local-mod', 'sync-upstream.sh')))) {
      return raw.repoRoot
    }
  } catch {
    // fallback
  }
  return DEFAULT_MOD_REPO
}

export function parseSemVer(tag: string): [number, number, number] | null {
  const m = SEMVER_TAG_RE.exec(tag.trim())
  if (!m) {
    return null
  }
  return [Number.parseInt(m[1], 10), Number.parseInt(m[2], 10), Number.parseInt(m[3], 10)]
}

export function compareSemVer(a: string, b: string): number {
  const pa = parseSemVer(a)
  const pb = parseSemVer(b)
  if (!pa || !pb) {
    return a.localeCompare(b)
  }
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) {
      return pa[i] - pb[i]
    }
  }
  return 0
}

export async function readLocalSyncedTag(repoRoot: string): Promise<string> {
  try {
    const stateRaw = await readFile(join(repoRoot, 'local-mod', '.state', 'last-sync.env'), 'utf8')
    const match = /^LAST_SYNC_TAG="([^"]+)"/m.exec(stateRaw)
    if (match?.[1] && SEMVER_TAG_RE.test(match[1])) {
      return match[1]
    }
  } catch {
    // fallback to git tags
  }
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', repoRoot, 'tag', '--merged', 'HEAD', '--sort=-v:refname'],
      { env: ENRICHED_ENV, timeout: 4000 }
    )
    const found = stdout
      .split('\n')
      .map((l) => l.trim())
      .find((t) => SEMVER_TAG_RE.test(t))
    if (found) {
      return found
    }
  } catch {
    // ignore
  }
  return 'v1.4.304'
}

function summarizeReleaseBodies(releases: GitHubReleaseRow[]): string {
  const picked: string[] = []
  for (const rel of releases.slice(0, 3)) {
    const tag = rel.tag_name || ''
    const bodyLines = (rel.body || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => {
        if (!l || l.startsWith('**Full Changelog**')) {
          return false
        }
        return (
          l.startsWith('### ') || l.startsWith('## ') || l.startsWith('- ') || l.startsWith('* ')
        )
      })
      .map((l) => l.replace(/\s+by\s+@[a-zA-Z0-9_-]+\s+in\s+https?:\/\/\S+/g, '').trim())
      .slice(0, 5)

    if (bodyLines.length > 0) {
      picked.push(`【${tag}】\n${bodyLines.join('\n')}`)
    }
  }
  const merged = picked.join('\n\n').trim()
  if (!merged) {
    return '官方 GitHub 仓库已发布新版桌面端稳定构建，包含最新 Agent 编排与性能改进。'
  }
  return merged.length > 1100 ? `${merged.slice(0, 1100)}…` : merged
}

async function fallbackGitLsRemoteLatestTag(repoRoot: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', repoRoot, 'ls-remote', '--tags', '--refs', 'upstream', 'refs/tags/v[0-9]*'],
      { env: ENRICHED_ENV, timeout: 10000 }
    )
    const tags = stdout
      .split('\n')
      .map(
        (line) =>
          line
            .split(/\s+/)[1]
            ?.replace(/^refs\/tags\//, '')
            .trim() || ''
      )
      .filter((t) => SEMVER_TAG_RE.test(t))
      .sort(compareSemVer)
    return tags.at(-1) || null
  } catch {
    return null
  }
}

export async function discoverUpstreamReleases(): Promise<UpstreamReleaseDiscovery> {
  const repoRoot = await resolveModRepoRoot()
  const currentTag = await readLocalSyncedTag(repoRoot)

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const resp = await fetch(GITHUB_RELEASES_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'orca-bingbing-updater'
      },
      signal: controller.signal
    }).finally(() => clearTimeout(timer))

    if (!resp.ok) {
      throw new Error(`GitHub API HTTP ${resp.status}`)
    }
    const rows = (await resp.json()) as GitHubReleaseRow[]
    const stableDesktop = rows
      .filter((r) => !r.draft && !r.prerelease && r.tag_name && SEMVER_TAG_RE.test(r.tag_name))
      .sort((a, b) => compareSemVer(b.tag_name || '', a.tag_name || ''))

    const latest = stableDesktop[0]
    if (!latest?.tag_name) {
      throw new Error('未在 GitHub Releases 检索到稳定桌面版本号')
    }
    const newer = stableDesktop.filter((r) => compareSemVer(r.tag_name || '', currentTag) > 0)
    const totalChars = newer.reduce((acc, r) => acc + (r.body?.length || 0), 0)
    const curVer = parseSemVer(currentTag) ?? [1, 4, 0]
    const latVer = parseSemVer(latest.tag_name) ?? curVer
    const isMajorRelease =
      newer.length > 0 &&
      (latVer[0] > curVer[0] || latVer[1] > curVer[1] || newer.length >= 2 || totalChars >= 4500)

    return {
      repoRoot,
      currentTag,
      latestTag: latest.tag_name,
      releasesBehind: newer.length,
      isMajorRelease,
      releaseTitle: latest.name || latest.tag_name,
      releaseNotes: summarizeReleaseBodies(newer),
      releaseUrl:
        latest.html_url || `https://github.com/stablyai/orca/releases/tag/${latest.tag_name}`,
      publishedAt: latest.published_at || null
    }
  } catch {
    const fallbackTag = (await fallbackGitLsRemoteLatestTag(repoRoot)) || currentTag
    const behind = compareSemVer(fallbackTag, currentTag) > 0 ? 1 : 0
    return {
      repoRoot,
      currentTag,
      latestTag: fallbackTag,
      releasesBehind: behind,
      isMajorRelease: behind > 0,
      releaseTitle: fallbackTag,
      releaseNotes: '已通过 Git 远端标签检索到官方新版本（GitHub 详情可点击链接查看）。',
      releaseUrl: `https://github.com/stablyai/orca/releases/tag/${fallbackTag}`,
      publishedAt: null
    }
  }
}
