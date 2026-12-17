import { stat } from 'node:fs/promises'
import type {
  TeamHubFrameworkSyncCommit,
  TeamHubFrameworkSyncLiveState,
  TeamHubFrameworkSyncPreset,
  TeamHubTaskCard
} from '../../../shared/custom/team-hub/team-hub-types'
import { runGit } from './team-hub-branches-git'
import { extractSyncedMainShaFromSubjects } from './team-hub-sync-defaults'
import { classifyTaskRunState } from './team-hub-sync-queue'

async function isDirectory(targetPath: string): Promise<boolean> {
  if (!targetPath) {
    return false
  }
  const st = await stat(targetPath).catch(() => null)
  return Boolean(st?.isDirectory())
}

async function resolveValidCommit(repoPath: string, ref: string): Promise<string | null> {
  const clean = ref.trim()
  if (!clean) {
    return null
  }
  const res = await runGit(repoPath, ['rev-parse', '--short', `${clean}^{commit}`], 4000)
  return res.ok ? res.stdout.trim() || null : null
}

async function pickNewerBaseline(
  sourceRepoPath: string,
  first: string | null,
  second: string | null
): Promise<string | null> {
  const validA = first ? await resolveValidCommit(sourceRepoPath, first) : null
  const validB = second ? await resolveValidCommit(sourceRepoPath, second) : null
  if (!validA) {
    return validB
  }
  if (!validB || validA === validB) {
    return validA
  }
  const aBeforeB = await runGit(
    sourceRepoPath,
    ['merge-base', '--is-ancestor', validA, validB],
    4000
  )
  return aBeforeB.ok ? validB : validA
}

async function inspectRepoQuick(
  repoPath: string,
  preferredBranch: string
): Promise<{
  exists: boolean
  isGit: boolean
  branchActual: string | null
  headSha: string | null
  headSubject: string | null
  dirtyCount: number
  recentSubjects: string[]
}> {
  const exists = await isDirectory(repoPath)
  if (!exists) {
    return {
      exists: false,
      isGit: false,
      branchActual: null,
      headSha: null,
      headSubject: null,
      dirtyCount: 0,
      recentSubjects: []
    }
  }
  const inside = await runGit(repoPath, ['rev-parse', '--is-inside-work-tree'], 4000)
  if (!inside.ok || inside.stdout.trim() !== 'true') {
    return {
      exists: true,
      isGit: false,
      branchActual: null,
      headSha: null,
      headSubject: null,
      dirtyCount: 0,
      recentSubjects: []
    }
  }
  const [branchRes, statusRes, logRes] = await Promise.all([
    runGit(repoPath, ['symbolic-ref', '--short', 'HEAD'], 4000),
    runGit(repoPath, ['status', '--porcelain'], 5000),
    runGit(repoPath, ['log', '-n', '15', '--format=%h%x09%s'], 5000)
  ])
  const branchActual = branchRes.ok ? branchRes.stdout.trim() || null : null
  const dirtyCount = statusRes.ok
    ? statusRes.stdout.split(/\r?\n/).filter((line) => line.trim().length > 0).length
    : 0
  const logLines = logRes.ok
    ? logRes.stdout.split(/\r?\n/).filter((line) => line.trim().length > 0)
    : []
  const recentSubjects = logLines.map((line) => line.split('\t').slice(1).join('\t').trim())
  const preferredHead = preferredBranch
    ? await runGit(repoPath, ['log', '-n', '1', '--format=%h%x09%s', preferredBranch], 4000)
    : { ok: false, stdout: '' }
  const topLine =
    preferredHead.ok && preferredHead.stdout.trim()
      ? preferredHead.stdout.trim()
      : logLines[0] || ''
  const [headShaRaw, ...subjectParts] = topLine.split('\t')
  return {
    exists: true,
    isGit: true,
    branchActual,
    headSha: headShaRaw?.trim() || null,
    headSubject: subjectParts.join('\t').trim() || null,
    dirtyCount,
    recentSubjects
  }
}

