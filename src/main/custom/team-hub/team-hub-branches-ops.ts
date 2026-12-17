import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type {
  TeamHubBatchRemoveWorktreesInput,
  TeamHubBranchActionResult,
  TeamHubRemoveWorktreeInput
} from '../../../shared/custom/team-hub/team-hub-types'
import { resolvePrimaryBranch, runGit } from './team-hub-branches-git'
import { MODEL_CMD_ENV } from './team-hub-models-discovery'

const execFileAsync = promisify(execFile)
const ORCA_BIN = process.env.ORCA?.trim() || '/opt/homebrew/bin/orca'

async function branchExists(repoPath: string, branch: string): Promise<boolean> {
  const res = await runGit(repoPath, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
  return res.ok
}

export async function mergeTeamHubWorktreeBranch(
  repoPath: string,
  branch: string
): Promise<TeamHubBranchActionResult> {
  const cleanRepo = repoPath.trim()
  const cleanBranch = branch.trim()
  if (!cleanRepo || !cleanBranch) {
    return { ok: false, message: '缺少仓库路径或分支名' }
  }

  const baseBranch = await resolvePrimaryBranch(cleanRepo)
  if (cleanBranch === baseBranch) {
    return { ok: false, message: `分支 ${cleanBranch} 本身就是当前主分支` }
  }

  const baseStatus = await runGit(cleanRepo, ['status', '--porcelain'])
  if (!baseStatus.ok) {
    return { ok: false, message: '无法检查本地主分支状态', detail: baseStatus.stderr.trim() }
  }
  const dirtyLines = baseStatus.stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (dirtyLines.length > 0) {
    return {
      ok: false,
      message: `本地主分支 ${baseBranch} 存在 ${dirtyLines.length} 处未提交改动，为保护你的代码已拦截自动合入。请先提交或暂存主目录改动后重试。`,
      detail: dirtyLines.slice(0, 12).join('\n')
    }
  }

  const preflight = await runGit(
    cleanRepo,
    ['merge-tree', '--write-tree', '--name-only', baseBranch, cleanBranch],
    15_000
  )
  if (!preflight.ok) {
    const conflictFiles = preflight.stdout
      .split('\n')
      .slice(1)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('CONFLICT '))
      .slice(0, 20)
    return {
      ok: false,
      message: `预检发现与本地 ${baseBranch} 存在代码冲突，已安全拦截（未修改主分支任何文件）。`,
      conflictFiles,
      detail: (preflight.stdout || preflight.stderr).trim().slice(0, 600)
    }
  }

  const mergeRes = await runGit(
    cleanRepo,
    ['merge', '--no-ff', '-m', `merge: integrate ${cleanBranch} into ${baseBranch}`, cleanBranch],
    20_000
  )
  if (!mergeRes.ok) {
    await runGit(cleanRepo, ['merge', '--abort'])
    return {
      ok: false,
      message: `合入 ${cleanBranch} 到 ${baseBranch} 失败，已自动执行 git merge --abort 还原干净状态。`,
      detail: (mergeRes.stderr || mergeRes.stdout).trim().slice(0, 600)
    }
  }

  return {
    ok: true,
    message: `已成功将 ${cleanBranch} 安全合入本地 ${baseBranch}！现在可以放心下掉该 worktree。`,
    detail: mergeRes.stdout.trim().slice(0, 400)
  }
}

