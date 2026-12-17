import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { getWorktreeStructuredDiff, verifyFrameworkSyncResult } from './team-hub-diff'
import { getPatrolConfig, savePatrolConfig } from './team-hub-patrol'
import {
  buildTaskReceipt,
  formatDurationLabel,
  listTaskReceipts,
  upsertTaskReceipt
} from './team-hub-receipts'
import { buildFrameworkSyncPrompt } from './team-hub-sync-defaults'
import { createCustomSyncPreset, deleteCustomSyncPreset } from './team-hub-sync-ops'
import {
  classifyTaskRunState,
  enqueueSyncPreset,
  readSyncQueueState,
  removeQueuedSyncPreset,
  setSyncAutoRelay
} from './team-hub-sync-queue'
import { detectWatchdogAlerts } from './team-hub-watchdog'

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

describe('team-hub ops services (P0/P1/P2)', () => {
  it('detects trust prompt, model error, session ended, and silent stall in watchdog', () => {
    const now = Date.parse('2026-12-17T16:30:00Z')
    const alerts = detectWatchdogAlerts(
      {
        selectedTaskId: 'task_1',
        agentOutputs: [
          { id: 'kiro', live: true, trustPrompt: true, taskId: 'task_1' },
          {
            id: 'antigravity',
            live: true,
            liveScreen: 'Error: gemini-4-neon does not support effort xhigh',
            taskId: 'task_1'
          },
          { id: 'codex', live: true, sessionEnded: true, endedReason: 'SIGKILL', taskId: 'task_1' },
          {
            id: 'cursor',
            live: true,
            lastOutputAt: '2026-12-17T16:10:00Z',
            taskId: 'task_1'
          }
        ]
      },
      now
    )
    expect(alerts).toHaveLength(4)
    expect(alerts.every((a) => a.kind === 'watchdog_stall')).toBe(true)
    expect(alerts[0]?.title).toContain('信任确认')
    expect(alerts[1]?.title).toContain('异常中断')
    expect(alerts[2]?.title).toContain('会话已结束')
    expect(alerts[3]?.title).toContain('20 分钟无新输出')

    const healthy = detectWatchdogAlerts(
      {
        agentOutputs: [
          { id: 'codex', live: true, lastOutputAt: '2026-12-17T16:28:00Z', liveScreen: 'ok' }
        ]
      },
      now
    )
    expect(healthy).toHaveLength(0)
  })

  it('computes structured worktree diff and verifies cross-repo sync cleanly', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-ops-diff-'))
    tempDirs.push(root)
    const src = join(root, 'src')
    const tgt = join(root, 'tgt')
    await mkdir(src, { recursive: true })
    await mkdir(tgt, { recursive: true })

    await git(src, ['init', '-b', 'main'])
    await writeFile(join(src, 'a.py'), 'x = 1\n', 'utf8')
    await git(src, ['add', '.'])
    await git(src, ['commit', '-m', 'init'])
    await mkdir(join(src, '.kiro'), { recursive: true })
    await writeFile(join(src, '.kiro', 'tmp'), 'ignored\n', 'utf8')

    await git(tgt, ['init', '-b', 'dev'])
    await writeFile(join(tgt, 'b.py'), 'y = 1\n', 'utf8')
    await git(tgt, ['add', '.'])
    await git(tgt, ['commit', '-m', 'init tgt'])
    await writeFile(join(tgt, 'b.py'), 'y = 1\ny = 2\n', 'utf8')

    const diff = await getWorktreeStructuredDiff(tgt)
    expect(diff.ok).toBe(true)
    expect(diff.files).toHaveLength(1)
    expect(diff.totalAdditions).toBe(1)
    expect(diff.patch).toContain('+y = 2')

    const okWarn = await verifyFrameworkSyncResult('local-dev', src, tgt)
    expect(okWarn.sourceClean).toBe(true)
    expect(okWarn.targetDirtyCount).toBe(1)
    expect(okWarn.verdict).toBe('warn')

    await writeFile(join(src, 'a.py'), 'x = 999\n', 'utf8')
    const dirtyFail = await verifyFrameworkSyncResult('local-dev', src, tgt)
    expect(dirtyFail.sourceClean).toBe(false)
    expect(dirtyFail.verdict).toBe('fail')
  })

  it('persists sync queue, custom SOP lifecycle, patrol config, and task receipts', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-ops-state-'))
    tempDirs.push(root)
    const queueFile = join(root, 'queue.json')
    const cfgFile = join(root, 'presets.json')
    const patrolFile = join(root, 'patrol.json')
    const receiptFile = join(root, 'receipts.json')

    await setSyncAutoRelay(true, queueFile)
    await enqueueSyncPreset('ts-port', queueFile)
    await enqueueSyncPreset('ts-port', queueFile)
    expect((await readSyncQueueState(queueFile)).queuedPresetIds).toEqual(['ts-port'])
    await removeQueuedSyncPreset('ts-port', queueFile)
    expect((await readSyncQueueState(queueFile)).queuedPresetIds).toEqual([])

    const taskState = classifyTaskRunState({
      id: 't1',
      idShort: 't1',
      name: 'sync',
      title: 'sync',
      status: 'ready',
      current: true,
      children: [],
      agents: { antigravity: { status: 'active' } }
    })
    expect(taskState.status).toBe('running')
    expect(taskState.stage).toContain('美队')

    const created = await createCustomSyncPreset(
      {
        kind: 'custom-sop',
        name: '每日回归评测',
        projectPath: root,
        promptTemplate: '跑核心基准全量对比'
      },
      cfgFile
    )
    const sop = created.items.find((i) => i.preset.name === '每日回归评测')
    expect(sop?.preset.builtIn).toBe(false)
    expect(sop ? buildFrameworkSyncPrompt(sop.preset, sop.live) : '').toContain('跑核心基准全量对比')
    await expect(deleteCustomSyncPreset('local-dev', cfgFile)).rejects.toThrow()
    if (sop) {
      const afterDel = await deleteCustomSyncPreset(sop.preset.id, cfgFile)
      expect(afterDel.items.some((i) => i.preset.id === sop.preset.id)).toBe(false)
    }

    await savePatrolConfig({ enabled: true, dailyHour: 19 }, patrolFile)
    expect((await getPatrolConfig(patrolFile)).dailyHour).toBe(19)

    expect(formatDurationLabel(125)).toBe('2m 5s')
    const receipt = buildTaskReceipt({
      connected: true,
      boardUrl: 'http://127.0.0.1:18787',
      boardVersion: '1.9.0',
      generatedAt: '',
      error: null,
      orcaReachable: true,
      orcaAppRunning: true,
      stateTaskId: 't1',
      selectedTaskId: 't1',
      sendTarget: null,
      run: null,
      coordinator: null,
      agentStrip: [],
      agentOutputs: [],
      pipeline: [],
      budget: null,
      gates: [],
      events: [],
      tasks: [
        {
          id: 't1',
          idShort: 't1',
          name: '测试单',
          title: '测试标题',
          status: 'done',
          current: true,
          children: [],
          agents: { kiro: { status: 'done' } }
        }
      ],
      workers: [],
      queueItems: [],
      interventions: [],
      kiroSession: {
        taskId: 't1',
        sessionId: 's1',
        model: 'claude',
        effort: 'high',
        turnOpen: false,
        turns: [
          {
            id: 'turn1',
            index: 1,
            startedAt: '10:00',
            startedAtMs: 1000,
            endedAt: '10:02',
            endedAtMs: 126_000,
            running: false,
            userPrompt: 'hi',
            steps: [],
            assistantReply: 'ok',
            credits: 12.5
          }
        ]
      }
    })
    expect(receipt?.totalCredits).toBe(12.5)
    expect(receipt?.durationLabel).toBe('2m 5s')
    if (receipt) {
      await upsertTaskReceipt(receipt, receiptFile)
      expect((await listTaskReceipts(receiptFile))[0]?.taskId).toBe('t1')
    }
  })
})
