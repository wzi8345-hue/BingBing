import { execFile } from 'node:child_process'
import { readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type {
  TeamHubAppInstallParity,
  TeamHubPruneStagesResult
} from '../../../shared/custom/team-hub/team-hub-types'
import { runGit } from './team-hub-branches-git'
import { resolveModRepoRoot } from './team-hub-release-query'

const execFileAsync = promisify(execFile)
const INSTALLED_APP_PATH = '/Applications/饼饼.app'

async function readPlistVersion(appPath: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      '/usr/bin/defaults',
      ['read', join(appPath, 'Contents', 'Info'), 'CFBundleShortVersionString'],
      { timeout: 2500 }
    )
    return stdout.trim() || null
  } catch {
    return null
  }
}

async function readMtimeIso(
  targetPath: string
): Promise<{ exists: boolean; mtime: string | null }> {
  const st = await stat(targetPath).catch(() => null)
  if (!st) {
    return { exists: false, mtime: null }
  }
  return {
    exists: true,
    mtime: st.mtime.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  }
}

async function measureDirMb(dirPath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync('du', ['-sm', dirPath], { timeout: 6000 })
    const num = Number.parseInt(stdout.trim().split(/\s+/)[0] || '0', 10)
    return Number.isFinite(num) ? num : 0
  } catch {
    return 0
  }
}

function detectRunningAppBundlePath(): string | null {
  const exe = process.execPath || ''
  const idx = exe.indexOf('.app/Contents/')
  if (idx === -1) {
    return null
  }
  return exe.slice(0, idx + 4)
}

async function listStageDirs(distDir: string): Promise<{ name: string; fullPath: string }[]> {
  const entries = await readdir(distDir, { withFileTypes: true }).catch(() => [])
  return entries
    .filter((e) => e.isDirectory() && e.name.startsWith('stage-'))
    .map((e) => ({ name: e.name, fullPath: join(distDir, e.name) }))
    .sort((a, b) => b.name.localeCompare(a.name))
}

async function resolveAlignedUpstreamTag(repoRoot: string): Promise<string | null> {
  if (!repoRoot) {
    return null
  }
  const logRes = await runGit(repoRoot, ['log', '-n', '40', '--format=%s'], 3000)
  if (logRes.ok) {
    for (const line of logRes.stdout.split(/\r?\n/)) {
      const m = /upstream (v\d+\.\d+\.\d+)/.exec(line)
      if (m?.[1]) {
        return m[1]
      }
    }
  }
  const tagRes = await runGit(
    repoRoot,
    ['tag', '--merged', 'HEAD', 'v*', '--sort=-version:refname'],
    3000
  )
  return tagRes.ok ? tagRes.stdout.split(/\r?\n/)[0]?.trim() || null : null
}

export async function getAppInstallParity(): Promise<TeamHubAppInstallParity> {
  const repoRoot = await resolveModRepoRoot().catch(() => '')
  const runningAppPath = detectRunningAppBundlePath()
  const distDir = repoRoot ? join(repoRoot, 'dist') : ''
  const [installedInfo, installedVersion, runningInfo, runningVersionRaw, upstreamTag, stages] =
    await Promise.all([
      readMtimeIso(INSTALLED_APP_PATH),
      readPlistVersion(INSTALLED_APP_PATH),
      runningAppPath
        ? readMtimeIso(runningAppPath)
        : Promise.resolve({ exists: false, mtime: null }),
      runningAppPath ? readPlistVersion(runningAppPath) : Promise.resolve(null),
      resolveAlignedUpstreamTag(repoRoot),
      distDir ? listStageDirs(distDir) : Promise.resolve([])
    ])

  const sizes = await Promise.all(stages.map((s) => measureDirMb(s.fullPath)))
  const stageTotalMb = sizes.reduce((sum, n) => sum + n, 0)
  const latestStage = stages[0] ?? null
  const latestStagedPath = latestStage ? join(latestStage.fullPath, '饼饼.app') : null
  const latestStagedExists = latestStagedPath
    ? (await stat(latestStagedPath).catch(() => null))?.isDirectory()
    : false

  const runningVersion = runningVersionRaw || upstreamTag?.replace(/^v/, '') || '1.4.309'
  const runningFromInstalled = runningAppPath === INSTALLED_APP_PATH
  const latestStageNewer = Boolean(
    latestStagedExists &&
    latestStagedPath &&
    (!installedInfo.exists ||
      ((await stat(latestStagedPath).catch(() => null))?.mtimeMs ?? 0) >
        ((await stat(INSTALLED_APP_PATH).catch(() => null))?.mtimeMs ?? 0) + 5000)
  )
  const needsInstall = !installedInfo.exists || !runningFromInstalled || latestStageNewer
  const sourceForSync = latestStagedExists && latestStagedPath ? latestStagedPath : runningAppPath
  const syncCommand = sourceForSync
    ? `rm -rf "${INSTALLED_APP_PATH}" && ditto "${sourceForSync}" "${INSTALLED_APP_PATH}" && ln -sf "${INSTALLED_APP_PATH}/Contents/Resources/bin/orca" /opt/homebrew/bin/orca && open "${INSTALLED_APP_PATH}"`
    : null

  return {
    runningAppPath,
    runningVersion,
    runningMtime: runningInfo.mtime,
    installedAppPath: INSTALLED_APP_PATH,
    installedExists: installedInfo.exists,
    installedVersion,
    installedMtime: installedInfo.mtime,
    upstreamTag,
    latestStagedPath: latestStagedExists ? latestStagedPath : null,
    latestStagedName: latestStagedExists && latestStage ? latestStage.name : null,
    stageCount: stages.length,
    stageTotalMb,
    isSynced: !needsInstall,
    needsInstall,
    syncCommand
  }
}

export async function pruneOldStageBundles(keepCount = 2): Promise<TeamHubPruneStagesResult> {
  const repoRoot = await resolveModRepoRoot().catch(() => '')
  if (!repoRoot) {
    return {
      ok: false,
      removedNames: [],
      keptNames: [],
      freedMb: 0,
      error: '未定位到本地 orca 仓库'
    }
  }
  const runningAppPath = detectRunningAppBundlePath() || ''
  const stages = await listStageDirs(join(repoRoot, 'dist'))
  const keep = Math.max(1, keepCount)
  const removedNames: string[] = []
  const keptNames: string[] = []
  let freedMb = 0

  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i]
    const isRunningStage = Boolean(
      runningAppPath && runningAppPath.startsWith(`${stage.fullPath}/`)
    )
    if (i < keep || isRunningStage) {
      keptNames.push(stage.name)
      continue
    }
    const mb = await measureDirMb(stage.fullPath)
    await rm(stage.fullPath, { recursive: true, force: true }).catch(() => undefined)
    removedNames.push(stage.name)
    freedMb += mb
  }

  return { ok: true, removedNames, keptNames, freedMb }
}