export async function inspectFrameworkSyncPreset(
  preset: TeamHubFrameworkSyncPreset,
  boardTasks: TeamHubTaskCard[] = []
): Promise<TeamHubFrameworkSyncLiveState> {
  const matchedTask = preset.lastTaskId
    ? boardTasks.find((t) => t.id === preset.lastTaskId)
    : undefined
  const runState = classifyTaskRunState(matchedTask)

  if (preset.kind === 'custom-sop') {
    const projPath = preset.projectPath || preset.sourceRepoPath
    const projExists = await isDirectory(projPath)
    return {
      sourceExists: projExists,
      sourceIsGit: projExists,
      sourceBranchActual: null,
      sourceHeadSha: null,
      sourceHeadSubject: null,
      sourceDirtyCount: 0,
      targetExists: projExists,
      targetIsGit: projExists,
      targetBranchActual: null,
      targetHeadSha: null,
      targetHeadSubject: null,
      targetDirtyCount: 0,
      detectedBaselineSha: null,
      pendingSourceCount: null,
      pendingSourceCommits: [],
      readyToRun: projExists,
      lastTaskStatus: runState.status,
      lastTaskStage: runState.stage,
      warnings: projExists ? [] : [`项目目录不存在：${projPath}`]
    }
  }

  const [source, target] = await Promise.all([
    inspectRepoQuick(preset.sourceRepoPath, preset.sourceBranch),
    inspectRepoQuick(preset.targetRepoPath, preset.targetBranch)
  ])

  const warnings: string[] = []
  if (!source.exists) {
    warnings.push(`源仓库路径不存在：${preset.sourceRepoPath}`)
  } else if (!source.isGit) {
    warnings.push('源目录不是有效的 Git 仓库')
  }
  if (!target.exists) {
    warnings.push(`目标仓库路径不存在：${preset.targetRepoPath}`)
  } else if (!target.isGit) {
    warnings.push('目标目录不是有效的 Git 仓库')
  }
  if (source.branchActual && source.branchActual !== preset.sourceBranch) {
    warnings.push(`源仓当前检出 ${source.branchActual}（将按 ${preset.sourceBranch} 分支对比）`)
  }
  if (target.branchActual && target.branchActual !== preset.targetBranch) {
    warnings.push(`目标仓当前分支为 ${target.branchActual}（期望 ${preset.targetBranch}）`)
  }
  if (target.dirtyCount > 0) {
    warnings.push(`目标工作区含 ${target.dirtyCount} 处未提交改动（增量同步前请注意核对）`)
  }

  let detectedBaselineSha: string | null = null
  let pendingSourceCount: number | null = null
  let pendingSourceCommits: TeamHubFrameworkSyncCommit[] = []

  if (source.isGit) {
    const parsedFromTarget = target.isGit
      ? extractSyncedMainShaFromSubjects(target.recentSubjects)
      : null
    detectedBaselineSha = await pickNewerBaseline(
      preset.sourceRepoPath,
      preset.lastSyncedSourceSha,
      parsedFromTarget
    )
    const sourceTargetRef = (await resolveValidCommit(preset.sourceRepoPath, preset.sourceBranch))
      ? preset.sourceBranch
      : 'HEAD'
    if (detectedBaselineSha) {
      const range = `${detectedBaselineSha}..${sourceTargetRef}`
      const [countRes, commitsRes] = await Promise.all([
        runGit(preset.sourceRepoPath, ['rev-list', '--count', range], 4000),
        runGit(preset.sourceRepoPath, ['log', '-n', '15', '--format=%h%x09%cs%x09%s', range], 5000)
      ])
      if (countRes.ok) {
        const parsedCount = Number.parseInt(countRes.stdout.trim(), 10)
        pendingSourceCount = Number.isFinite(parsedCount) ? parsedCount : null
      }
      if (commitsRes.ok) {
        pendingSourceCommits = commitsRes.stdout
          .split(/\r?\n/)
          .filter((line) => line.trim().length > 0)
          .map((line) => {
            const [sha = '', date = '', ...rest] = line.split('\t')
            return { sha: sha.trim(), date: date.trim(), subject: rest.join('\t').trim() }
          })
      }
    }
  }

  return {
    sourceExists: source.exists,
    sourceIsGit: source.isGit,
    sourceBranchActual: source.branchActual,
    sourceHeadSha: source.headSha,
    sourceHeadSubject: source.headSubject,
    sourceDirtyCount: source.dirtyCount,
    targetExists: target.exists,
    targetIsGit: target.isGit,
    targetBranchActual: target.branchActual,
    targetHeadSha: target.headSha,
    targetHeadSubject: target.headSubject,
    targetDirtyCount: target.dirtyCount,
    detectedBaselineSha,
    pendingSourceCount,
    pendingSourceCommits,
    readyToRun: source.exists && target.exists,
    lastTaskStatus: runState.status,
    lastTaskStage: runState.stage,
    warnings
  }
}
