import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type {
  TeamHubAgentOutputItem,
  TeamHubTaskCard,
  TeamHubWorkerCard
} from '../../../shared/custom/team-hub/team-hub-types'
import {
  clearKiroSessionIndexCache,
  extractExplicitTaskIdFromUserPrompt,
  isSessionOwnedByOtherTask,
  scanUserTaskIds
} from './team-hub-kiro-index'
import { parseKiroSessionForTask, readKiroSessionForTask } from './team-hub-kiro-session'
import { collectTaskFamilyIds, sanitizeAgentOutputsForTask } from './team-hub-parsers'

const TASK_A = 'task_aaaaaaaa1111'
const TASK_B = 'task_bbbbbbbb2222'
const TASK_C = 'task_cccccccc3333'

function makeSharedSessionJsonl(): string {
  const lines = [
    {
      id: 'u1',
      timestamp: '2026-12-13T10:00:00.000Z',
      payload: {
        type: 'user',
        content: `当前父任务 Task ID: ${TASK_A}\n\n## 本次用户输入\n\n排查数仓入库延迟问题\n\n重要：遵循规则`
      }
    },
    { id: 'ts1', timestamp: '2026-12-13T10:00:01.000Z', payload: { type: 'turn_start' } },
    {
      id: 'tc1',
      timestamp: '2026-12-13T10:00:02.000Z',
      payload: {
        type: 'tool_call',
        toolCallId: 'call-1',
        toolName: 'execute_bash',
        args: { command: 'orca orchestration task-list' }
      }
    },
    {
      id: 'tr1',
      timestamp: '2026-12-13T10:00:03.000Z',
      payload: {
        type: 'tool_result',
        toolCallId: 'call-1',
        content: `listed tasks: ${TASK_A}, ${TASK_B}, ${TASK_C}`
      }
    },
    {
      id: 'a1',
      timestamp: '2026-12-13T10:00:04.000Z',
      payload: { type: 'assistant', content: '数仓入库延迟根因已定位为连接池阻塞。' }
    },
    {
      id: 'us1',
      timestamp: '2026-12-13T10:00:04.500Z',
      payload: {
        type: 'usage_summary',
        promptTurnSummaries: [{ usage: 1.25 }, { usage: 0.75 }]
      }
    },
    { id: 'te1', timestamp: '2026-12-13T10:00:05.000Z', payload: { type: 'turn_end' } },
    {
      id: 'u2',
      timestamp: '2026-12-13T10:05:00.000Z',
      payload: {
        type: 'user',
        content: `任务 ${TASK_B} · Run run_123\n\n用户跟进：\n\n合并快速检索与专家模式\n\n活交接已更新：ok`
      }
    },
    { id: 'ts2', timestamp: '2026-12-13T10:05:01.000Z', payload: { type: 'turn_start' } },
    {
      id: 'a2',
      timestamp: '2026-12-13T10:05:05.000Z',
      payload: { type: 'assistant', content: '快速检索与专家模式已完成合并方案。' }
    },
    { id: 'te2', timestamp: '2026-12-13T10:05:06.000Z', payload: { type: 'turn_end' } }
  ]
  return lines.map((l) => JSON.stringify(l)).join('\n')
}

