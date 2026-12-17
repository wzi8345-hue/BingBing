import { stat } from 'node:fs/promises'
import type {
  TeamHubDiffFileItem,
  TeamHubSyncVerificationResult,
  TeamHubWorkerDiffResult
} from '../../../shared/custom/team-hub/team-hub-types'
import { runGit } from './team-hub-branches-git'

const MAX_PATCH_CHARS = 60_000
const IGNORED_SOURCE_UNTRACKED = new Set(['.kiro/', '.kiro'])

function normalizeStatus(code: string): TeamHubDiffFileItem['status'] {
  const c = code.trim()
  if (c.startsWith('?')) {
    return '?'
  }
  if (c.includes('A')) {
    return 'A'
  }
  if (c.includes('D')) {
    return 'D'
  }
  if (c.includes('R')) {
    return 'R'
  }
  return 'M'
}

export function parseNumstatAndStatus(
  numstatOut: string,
  statusOut: string
): TeamHubDiffFileItem[] {
  const byPath = new Map<string, TeamHubDiffFileItem>()
  for (const raw of numstatOut.split(/\r?\n/)) {
    const line = raw.trimEnd()
    if (!line) {
      continue
    }
    const [addRaw = '0', delRaw = '0', ...rest] = line.split('\t')
    const filePath = rest.join('\t').trim()
    if (!filePath) {
      continue
    }
    byPath.set(filePath, {
      path: filePath,
      status: 'M',
      additions: Number.isFinite(Number(addRaw)) ? Number(addRaw) : 0,
      deletions: Number.isFinite(Number(delRaw)) ? Number(delRaw) : 0
    })
  }
  for (const raw of statusOut.split(/\r?\n/)) {
    if (raw.length < 4) {
      continue
    }
    const code = raw.slice(0, 2)
    const filePath = raw.slice(3).trim()
    if (!filePath) {
      continue
    }
    const existing = byPath.get(filePath)
    if (existing) {
      existing.status = normalizeStatus(code)
    } else {
      byPath.set(filePath, {
        path: filePath,
        status: normalizeStatus(code),
        additions: 0,
        deletions: 0
      })
    }
  }
  return [...byPath.values()].slice(0, 120)
}

export async function getWorktreeStructuredDiff(
  worktreePath: string,
  baseRef?: string
): Promise<TeamHubWorkerDiffResult> {
  const clean = worktreePath.trim()
  if (!clean) {
    return {
      ok: false,
      worktreePath: clean,
      branch: null,
      mode: 'empty',
      files: [],
      totalAdditions: 0,
      totalDeletions: 0,
      patch: '',
      truncated: false,
      error: '缺少有效的 worktree 目录路径'
    }
  }
  const st = await stat(clean).catch(() => null)
  if (!st?.isDirectory()) {
    return {
      ok: false,
      worktreePath: clean,
      branch: null,
      mode: 'empty',
      files: [],
      totalAdditions: 0,
      totalDeletions: 0,
      patch: '',
      truncated: false,
      error: '该 worktree 目录已移除或不存在'
    }
  }

  const [branchRes, statusRes, wtNumstat, wtPatch] = await Promise.all([
    runGit(clean, ['symbolic-ref', '--short', 'HEAD'], 3000),
    runGit(clean, ['status', '--porcelain'], 5000),
    runGit(clean, ['diff', 'HEAD', '--numstat'], 6000),
    runGit(clean, ['diff', 'HEAD', '--unified=3', '--no-color'], 8000)
  ])
  const branch = branchRes.ok ? branchRes.stdout.trim() || null : null
  const wtFiles = parseNumstatAndStatus(
    wtNumstat.ok ? wtNumstat.stdout : '',
    statusRes.ok ? statusRes.stdout : ''
  )
  if (wtFiles.length > 0) {
    const rawPatch = wtPatch.ok ? wtPatch.stdout : ''
    return {
      ok: true,
      worktreePath: clean,
      branch,
      mode: 'working-tree',
      files: wtFiles,
      totalAdditions: wtFiles.reduce((s, f) => s + f.additions, 0),
      totalDeletions: wtFiles.reduce((s, f) => s + f.deletions, 0),
      patch: rawPatch.slice(0, MAX_PATCH_CHARS),
      truncated: rawPatch.length > MAX_PATCH_CHARS
    }
  }

  const targetBase = (baseRef || 'main').trim()
  const mbRes = await runGit(clean, ['merge-base', targetBase, 'HEAD'], 4000)
  const rangeBase = mbRes.ok && mbRes.stdout.trim() ? mbRes.stdout.trim() : ''
  if (rangeBase) {
    const range = `${rangeBase}..HEAD`
    const [rNum, rName, rPatch] = await Promise.all([
      runGit(clean, ['diff', '--numstat', range], 6000),
      runGit(clean, ['diff', '--name-status', range], 5000),
      runGit(clean, ['diff', '--unified=3', '--no-color', range], 8000)
    ])
    const statusMap = new Map<string, string>()
    if (rName.ok) {
      for (const line of rName.stdout.split(/\r?\n/)) {
        const [code, ...rest] = line.split('\t')
        const p = rest.at(-1)?.trim()
        if (code && p) {
          statusMap.set(p, code)
        }
      }
    }
    const rFiles = parseNumstatAndStatus(rNum.ok ? rNum.stdout : '', '').map((f) => ({
      ...f,
      status: normalizeStatus(statusMap.get(f.path) || f.status)
    }))
    if (rFiles.length > 0) {
      const rawPatch = rPatch.ok ? rPatch.stdout : ''
      return {
        ok: true,
        worktreePath: clean,
        branch,
        mode: 'branch-range',
        files: rFiles,
        totalAdditions: rFiles.reduce((s, f) => s + f.additions, 0),
        totalDeletions: rFiles.reduce((s, f) => s + f.deletions, 0),
        patch: rawPatch.slice(0, MAX_PATCH_CHARS),
        truncated: rawPatch.length > MAX_PATCH_CHARS
      }
    }
  }

  return {
    ok: true,
    worktreePath: clean,
    branch,
    mode: 'empty',
    files: [],
    totalAdditions: 0,
    totalDeletions: 0,
    patch: '',
    truncated: false
  }
}

