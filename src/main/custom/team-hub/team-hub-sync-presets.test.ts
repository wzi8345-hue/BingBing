import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildDefaultFrameworkSyncPresets,
  buildFrameworkSyncPrompt,
  DEFAULT_LOCAL_DEV_TARGET,
  DEFAULT_SECONDARY_TARGET,
  DEFAULT_SOURCE_REPO,
  extractSyncedMainShaFromSubjects
} from './team-hub-sync-defaults'
import { inspectFrameworkSyncPreset } from './team-hub-sync-inspect'
import {
  getFrameworkSyncOverview,
  loadFrameworkSyncPresets,
  updateFrameworkSyncPreset
} from './team-hub-sync-presets'

const execFileAsync = promisify(execFile)
const tempDirs: string[] = []

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com'
    }
  })
  return stdout.trim()
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      await rm(dir, { recursive: true, force: true })
    }
  }
})

describe('team-hub framework sync presets', () => {
  it('provides generic built-in template paths for local-dev and ts-port', () => {
    const defaults = buildDefaultFrameworkSyncPresets()
    const localDev = defaults.find((p) => p.id === 'local-dev')
    const tsPort = defaults.find((p) => p.id === 'ts-port')

    expect(localDev?.sourceRepoPath).toBe(DEFAULT_SOURCE_REPO)
    expect(localDev?.targetRepoPath).toBe(DEFAULT_LOCAL_DEV_TARGET)
    expect(localDev?.targetBranch).toBe('dev')
    expect(tsPort?.sourceRepoPath).toBe(DEFAULT_SOURCE_REPO)
    expect(tsPort?.targetRepoPath).toBe(DEFAULT_SECONDARY_TARGET)
    expect(tsPort?.targetBranch).toBe('ts-port')
  })

  it('extracts baseline main SHA from target commit subjects', () => {
    expect(
      extractSyncedMainShaFromSubjects([
        'chore: minor tweak',
        'feat(core): align ts-port with main 80b7e1f'
      ])
    ).toBe('80b7e1f')
    expect(extractSyncedMainShaFromSubjects(['chore: align local-dev with main f878246'])).toBe(
      'f878246'
    )
    expect(extractSyncedMainShaFromSubjects(['fix: unrelated change'])).toBeNull()
  })

  it('renders structured sync prompt with expanded absolute target paths and pending commits', () => {
    const preset = buildDefaultFrameworkSyncPresets()[0]
    const prompt = buildFrameworkSyncPrompt(
      preset,
      {
        sourceExists: true,
        sourceIsGit: true,
        sourceBranchActual: 'main',
        sourceHeadSha: 'f878246',
        sourceHeadSubject: 'feat(kg): async embeddings',
        sourceDirtyCount: 0,
        targetExists: true,
        targetIsGit: true,
        targetBranchActual: 'feat/port-main-pipeline',
        targetHeadSha: '4c43ba1',
        targetHeadSubject: 'feat(retrieval): dev base',
        targetDirtyCount: 3,
        detectedBaselineSha: '80b7e1f',
        pendingSourceCount: 2,
        pendingSourceCommits: [
          { sha: 'f878246', date: '2026-12-15', subject: 'feat(kg): async embeddings' },
          { sha: '35931de', date: '2026-12-15', subject: 'Merge prefix-cached Policy' }
        ],
        readyToRun: true,
        lastTaskStatus: 'none',
        lastTaskStage: null,
        warnings: []
      },
      '完成后顺带刷新 DB_INTEGRATION_GUIDE.md'
    )

    expect(prompt).toContain(DEFAULT_SOURCE_REPO)
    expect(prompt).toContain(DEFAULT_LOCAL_DEV_TARGET)
    expect(prompt).not.toContain('<TARGET>')
    expect(prompt).toContain('80b7e1f..f878246')
    expect(prompt).toContain('f878246')
    expect(prompt).toContain('完成后顺带刷新 DB_INTEGRATION_GUIDE.md')
    expect(prompt).toContain('严禁写错目录')
  })

  it('inspects live git repos, auto-detects newer target baseline, and persists path edits', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-sync-test-'))
    tempDirs.push(root)
    const srcDir = join(root, 'source')
    const tgtDir = join(root, 'target')
    const cfgFile = join(root, 'team-sync-presets.json')

    await execFileAsync('mkdir', ['-p', srcDir, tgtDir])
    await git(srcDir, ['init', '-b', 'main'])
    await writeFile(join(srcDir, 'a.txt'), 'v1\n', 'utf8')
    await git(srcDir, ['add', '.'])
    await git(srcDir, ['commit', '-m', 'base commit'])
    const baseSha = await git(srcDir, ['rev-parse', '--short', 'HEAD'])

    await writeFile(join(srcDir, 'a.txt'), 'v2\n', 'utf8')
    await git(srcDir, ['add', '.'])
    await git(srcDir, ['commit', '-m', 'second commit'])
    const midSha = await git(srcDir, ['rev-parse', '--short', 'HEAD'])

    await writeFile(join(srcDir, 'a.txt'), 'v3\n', 'utf8')
    await git(srcDir, ['add', '.'])
    await git(srcDir, ['commit', '-m', 'latest commit'])
    const headSha = await git(srcDir, ['rev-parse', '--short', 'HEAD'])

    await git(tgtDir, ['init', '-b', 'ts-port'])
    await writeFile(join(tgtDir, 'b.txt'), 'ts\n', 'utf8')
    await git(tgtDir, ['add', '.'])
    await git(tgtDir, ['commit', '-m', `feat: align ts-port with main ${midSha}`])

    const updated = await updateFrameworkSyncPreset(
      {
        id: 'ts-port',
        sourceRepoPath: srcDir,
        sourceBranch: 'main',
        targetRepoPath: tgtDir,
        targetBranch: 'ts-port',
        lastSyncedSourceSha: baseSha
      },
      cfgFile
    )
    const tsItem = updated.items.find((i) => i.preset.id === 'ts-port')
    expect(tsItem?.live.readyToRun).toBe(true)
    expect(tsItem?.live.sourceHeadSha).toBe(headSha)
    expect(tsItem?.live.detectedBaselineSha).toBe(midSha)
    expect(tsItem?.live.pendingSourceCount).toBe(1)
    expect(tsItem?.live.pendingSourceCommits[0]?.subject).toBe('latest commit')

    const reloaded = await loadFrameworkSyncPresets(cfgFile)
    expect(reloaded.find((p) => p.id === 'ts-port')?.targetRepoPath).toBe(tgtDir)
    expect(reloaded.find((p) => p.id === 'local-dev')?.targetRepoPath).toBe(
      DEFAULT_LOCAL_DEV_TARGET
    )

    const missingLive = await inspectFrameworkSyncPreset({
      ...reloaded[0],
      sourceRepoPath: srcDir,
      targetRepoPath: join(root, 'does-not-exist')
    })
    expect(missingLive.readyToRun).toBe(false)
    expect(missingLive.targetExists).toBe(false)
    expect(missingLive.warnings.some((w) => w.includes('目标仓库路径不存在'))).toBe(true)

    const overview = await getFrameworkSyncOverview(cfgFile, [])
    expect(overview.items.length).toBe(2)
  })
})
