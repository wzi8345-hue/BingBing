import { open, readdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { TeamHubTakeoverArtifact } from '../../../shared/custom/team-hub/team-hub-types'
import { isAiVaultAgent } from '../../../shared/ai-vault/contracts/ai-vault-types'
import { isCursorAcpSessionRow } from '../../../shared/ai-vault/session-display/cursor-acp-session-path'
import { isAiVaultDatabaseAgent } from '../../../shared/ai-vault/contracts/ai-vault-session-handoff'
import { antigravityConversationIdFromTranscriptPath } from '../../ai-vault/scanners/antigravity/session-scanner-antigravity-paths'
import { runGit } from './team-hub-branches-git'

export type ExtractedTranscriptTurn = {
  role: 'user' | 'assistant'
  text: string
  timestamp: string | null
}

export type ExtractedTranscriptResult = {
  turns: ExtractedTranscriptTurn[]
  truncated: boolean
}

export type TakeoverGitSnapshot = {
  exists: boolean
  isGit: boolean
  branch: string | null
  headSha: string | null
  dirtyCount: number
  statusLines: string[]
  diffStat: string
  recentCommits: string[]
}

const MAX_READ_BYTES = 8 * 1024 * 1024
const HEAD_SLICE_BYTES = 1_500_000
const TAIL_SLICE_BYTES = 6_500_000
const MAX_TURN_CHARS = 14_000
const ARTIFACT_EXT_RE = /\.(md|txt|html|csv|sql|yaml|yml)$/i

export function stripNoisyData(raw: string): string {
  return raw
    .replace(
      /data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]{120,}/gi,
      '[base64-media omitted]'
    )
    .replace(/[A-Za-z0-9+/]{600,}={0,2}/g, '[long-encoded-blob omitted]')
    .trim()
}

function extractTextFromContent(content: unknown): string {
  if (typeof content === 'string') {
    return content
  }
  if (!Array.isArray(content)) {
    return ''
  }
  const parts: string[] = []
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push(block)
      continue
    }
    if (!block || typeof block !== 'object') {
      continue
    }
    const rec = block as Record<string, unknown>
    const bType = typeof rec.type === 'string' ? rec.type : ''
    if (bType === 'text' || bType === 'input_text' || bType === 'output_text' || bType === '') {
      if (typeof rec.text === 'string') {
        parts.push(rec.text)
      }
    }
  }
  return parts.join('\n')
}

function unwrapAntigravityUser(raw: string): string {
  const m = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/.exec(raw)
  return m?.[1] ? m[1] : raw.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, '')
}

function parseJsonlRecord(
  agent: string,
  obj: Record<string, unknown>
): ExtractedTranscriptTurn | null {
  const ts =
    typeof obj.created_at === 'string'
      ? obj.created_at
      : typeof obj.timestamp === 'string'
        ? obj.timestamp
        : null
  const kind = typeof obj.type === 'string' ? obj.type : ''

  // Antigravity transcript.jsonl
  if (agent === 'antigravity' || kind === 'USER_INPUT' || kind === 'PLANNER_RESPONSE') {
    if (kind === 'USER_INPUT') {
      const text = stripNoisyData(unwrapAntigravityUser(String(obj.content || '')))
      return text ? { role: 'user', text: text.slice(0, MAX_TURN_CHARS), timestamp: ts } : null
    }
    if (kind === 'PLANNER_RESPONSE') {
      const text = stripNoisyData(String(obj.content || ''))
      return text ? { role: 'assistant', text: text.slice(0, MAX_TURN_CHARS), timestamp: ts } : null
    }
    return null
  }

  // Codex rollout-*.jsonl
  if (kind === 'response_item' && obj.payload && typeof obj.payload === 'object') {
    const p = obj.payload as Record<string, unknown>
    const role = p.role === 'user' || p.role === 'assistant' ? p.role : null
    if (!role) {
      return null
    }
    const text = stripNoisyData(extractTextFromContent(p.content))
    if (
      !text ||
      text.startsWith('# AGENTS.md instructions') ||
      text.startsWith('<environment_context>')
    ) {
      return null
    }
    return { role, text: text.slice(0, MAX_TURN_CHARS), timestamp: ts }
  }

  // Claude Code *.jsonl
  if ((kind === 'user' || kind === 'assistant') && obj.message && typeof obj.message === 'object') {
    const msg = obj.message as Record<string, unknown>
    const text = stripNoisyData(extractTextFromContent(msg.content))
    return text ? { role: kind, text: text.slice(0, MAX_TURN_CHARS), timestamp: ts } : null
  }

  // Generic Cursor / Kiro / OpenCode JSONL message
  const rawRole = typeof obj.role === 'string' ? obj.role.toLowerCase() : kind.toLowerCase()
  if (rawRole === 'user' || rawRole === 'assistant' || rawRole === 'human' || rawRole === 'model') {
    const role: 'user' | 'assistant' =
      rawRole === 'user' || rawRole === 'human' ? 'user' : 'assistant'
    const text = stripNoisyData(extractTextFromContent(obj.content ?? obj.text ?? obj.message))
    return text ? { role, text: text.slice(0, MAX_TURN_CHARS), timestamp: ts } : null
  }

  return null
}