export async function verifyFrameworkSyncResult(
  presetId: string,
  sourceRepoPath: string,
  targetRepoPath: string
): Promise<TeamHubSyncVerificationResult> {
  const checkedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  const [srcStatus, tgtStatus, tgtHead] = await Promise.all([
    runGit(sourceRepoPath, ['status', '--porcelain'], 5000),
    runGit(targetRepoPath, ['status', '--porcelain'], 5000),
    runGit(targetRepoPath, ['log', '-n', '1', '--format=%h%x09%s'], 4000)
  ])

  const srcDirtyLines = (srcStatus.ok ? srcStatus.stdout : '').split(/\r?\n/).filter((line) => {
    if (line.length < 4) {
      return false
    }
    const code = line.slice(0, 2)
    const rel = line.slice(3).trim()
    if (code === '??' && IGNORED_SOURCE_UNTRACKED.has(rel)) {
      return false
    }
    return true
  })

  const tgtDirtyLines = (tgtStatus.ok ? tgtStatus.stdout : '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0 && line.slice(3).trim() !== '.pnpm-store/')

  const [headSha = '', ...subjParts] = (tgtHead.ok ? tgtHead.stdout.trim() : '').split('\t')
  const sourceClean = srcDirtyLines.length === 0
  const targetHasChanges = tgtDirtyLines.length > 0 || Boolean(headSha)

  let verdict: 'pass' | 'warn' | 'fail' = 'pass'
  let summary = ''
  if (!sourceClean) {
    verdict = 'fail'
    summary = `源基准仓检测到 ${srcDirtyLines.length} 处未预期改动，请立即检查是否误改了源仓！`
  } else if (tgtDirtyLines.length > 0) {
    verdict = 'warn'
    summary = `源仓严格干净；目标仓当前有 ${tgtDirtyLines.length} 处未提交改动（待确认后提交或标记已对齐）。`
  } else {
    verdict = 'pass'
    summary = `源仓严格干净；目标仓工作区干净（HEAD @ ${headSha || '未知'}），可确认基线是否已对齐。`
  }

  return {
    presetId,
    checkedAt,
    sourceClean,
    sourceDirtyCount: srcDirtyLines.length,
    sourceDirtySample: srcDirtyLines.slice(0, 10),
    targetHasChanges,
    targetDirtyCount: tgtDirtyLines.length,
    targetHeadSha: headSha || null,
    targetHeadSubject: subjParts.join('\t').trim() || null,
    verdict,
    summary
  }
}
