import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import type {
  TeamHubUpstreamUpdatePhase,
  TeamHubUpstreamUpdateStatus
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  ENRICHED_ENV,
  discoverUpstreamReleases,
  extractFailureReason,
  readLocalSyncedTag,
  resolveModRepoRoot,
  runStreamingScript
} from './team-hub-release-query'
import { buildSelfUpdateHandoffScript, describePreflightFailure } from './team-hub-updater-helpers'

const AUTO_CHECK_INITIAL_DELAY_MS = 10_000
const AUTO_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000

let statusState: TeamHubUpstreamUpdateStatus = {
  phase: 'idle',
  repoRoot: '',
  currentTag: 'v1.4.304',
  latestTag: null,
  releasesBehind: 0,
  isMajorRelease: false,
  releaseTitle: null,
  releaseNotes: null,
  releaseUrl: null,
  publishedAt: null,
  checkedAt: null,
  progressPercent: 0,
  stepLabel: null,
  logLines: [],
  errorMessage: null,
  canRollback: false,
  userInitiated: false
}

let publisher: ((status: TeamHubUpstreamUpdateStatus) => void) | null = null
let autoCheckTimer: ReturnType<typeof setInterval> | null = null

function publish(patch: Partial<TeamHubUpstreamUpdateStatus>): TeamHubUpstreamUpdateStatus {
  statusState = { ...statusState, ...patch }
  publisher?.(statusState)
  return statusState
}

function isBusy(phase: TeamHubUpstreamUpdatePhase): boolean {
  return (
    phase === 'checking' ||
    phase === 'preflight' ||
    phase === 'syncing' ||
    phase === 'building' ||
    phase === 'installing'
  )
}

export function getUpstreamUpdateStatus(): TeamHubUpstreamUpdateStatus {
  return statusState
}

export async function checkUpstreamUpdate(
  userInitiated = false
): Promise<TeamHubUpstreamUpdateStatus> {
  if (isBusy(statusState.phase)) {
    return statusState
  }
  const repoRoot = await resolveModRepoRoot()
  const currentTag = await readLocalSyncedTag(repoRoot)
  publish({
    phase: 'checking',
    repoRoot,
    currentTag,
    errorMessage: null,
    stepLabel: '正在检索 GitHub 官方 stablyai/orca 最新正式发版...',
    userInitiated
  })

  try {
    const found = await discoverUpstreamReleases()
    const hasUpdate = found.releasesBehind > 0
    return publish({
      phase: hasUpdate ? 'available' : 'up-to-date',
      repoRoot: found.repoRoot,
      currentTag: found.currentTag,
      latestTag: found.latestTag,
      releasesBehind: found.releasesBehind,
      isMajorRelease: found.isMajorRelease,
      releaseTitle: found.releaseTitle,
      releaseNotes: found.releaseNotes,
      releaseUrl: found.releaseUrl,
      publishedAt: found.publishedAt,
      checkedAt: new Date().toLocaleTimeString(),
      progressPercent: 0,
      stepLabel: hasUpdate
        ? `检测到官方新发版 ${found.latestTag}（领先当前基线 ${found.releasesBehind} 个版本）`
        : `当前基线 ${found.currentTag} 已对齐官方最新稳定发版`,
      errorMessage: null,
      userInitiated
    })
  } catch (error) {
    return publish({
      phase: 'error',
      checkedAt: new Date().toLocaleTimeString(),
      errorMessage: error instanceof Error ? error.message : String(error),
      stepLabel: '检查官方 GitHub 发版失败',
      userInitiated
    })
  }
}