async function readBoundedText(filePath: string): Promise<{ text: string; truncated: boolean }> {
  const st = await stat(filePath).catch(() => null)
  if (!st?.isFile() || st.size === 0) {
    return { text: '', truncated: false }
  }
  const fh = await open(filePath, 'r')
  try {
    if (st.size <= MAX_READ_BYTES) {
      const buf = Buffer.alloc(st.size)
      await fh.read(buf, 0, st.size, 0)
      return { text: buf.toString('utf8'), truncated: false }
    }
    const headBuf = Buffer.alloc(HEAD_SLICE_BYTES)
    const tailBuf = Buffer.alloc(TAIL_SLICE_BYTES)
    await fh.read(headBuf, 0, HEAD_SLICE_BYTES, 0)
    await fh.read(tailBuf, 0, TAIL_SLICE_BYTES, st.size - TAIL_SLICE_BYTES)
    const headStr = headBuf.toString('utf8')
    const tailStr = tailBuf.toString('utf8')
    const cleanHead = headStr.slice(0, Math.max(0, headStr.lastIndexOf('\n')))
    const cleanTail = tailStr.slice(Math.max(0, tailStr.indexOf('\n') + 1))
    return { text: `${cleanHead}\n${cleanTail}`, truncated: true }
  } finally {
    await fh.close()
  }
}

export async function extractReadableTurnsFromFile(
  agent: string,
  filePath: string
): Promise<ExtractedTranscriptResult> {
  const clean = filePath.trim()
  if (
    !clean ||
    (isAiVaultAgent(agent) &&
      (isAiVaultDatabaseAgent(agent) || isCursorAcpSessionRow({ agent, filePath: clean })))
  ) {
    return { turns: [], truncated: false }
  }
  if (/\.zst(d)?$/i.test(clean)) {
    return { turns: [], truncated: false }
  }
  const { text, truncated } = await readBoundedText(clean).catch(() => ({
    text: '',
    truncated: false
  }))
  if (!text) {
    return { turns: [], truncated }
  }

  const turns: ExtractedTranscriptTurn[] = []
  const pushDedup = (turn: ExtractedTranscriptTurn | null): void => {
    if (!turn || !turn.text) {
      return
    }
    const prev = turns.at(-1)
    if (prev && prev.role === turn.role && prev.text === turn.text) {
      return
    }
    turns.push(turn)
  }

  const trimmed = text.trim()
  if (clean.endsWith('.json') && trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { messages?: unknown[]; history?: unknown[] }
      const arr = Array.isArray(parsed.messages)
        ? parsed.messages
        : Array.isArray(parsed.history)
          ? parsed.history
          : []
      for (const item of arr) {
        if (item && typeof item === 'object') {
          pushDedup(parseJsonlRecord(agent, item as Record<string, unknown>))
        }
      }
      return { turns, truncated }
    } catch {
      return { turns: [], truncated }
    }
  }

  for (const line of text.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || !t.startsWith('{')) {
      continue
    }
    try {
      const obj = JSON.parse(t) as Record<string, unknown>
      pushDedup(parseJsonlRecord(agent, obj))
    } catch {
      // ignore malformed partial line at slice boundary
    }
  }
  return { turns, truncated }
}

