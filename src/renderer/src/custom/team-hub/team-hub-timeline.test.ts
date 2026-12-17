import { describe, expect, it } from 'vitest'
import type {
  TeamHubKiroTurn,
  TeamHubWorkerCard
} from '../../../../shared/custom/team-hub/team-hub-types'
import type { ResolvedAgentStudioCard } from './team-hub-studio-model'
import {
  buildCockpitTimeline,
  isAutoWakeupPrompt,
  parseBoardTimestampMs
} from './team-hub-timeline'

function makeCard(
  id: 'antigravity' | 'codex' | 'cursor',
  workers: TeamHubWorkerCard[],
  statusKey: 'running' | 'done' | 'idle' = 'done'
): ResolvedAgentStudioCard {
  return {
    meta: {
      id,
      shortName: id,
      fullName: id,
      roleLabel: '',
      colorVar: '',
      bgVar: '',
      pairLabel: ''
    },
    statusKey,
    stateBadge: '',
    digest: '',
    handleLine: '',
    transcriptText: '',
    output: undefined,
    worker: workers[0],
    workers,
    quota: { percent: 0, text: '', blocked: false },
    activity: {
      modelLabel: '',
      branchLabel: '',
      contextLabel: '',
      costLabel: '',
      elapsedLabel: '',
      stepCount: 0,
      toolCount: 0,
      thoughtCount: 0,
      steps: [],
      latestStepLine: '',
      latestConclusion: ''
    }
  }
}

describe('team-hub chronological cockpit timeline', () => {
  it('parses MM-DD HH:MM:SS timestamps and identifies auto-wakeup prompts', () => {
    const ref = new Date(2026, 11, 15, 10, 30, 0)
    const t1 = parseBoardTimestampMs('12-14 15:18:44', ref)
    const t2 = parseBoardTimestampMs('12-15 10:09:13', ref)
    expect(t1).not.toBeNull()
    expect(t2).not.toBeNull()
    expect(t2! > t1!).toBe(true)
    expect(isAutoWakeupPrompt('【队友执行汇报 · 自动唤醒钢铁侠总控】')).toBe(true)
    expect(isAutoWakeupPrompt('请先帮我分析耗时')).toBe(false)
  })

  it('interleaves Kiro turns, worker reports, and user follow-ups in strict real chronological order', () => {
    const ref = new Date(2026, 11, 15, 11, 0, 0).getTime()
    const t1Start = new Date(2026, 11, 14, 15, 0, 0).getTime()
    const t2Wake = new Date(2026, 11, 14, 15, 18, 44).getTime()
    const t3User = new Date(2026, 11, 14, 15, 25, 0).getTime()

    const kiroTurns: TeamHubKiroTurn[] = [
      {
        id: 't1',
        index: 1,
        startedAt: '15:00:00',
        startedAtMs: t1Start,
        endedAt: '15:01:00',
        running: false,
        userPrompt: '先出方案',
        steps: [],
        assistantReply: '已派美国队长出方案'
      },
      {
        id: 't2',
        index: 2,
        startedAt: '15:18:44',
        startedAtMs: t2Wake,
        endedAt: '15:19:10',
        running: false,
        userPrompt: '【队友执行汇报 · 自动唤醒钢铁侠总控】',
        steps: [],
        assistantReply: '收到美队方案，请确认'
      },
      {
        id: 't3',
        index: 3,
        startedAt: '15:25:00',
        startedAtMs: t3User,
        endedAt: '15:25:30',
        running: false,
        userPrompt: '同意，交雷神执行',
        steps: [],
        assistantReply: '已派雷神编码'
      }
    ]

    const agyWorker: TeamHubWorkerCard = {
      dispatchId: 'd_agy',
      taskId: 'task_agy',
      agent: 'antigravity',
      workerState: 'succeeded',
      dispatchStatus: 'completed',
      lastMail: { subject: '方案就绪', body: '完整方案内容', at: '12-14 15:18:44' }
    }
    const codexWorker: TeamHubWorkerCard = {
      dispatchId: 'd_cdx',
      taskId: 'task_cdx',
      agent: 'codex',
      workerState: 'succeeded',
      dispatchStatus: 'completed',
      lastMail: { subject: '编码完成', body: '测试全过', at: '12-14 16:21:23' }
    }
    const deadCursor: TeamHubWorkerCard = {
      dispatchId: 'd_dead',
      taskId: 'task_dead',
      agent: 'cursor',
      workerState: 'stopped',
      dispatchStatus: 'stopped',
      lastMail: null
    }

    const timeline = buildCockpitTimeline({
      kiroTurns,
      workerCards: [
        makeCard('antigravity', [agyWorker]),
        makeCard('codex', [codexWorker]),
        makeCard('cursor', [deadCursor], 'idle')
      ],
      taskChildren: [],
      nowMs: ref
    })

    // Expected exact order: T1 (user) -> Agy report (15:18:44) -> T2 (auto-wake 15:18:44) -> T3 (user 15:25) -> Codex report (16:21:23); dead cursor omitted!
    expect(
      timeline.map((e) =>
        e.kind === 'kiro-turn' ? `turn:${e.turn.id}` : `worker:${e.card.meta.id}`
      )
    ).toEqual(['turn:t1', 'worker:antigravity', 'turn:t2', 'turn:t3', 'worker:codex'])
  })
})