export async function startUpstreamUpdate(
  targetTag?: string
): Promise<TeamHubUpstreamUpdateStatus> {
  if (isBusy(statusState.phase)) {
    return statusState
  }
  const repoRoot = statusState.repoRoot || (await resolveModRepoRoot())
  const tag = (targetTag || statusState.latestTag || '').trim()
  const syncScript = join(repoRoot, 'local-mod', 'sync-upstream.sh')
  const buildScript = join(repoRoot, 'local-mod', 'build-and-install-app.sh')
  const tagArgs = tag ? ['--tag', tag] : ['--release']

  const appendLog = (line: string, pct?: number): void => {
    const nextLogs = [...statusState.logLines.slice(-79), line]
    publish({
      logLines: nextLogs,
      ...(typeof pct === 'number' ? { progressPercent: pct } : {})
    })
  }

  // Phase 1: In-memory conflict preflight
  publish({
    phase: 'preflight',
    repoRoot,
    progressPercent: 12,
    stepLabel: `[1/4] 正在内存预检官方 ${tag || '最新发版'} 与「饼饼」魔改代码是否冲突...`,
    logLines: [],
    errorMessage: null,
    canRollback: false,
    userInitiated: true
  })

  const preflight = await runStreamingScript(
    syncScript,
    ['--dry-run', '--strict-clean', ...tagArgs],
    repoRoot,
    (l) => appendLog(l)
  )
  if (preflight.code !== 0) {
    return publish({
      phase: 'error',
      errorMessage: describePreflightFailure(preflight.fullOut),
      stepLabel: '预检已安全拦截',
      canRollback: false
    })
  }

  // Phase 2: Merge official release anchor onto custom/main (auto-creates backup/pre-sync-* tag)
  publish({
    phase: 'syncing',
    progressPercent: 32,
    stepLabel: `[2/4] 预检无冲突！正在自动备份并合入官方 ${tag || '最新发版'} 代码...`
  })

  const syncRes = await runStreamingScript(
    syncScript,
    ['--install', '--abort-on-conflict', ...tagArgs],
    repoRoot,
    (l) => appendLog(l, l.includes('pnpm install') ? 42 : undefined)
  )
  if (syncRes.code !== 0) {
    return publish({
      phase: 'error',
      errorMessage: extractFailureReason(
        syncRes.fullOut,
        '拉齐官方代码或安装依赖失败，可点击下方按钮一键回滚至同步前备份点'
      ),
      stepLabel: '代码同步阶段中断',
      canRollback: true
    })
  }

  // Phase 3: Build & stage signed 饼饼.app in background while current window stays open!
  publish({
    phase: 'building',
    progressPercent: 50,
    stepLabel: '[3/4] 官方代码已拉齐，正在后台编译并签名新版「饼饼」（当前终端会话不断连）...'
  })

  const buildRes = await runStreamingScript(
    buildScript,
    ['a', '--stage-only'],
    repoRoot,
    (l) => {
      const pct = l.includes('BINGBING_STAGED_APP=')
        ? 95
        : l.includes('[4/5]')
          ? 88
          : l.includes('building ssr environment')
            ? 72
            : l.includes('No type errors')
              ? 62
              : undefined
      appendLog(l, pct)
    }
  )

  const stagedMatch = /BINGBING_STAGED_APP=(.+)/.exec(buildRes.fullOut)
  const stagedApp = stagedMatch?.[1]?.trim() || ''
  if (buildRes.code !== 0 || !stagedApp) {
    return publish({
      phase: 'error',
      errorMessage: extractFailureReason(
        buildRes.fullOut,
        '新版编译打包未通过，可一键无损回滚到更新前备份标签'
      ),
      stepLabel: '编译打包失败',
      canRollback: true
    })
  }

  // Phase 4: Spawn detached macOS self-replace & relaunch script
  publish({
    phase: 'installing',
    progressPercent: 100,
    stepLabel: '[4/4] 编译签名完成！正在热替换应用并自动重启「饼饼」...'
  })

  const handoffScript = '/tmp/orca-bingbing-self-update.sh'
  await writeFile(handoffScript, buildSelfUpdateHandoffScript(), { mode: 0o755 })
  const updaterChild = spawn('/bin/bash', [handoffScript, String(process.pid), stagedApp], {
    detached: true,
    stdio: 'ignore',
    env: ENRICHED_ENV
  })
  updaterChild.unref()

  setTimeout(() => {
    app.quit()
  }, 900)

  return statusState
}

export async function rollbackUpstreamUpdate(): Promise<TeamHubUpstreamUpdateStatus> {
  if (isBusy(statusState.phase)) {
    return statusState
  }
  const repoRoot = statusState.repoRoot || (await resolveModRepoRoot())
  const syncScript = join(repoRoot, 'local-mod', 'sync-upstream.sh')
  publish({
    phase: 'syncing',
    stepLabel: '正在回滚至同步前安全备份标签 (backup/pre-sync-*)...',
    errorMessage: null
  })
  const res = await runStreamingScript(syncScript, ['--rollback'], repoRoot, (l) => {
    publish({ logLines: [...statusState.logLines.slice(-34), l] })
  })
  const currentTag = await readLocalSyncedTag(repoRoot)
  return publish({
    phase: res.code === 0 ? 'available' : 'error',
    currentTag,
    canRollback: false,
    stepLabel: res.code === 0 ? `已无损回滚至 ${currentTag}` : '回滚失败，请检查日志',
    errorMessage: res.code === 0 ? null : '自动回滚未成功，请检查工作区是否有未提交文件'
  })
}

export function startUpstreamUpdateAutoMonitor(
  onStatus: (status: TeamHubUpstreamUpdateStatus) => void
): void {
  publisher = onStatus
  if (autoCheckTimer) {
    clearInterval(autoCheckTimer)
  }
  setTimeout(() => {
    void checkUpstreamUpdate(false)
  }, AUTO_CHECK_INITIAL_DELAY_MS)
  autoCheckTimer = setInterval(() => {
    void checkUpstreamUpdate(false)
  }, AUTO_CHECK_INTERVAL_MS)
}