export function resolveAntigravityBrainDir(filePath: string): string | null {
  const convId = antigravityConversationIdFromTranscriptPath(filePath)
  if (!convId) {
    return null
  }
  const idx = filePath.indexOf(`/${convId}/`)
  return idx !== -1
    ? filePath.slice(0, idx + convId.length + 1)
    : dirname(dirname(dirname(filePath)))
}

export async function collectAntigravityArtifacts(
  agent: string,
  filePath: string
): Promise<{ artifacts: TeamHubTakeoverArtifact[]; fullTranscriptPath: string | null }> {
  if (agent !== 'antigravity' || !filePath) {
    return { artifacts: [], fullTranscriptPath: null }
  }
  const brainDir = resolveAntigravityBrainDir(filePath)
  if (!brainDir) {
    return { artifacts: [], fullTranscriptPath: null }
  }
  const fullCand = join(brainDir, '.system_generated', 'logs', 'transcript_full.jsonl')
  const fullStat = await stat(fullCand).catch(() => null)
  const fullTranscriptPath = fullStat?.isFile() ? fullCand : null

  const entries = await readdir(brainDir, { withFileTypes: true }).catch(() => [])
  const withMtime: (TeamHubTakeoverArtifact & { mtimeMs: number })[] = []
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.') || entry.name.endsWith('.metadata.json')) {
      continue
    }
    if (!ARTIFACT_EXT_RE.test(entry.name)) {
      continue
    }
    const full = join(brainDir, entry.name)
    const st = await stat(full).catch(() => null)
    if (st?.isFile()) {
      withMtime.push({ name: entry.name, path: full, sizeBytes: st.size, mtimeMs: st.mtimeMs })
    }
  }
  withMtime.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return {
    artifacts: withMtime
      .slice(0, 20)
      .map(({ name, path, sizeBytes }) => ({ name, path, sizeBytes })),
    fullTranscriptPath
  }
}

export async function inspectTakeoverGitSnapshot(
  projectPath: string
): Promise<TakeoverGitSnapshot> {
  const clean = projectPath.trim()
  const st = clean ? await stat(clean).catch(() => null) : null
  if (!st?.isDirectory()) {
    return {
      exists: false,
      isGit: false,
      branch: null,
      headSha: null,
      dirtyCount: 0,
      statusLines: [],
      diffStat: '',
      recentCommits: []
    }
  }
  const inside = await runGit(clean, ['rev-parse', '--is-inside-work-tree'], 3000)
  if (!inside.ok || inside.stdout.trim() !== 'true') {
    return {
      exists: true,
      isGit: false,
      branch: null,
      headSha: null,
      dirtyCount: 0,
      statusLines: [],
      diffStat: '',
      recentCommits: []
    }
  }
  const [br, head, status, diffStat, log] = await Promise.all([
    runGit(clean, ['symbolic-ref', '--short', 'HEAD'], 3000),
    runGit(clean, ['rev-parse', '--short', 'HEAD'], 3000),
    runGit(clean, ['status', '--porcelain'], 4000),
    runGit(clean, ['diff', '--stat'], 4000),
    runGit(clean, ['log', '-n', '5', '--format=%h %cs %s'], 4000)
  ])
  const statusLines = status.ok
    ? status.stdout.split(/\r?\n/).filter((l) => l.trim().length > 0)
    : []
  return {
    exists: true,
    isGit: true,
    branch: br.ok ? br.stdout.trim() || null : null,
    headSha: head.ok ? head.stdout.trim() || null : null,
    dirtyCount: statusLines.length,
    statusLines: statusLines.slice(0, 30),
    diffStat: diffStat.ok ? diffStat.stdout.trim().slice(0, 3000) : '',
    recentCommits: log.ok ? log.stdout.split(/\r?\n/).filter(Boolean) : []
  }
}