export async function removeTeamHubWorktreeBranch(
  input: TeamHubRemoveWorktreeInput
): Promise<TeamHubBranchActionResult> {
  const cleanRepo = input.repoPath.trim().replace(/\/+$/, '')
  const cleanWt = input.worktreePath.trim().replace(/\/+$/, '')
  if (!cleanRepo || !cleanWt || cleanRepo === cleanWt) {
    return { ok: false, message: '禁止移除主仓库目录本身' }
  }

  let removedViaOrca = false
  let orcaErr = ''
  if (input.orcaManaged) {
    const args = ['worktree', 'rm', '--worktree', `path:${cleanWt}`, '--json']
    if (input.deleteBranch) {
      args.push('--delete-branch')
    }
    if (input.force) {
      args.push('--force')
    }
    try {
      const { stdout } = await execFileAsync(ORCA_BIN, args, {
        env: MODEL_CMD_ENV,
        timeout: 20_000,
        maxBuffer: 2 * 1024 * 1024
      })
      const idx = stdout.indexOf('{')
      const parsed = idx === -1 ? null : (JSON.parse(stdout.slice(idx)) as { ok?: boolean })
      if (parsed?.ok) {
        removedViaOrca = true
      } else {
        orcaErr = stdout.trim().slice(0, 240)
      }
    } catch (err) {
      orcaErr = err instanceof Error ? err.message : String(err)
    }
  }

  if (!removedViaOrca) {
    const rmArgs = ['worktree', 'remove']
    if (input.force) {
      rmArgs.push('--force')
    }
    rmArgs.push(cleanWt)
    const gitRm = await runGit(cleanRepo, rmArgs, 15_000)
    if (!gitRm.ok) {
      await runGit(cleanRepo, ['worktree', 'prune'])
      const stillListed = await runGit(cleanRepo, ['worktree', 'list', '--porcelain'])
      if (stillListed.stdout.includes(`worktree ${cleanWt}`)) {
        return {
          ok: false,
          message: `下掉 worktree 失败：${(gitRm.stderr || orcaErr).trim().slice(0, 180)}`,
          detail: gitRm.stderr || orcaErr
        }
      }
    }
  }

  let branchNote = ''
  if (input.deleteBranch && input.branch) {
    const stillHasBranch = await branchExists(cleanRepo, input.branch)
    if (stillHasBranch) {
      const flag = input.force || input.squashMerged ? '-D' : '-d'
      const del = await runGit(cleanRepo, ['branch', flag, input.branch])
      branchNote = del.ok
        ? `并已删除本地分支 ${input.branch}`
        : `（worktree 已移除，但分支 ${input.branch} 保留：${del.stderr.trim().slice(0, 80)}）`
    } else {
      branchNote = `并已清理分支 ${input.branch}`
    }
  }

  return {
    ok: true,
    message: `已下掉 worktree${branchNote ? `，${branchNote}` : ''}`
  }
}

export async function batchRemoveTeamHubWorktrees(
  input: TeamHubBatchRemoveWorktreesInput
): Promise<TeamHubBranchActionResult> {
  let removedCount = 0
  const failedItems: { path: string; error: string }[] = []

  // Run sequentially to avoid .git/index.lock contention when removing multiple worktrees & branches
  for (const item of input.items) {
    const res = await removeTeamHubWorktreeBranch({
      ...item,
      repoPath: input.repoPath
    })
    if (res.ok) {
      removedCount += 1
    } else {
      failedItems.push({ path: item.worktreePath, error: res.message })
    }
  }

  return {
    ok: failedItems.length === 0,
    removedCount,
    failedItems,
    message:
      failedItems.length === 0
        ? `批量清理完成：已下掉 ${removedCount} 个 worktree 及其分支`
        : `已下掉 ${removedCount} 个，另有 ${failedItems.length} 个未能移除`
  }
}

export async function pruneTeamHubStaleWorktrees(
  repoPath: string
): Promise<TeamHubBranchActionResult> {
  const cleanRepo = repoPath.trim()
  if (!cleanRepo) {
    return { ok: false, message: '缺少仓库路径' }
  }
  const res = await runGit(cleanRepo, ['worktree', 'prune', '--verbose'], 15_000)
  if (!res.ok) {
    return { ok: false, message: `清理失效记录失败：${res.stderr.trim()}` }
  }
  const removedCount = (res.stdout + res.stderr)
    .split('\n')
    .filter((l) => l.includes('Removing worktrees/')).length
  return {
    ok: true,
    removedCount,
    message:
      removedCount > 0
        ? `已清理 ${removedCount} 条失效幽灵 worktree 记录`
        : '当前没有可清理的失效 worktree 记录'
  }
}
