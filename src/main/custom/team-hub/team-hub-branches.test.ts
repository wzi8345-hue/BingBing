import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  mergeTeamHubWorktreeBranch,
  pruneTeamHubStaleWorktrees,
  removeTeamHubWorktreeBranch
} from './team-hub-branches-ops'
import { parsePorcelainWorktrees } from './team-hub-branches-git'

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim()
}

describe('Team Hub Branch Manager real Git operations', () => {
  const tempDirs: string[] = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('safely preflights conflict, merges clean branch, removes worktree + branch, and prunes stale worktrees', async () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-branch-mgr-'))
    tempDirs.push(root)
    const repo = join(root, 'repo')
    const wtClean = join(root, 'wt-clean')
    const wtConflict = join(root, 'wt-conflict')
    const wtStale = join(root, 'wt-stale')

    execFileSync('git', ['init', '-b', 'main', repo])
    git(repo, ['config', 'user.email', 'test@example.com'])
    git(repo, ['config', 'user.name', 'Test'])
    writeFileSync(join(repo, 'app.txt'), 'line1\n')
    git(repo, ['add', 'app.txt'])
    git(repo, ['commit', '-m', 'init'])

    // 1. Clean feature worktree
    git(repo, ['worktree', 'add', '-b', 'feat/clean-add', wtClean])
    writeFileSync(join(wtClean, 'feature.txt'), 'new feature\n')
    git(wtClean, ['add', 'feature.txt'])
    git(wtClean, ['commit', '-m', 'add feature'])

    // 2. Conflicting worktree
    git(repo, ['worktree', 'add', '-b', 'feat/conflict', wtConflict])
    writeFileSync(join(wtConflict, 'app.txt'), 'conflict from branch\n')
    git(wtConflict, ['add', 'app.txt'])
    git(wtConflict, ['commit', '-m', 'edit app on branch'])

    // Advance main on same file to trigger conflict on wtConflict
    writeFileSync(join(repo, 'app.txt'), 'conflict from main\n')
    git(repo, ['add', 'app.txt'])
    git(repo, ['commit', '-m', 'edit app on main'])

    // 3. Stale prunable worktree
    git(repo, ['worktree', 'add', '-b', 'feat/stale', wtStale])
    rmSync(wtStale, { recursive: true, force: true })

    // Verify porcelain parser detects prunable
    const parsed = parsePorcelainWorktrees(git(repo, ['worktree', 'list', '--porcelain']))
    expect(parsed.some((w) => w.branch === 'feat/stale' && w.prunable)).toBe(true)

    // Preflight blocks conflicting merge without touching main
    const badMerge = await mergeTeamHubWorktreeBranch(repo, 'feat/conflict')
    expect(badMerge.ok).toBe(false)
    expect(badMerge.conflictFiles).toContain('app.txt')
    expect(git(repo, ['status', '--porcelain'])).toBe('')

    // Safe merge succeeds for non-conflicting branch
    const goodMerge = await mergeTeamHubWorktreeBranch(repo, 'feat/clean-add')
    expect(goodMerge.ok).toBe(true)
    expect(git(repo, ['rev-list', '--count', 'main..feat/clean-add'])).toBe('0')

    // Safe remove deletes both worktree and merged branch
    const rmRes = await removeTeamHubWorktreeBranch({
      repoPath: repo,
      worktreePath: wtClean,
      branch: 'feat/clean-add',
      orcaManaged: false,
      deleteBranch: true,
      force: false
    })
    expect(rmRes.ok).toBe(true)
    expect(git(repo, ['branch', '--list', 'feat/clean-add'])).toBe('')

    // Prune cleans up stale worktree record
    const pruneRes = await pruneTeamHubStaleWorktrees(repo)
    expect(pruneRes.ok).toBe(true)
    expect(pruneRes.removedCount).toBe(1)
  })
})
