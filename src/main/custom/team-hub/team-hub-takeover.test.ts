import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { buildTakeoverBundle, inspectTakeoverSession } from './team-hub-takeover'
import {
  collectAntigravityArtifacts,
  extractReadableTurnsFromFile,
  stripNoisyData
} from './team-hub-takeover-extract'

const execFileAsync = promisify(execFile)
const tempDirs: string[] = []

async function git(cwd: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com'
    }
  })
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      await rm(dir, { recursive: true, force: true })
    }
  }
})

describe('team-hub session takeover', () => {
  it('strips inline base64 blobs and parses Antigravity, Codex, and Claude transcripts', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-takeover-parse-'))
    tempDirs.push(root)

    expect(stripNoisyData(`img data:image/png;base64,${'A'.repeat(200)} end`)).toBe(
      'img [base64-media omitted] end'
    )

    const agyFile = join(root, 'agy.jsonl')
    await writeFile(
      agyFile,
      [
        JSON.stringify({
          type: 'USER_INPUT',
          created_at: '2026-12-17T01:00:00Z',
          content:
            '<USER_REQUEST>\n帮我优化检索延迟\n</USER_REQUEST>\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>'
        }),
        JSON.stringify({ type: 'GENERIC', content: 'tool noise' }),
        JSON.stringify({
          type: 'PLANNER_RESPONSE',
          created_at: '2026-12-17T01:01:00Z',
          content: '已定位根因在重复 embedding。'
        })
      ].join('\n'),
      'utf8'
    )
    const agy = await extractReadableTurnsFromFile('antigravity', agyFile)
    expect(agy.turns.map((t) => [t.role, t.text])).toEqual([
      ['user', '帮我优化检索延迟'],
      ['assistant', '已定位根因在重复 embedding。']
    ])

    const codexFile = join(root, 'codex.jsonl')
    await writeFile(
      codexFile,
      [
        JSON.stringify({ type: 'response_item', payload: { role: 'developer', content: 'sys' } }),
        JSON.stringify({
          type: 'response_item',
          payload: { role: 'user', content: [{ type: 'input_text', text: '修复单测失败' }] }
        }),
        JSON.stringify({
          type: 'response_item',
          payload: { role: 'assistant', content: [{ type: 'output_text', text: '已完成修复' }] }
        })
      ].join('\n'),
      'utf8'
    )
    const codex = await extractReadableTurnsFromFile('codex', codexFile)
    expect(codex.turns).toHaveLength(2)
    expect(codex.turns[0]?.text).toBe('修复单测失败')

    const claudeFile = join(root, 'claude.jsonl')
    await writeFile(
      claudeFile,
      JSON.stringify({
        type: 'user',
        message: { role: 'user', content: [{ type: 'text', text: '整理重构清单' }] }
      }),
      'utf8'
    )
    const claude = await extractReadableTurnsFromFile('claude', claudeFile)
    expect(claude.turns[0]?.text).toBe('整理重构清单')
  })

  it('builds a read-only 3-layer takeover bundle with Antigravity artifacts and live git state', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-takeover-bundle-'))
    tempDirs.push(root)

    const repoDir = join(root, 'repo')
    await mkdir(repoDir, { recursive: true })
    await git(repoDir, ['init', '-b', 'main'])
    await writeFile(join(repoDir, 'app.py'), 'print(1)\n', 'utf8')
    await git(repoDir, ['add', '.'])
    await git(repoDir, ['commit', '-m', 'initial'])
    await writeFile(join(repoDir, 'app.py'), 'print(2)\n', 'utf8')

    const brainDir = join(root, 'brain', 'conv-1234')
    const logsDir = join(brainDir, '.system_generated', 'logs')
    await mkdir(logsDir, { recursive: true })
    const transcriptFile = join(logsDir, 'transcript.jsonl')
    const fullTranscriptFile = join(logsDir, 'transcript_full.jsonl')
    await writeFile(
      transcriptFile,
      JSON.stringify({
        type: 'USER_INPUT',
        content: '<USER_REQUEST>继续同步 ts-port</USER_REQUEST>'
      }),
      'utf8'
    )
    await writeFile(fullTranscriptFile, '{}\n', 'utf8')
    await writeFile(join(brainDir, 'pause_checkpoint.md'), '# Checkpoint\n', 'utf8')
    await writeFile(join(brainDir, 'pause_checkpoint.md.metadata.json'), '{}', 'utf8')

    const artRes = await collectAntigravityArtifacts('antigravity', transcriptFile)
    expect(artRes.artifacts.map((a) => a.name)).toEqual(['pause_checkpoint.md'])
    expect(artRes.fullTranscriptPath).toBe(fullTranscriptFile)

    const session = {
      id: 'antigravity:conv-1234',
      agent: 'antigravity',
      agentLabel: 'Antigravity',
      sessionId: 'conv-1234',
      title: 'TS 对齐任务',
      cwd: repoDir,
      branch: 'main',
      model: 'gemini-4-neon',
      filePath: transcriptFile,
      modifiedAt: '2026-12-17T09:00:00Z',
      messageCount: 1,
      totalTokens: 1000,
      previewMessages: []
    }

    const inspect = await inspectTakeoverSession(session)
    expect(inspect.rawFileExists).toBe(true)
    expect(inspect.cwdDirtyCount).toBe(1)
    expect(inspect.firstUserPrompt).toBe('继续同步 ts-port')

    const takeoversDir = join(root, 'takeovers')
    const { bundle, prompt } = await buildTakeoverBundle(
      {
        session,
        projectPath: repoDir,
        targetMode: 'team',
        contextMode: 'full',
        instruction: '跳过前 3 步，直接跑单测'
      },
      takeoversDir
    )

    expect(bundle.extractedTurns).toBe(1)
    expect(bundle.gitDirtyCount).toBe(1)
    expect(bundle.artifacts).toHaveLength(1)
    expect(prompt).toContain('全量接管模式')
    expect(prompt).toContain('跳过前 3 步，直接跑单测')
    expect(prompt).toContain('pause_checkpoint.md')
    expect(prompt).toContain('app.py')

    const brief = await readFile(bundle.briefPath, 'utf8')
    expect(brief).toContain('继续同步 ts-port')
    if (bundle.transcriptPath) {
      const fullMd = await readFile(bundle.transcriptPath, 'utf8')
      expect(fullMd).toContain('## [1] USER')
    }
  })
})