describe('team-hub Kiro session strict task isolation', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    clearKiroSessionIndexCache()
    for (const d of tempDirs.splice(0)) {
      await rm(d, { recursive: true, force: true })
    }
  })

  it('extracts task IDs strictly from user prompt headers, never from tool results', () => {
    const raw = makeSharedSessionJsonl()
    expect(extractExplicitTaskIdFromUserPrompt(`当前父任务 Task ID: ${TASK_A}`)).toBe(TASK_A)
    expect(extractExplicitTaskIdFromUserPrompt(`任务 ${TASK_B} · Run run_999`)).toBe(TASK_B)
    expect(scanUserTaskIds(raw)).toEqual([TASK_A, TASK_B])
    expect(scanUserTaskIds(raw)).not.toContain(TASK_C)
  })

  it('splits multi-task shared JSONL strictly by ownerTaskId with zero cross-session leakage', () => {
    const raw = makeSharedSessionJsonl()

    const sessA = parseKiroSessionForTask({ raw, targetTaskId: TASK_A, sessionId: 'sess_shared' })
    expect(sessA).not.toBeNull()
    expect(sessA?.taskId).toBe(TASK_A)
    expect(sessA?.turns).toHaveLength(1)
    expect(sessA?.turns[0].userPrompt).toBe('排查数仓入库延迟问题')
    expect(sessA?.turns[0].assistantReply).toContain('连接池阻塞')
    expect(sessA?.turns[0].credits).toBe(2)

    const sessB = parseKiroSessionForTask({ raw, targetTaskId: TASK_B, sessionId: 'sess_shared' })
    expect(sessB).not.toBeNull()
    expect(sessB?.taskId).toBe(TASK_B)
    expect(sessB?.turns).toHaveLength(1)
    expect(sessB?.turns[0].userPrompt).toBe('合并快速检索与专家模式')
    expect(sessB?.turns[0].assistantReply).toContain('合并方案')

    const sessC = parseKiroSessionForTask({ raw, targetTaskId: TASK_C, sessionId: 'sess_shared' })
    expect(sessC).toBeNull()
  })

  it('resolves the exact session file for each task even when another session has newer mtime', async () => {
    const root = await mkdtemp(join(tmpdir(), 'kiro-sess-test-'))
    tempDirs.push(root)

    const dirA = join(root, 'proj-1', 'sess_only_a')
    const dirB = join(root, 'proj-1', 'sess_only_b')
    await mkdir(dirA, { recursive: true })
    await mkdir(dirB, { recursive: true })

    const jsonlA = [
      JSON.stringify({
        id: 'ua1',
        timestamp: '2026-12-13T09:00:00Z',
        payload: {
          type: 'user',
          content: `当前父任务 Task ID: ${TASK_A}\n\n## 本次用户输入\n\n任务A正文`
        }
      }),
      JSON.stringify({
        id: 'aa1',
        timestamp: '2026-12-13T09:00:05Z',
        payload: { type: 'assistant', content: '任务A专属回复' }
      }),
      JSON.stringify({
        id: 'tea1',
        timestamp: '2026-12-13T09:00:06Z',
        payload: { type: 'turn_end' }
      })
    ].join('\n')

    const jsonlB = [
      JSON.stringify({
        id: 'ub1',
        timestamp: '2026-12-13T11:00:00Z',
        payload: {
          type: 'user',
          content: `当前父任务 Task ID: ${TASK_B}\n\n## 本次用户输入\n\n任务B正文`
        }
      }),
      JSON.stringify({
        id: 'ab1',
        timestamp: '2026-12-13T11:00:05Z',
        payload: { type: 'assistant', content: '任务B专属回复' }
      }),
      JSON.stringify({
        id: 'teb1',
        timestamp: '2026-12-13T11:00:06Z',
        payload: { type: 'turn_end' }
      })
    ].join('\n')

    await writeFile(join(dirA, 'messages.jsonl'), jsonlA, 'utf8')
    await writeFile(join(dirB, 'messages.jsonl'), jsonlB, 'utf8')

    const resolvedA = await readKiroSessionForTask(TASK_A, null, null, root)
    expect(resolvedA?.sessionId).toBe('sess_only_a')
    expect(resolvedA?.turns[0].assistantReply).toBe('任务A专属回复')

    expect(await isSessionOwnedByOtherTask('sess_only_b', TASK_A, root)).toBe(true)
    expect(await isSessionOwnedByOtherTask('sess_only_a', TASK_A, root)).toBe(false)
    expect(await isSessionOwnedByOtherTask('sess_only_b', TASK_C, root)).toBe(true)
  })

  it('strips leaked liveScreen and mismatched worker outputs in sanitizeAgentOutputsForTask', () => {
    const rawItems: TeamHubAgentOutputItem[] = [
      {
        id: 'kiro',
        agent: 'kiro',
        title: 'Kiro',
        subtitle: '',
        status: 'active',
        live: true,
        handle: 'term_1',
        dispatchId: null,
        taskId: TASK_B,
        workerState: null,
        lastAction: 'working on B',
        lastOutputAt: null,
        liveScreen: 'LEAKED SCREEN FROM TASK B',
        transcript: 'LEAKED TRANSCRIPT FROM TASK B',
        truncated: false,
        usageLine: '',
        usage: { sessionId: 'sess_only_b', turnOpen: true },
        source: null,
        note: null
      },
      {
        id: 'codex',
        agent: 'codex',
        title: 'Codex',
        subtitle: '',
        status: 'done',
        live: false,
        handle: 'term_2',
        dispatchId: 'disp_b',
        taskId: TASK_B,
        workerState: 'stopped',
        lastAction: 'edited B',
        lastOutputAt: null,
        liveScreen: 'CODEX B',
        transcript: 'CODEX B',
        truncated: false,
        usageLine: '',
        usage: null,
        source: null,
        note: null
      }
    ]

    const sanitized = sanitizeAgentOutputsForTask(rawItems, TASK_A, null, true)
    expect(sanitized[0].liveScreen).toBe('')
    expect(sanitized[0].transcript).toBe('')
    expect(sanitized[0].live).toBe(false)
    expect(sanitized[0].status).toBe('none')
    expect(sanitized[1].status).toBe('none')
    expect(sanitized[1].transcript).toBe('')
    expect(sanitized[1].taskId).toBeNull()
  })

  it('preserves child-task worker outputs within familyTaskIds while stripping foreign workers', () => {
    const childAgy = 'task_child_agy1'
    const childCodex = 'task_child_cdx1'
    const foreignCur = 'task_foreign_cur1'
    const tasks: TeamHubTaskCard[] = [
      {
        id: TASK_A,
        idShort: 'aaaaaaaa',
        name: 'Task A',
        title: 'Task A',
        status: 'in_progress',
        createdAt: null,
        completedAt: null,
        resultPreview: null,
        runId: null,
        current: true,
        children: [
          {
            id: childAgy,
            idShort: 'agy1',
            title: 'Plan',
            status: 'done',
            createdAt: null,
            completedAt: null
          }
        ],
        agents: {}
      }
    ]
    const workers: TeamHubWorkerCard[] = [
      {
        dispatchId: 'd_cdx',
        agent: 'codex',
        taskId: childCodex,
        parentTaskId: TASK_A,
        workerState: 'running',
        dispatchStatus: 'running',
        handle: 'term_cdx'
      }
    ]

    const familyIds = collectTaskFamilyIds(TASK_A, tasks, workers)
    expect(familyIds.has(TASK_A)).toBe(true)
    expect(familyIds.has(childAgy)).toBe(true)
    expect(familyIds.has(childCodex)).toBe(true)
    expect(familyIds.has(foreignCur)).toBe(false)

    const base = {
      subtitle: '',
      handle: 'term_x',
      dispatchId: 'd1',
      workerState: 'running',
      lastAction: 'working',
      lastOutputAt: null,
      truncated: false,
      usageLine: '',
      usage: null,
      source: null,
      note: null
    }
    const items: TeamHubAgentOutputItem[] = [
      {
        ...base,
        id: 'antigravity',
        agent: 'antigravity',
        title: 'Agy',
        status: 'done',
        live: false,
        taskId: childAgy,
        liveScreen: '',
        transcript: 'PLAN DONE'
      },
      {
        ...base,
        id: 'codex',
        agent: 'codex',
        title: 'Codex',
        status: 'active',
        live: true,
        taskId: childCodex,
        liveScreen: 'EDITING FILE',
        transcript: 'CODEX LOG'
      },
      {
        ...base,
        id: 'cursor',
        agent: 'cursor',
        title: 'Cursor',
        status: 'active',
        live: true,
        taskId: foreignCur,
        liveScreen: 'FOREIGN',
        transcript: 'FOREIGN LOG'
      }
    ]

    const sanitized = sanitizeAgentOutputsForTask(items, TASK_A, null, false, familyIds)
    expect(sanitized[0].status).toBe('done')
    expect(sanitized[0].transcript).toBe('PLAN DONE')
    expect(sanitized[1].status).toBe('active')
    expect(sanitized[1].live).toBe(true)
    expect(sanitized[1].liveScreen).toBe('EDITING FILE')
    expect(sanitized[2].status).toBe('none')
    expect(sanitized[2].live).toBe(false)
    expect(sanitized[2].transcript).toBe('')
    expect(sanitized[2].taskId).toBeNull()
  })
})
