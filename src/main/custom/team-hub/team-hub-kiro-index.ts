import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const KIRO_SESSIONS_ROOT = join(homedir(), '.kiro', 'sessions')

const USER_TASK_MAIN_RE = /当前父任务 Task ID:\s*(task_[0-9a-f]{12})/
const USER_TASK_FOLLOW_RE = /^任务\s+(task_[0-9a-f]{12})\s*·\s*Run\s+/m

export type IndexedKiroSessionFile = {
  filePath: string
  sessionId: string
  mtimeMs: number
  taskIds: string[]
}

const sessionIndexCache = new Map<string, IndexedKiroSessionFile>()

export function clearKiroSessionIndexCache(): void {
  sessionIndexCache.clear()
}

export function extractExplicitTaskIdFromUserPrompt(rawContent: string): string | null {
  const m = USER_TASK_MAIN_RE.exec(rawContent) ?? USER_TASK_FOLLOW_RE.exec(rawContent)
  return m?.[1] ?? null
}

export function scanUserTaskIds(raw: string): string[] {
  const found = new Set<string>()
  for (const line of raw.split('\n')) {
    if (!line.includes('"user"')) {
      continue
    }
    try {
      const obj = JSON.parse(line) as { payload?: { type?: string; content?: unknown } }
      if (obj.payload?.type !== 'user') {
        continue
      }
      const tid = extractExplicitTaskIdFromUserPrompt(String(obj.payload.content || ''))
      if (tid) {
        found.add(tid)
      }
    } catch {
      // skip malformed jsonl line
    }
  }
  return [...found]
}

async function listIndexedSessionFiles(rootDir: string): Promise<IndexedKiroSessionFile[]> {
  const items: IndexedKiroSessionFile[] = []
  try {
    const projectDirs = await readdir(rootDir, { withFileTypes: true })
    for (const pDir of projectDirs) {
      if (!pDir.isDirectory()) {
        continue
      }
      const pPath = join(rootDir, pDir.name)
      const sessDirs = await readdir(pPath, { withFileTypes: true }).catch(() => [])
      for (const sDir of sessDirs) {
        if (!sDir.isDirectory()) {
          continue
        }
        const filePath = join(pPath, sDir.name, 'messages.jsonl')
        const st = await stat(filePath).catch(() => null)
        if (!st?.isFile()) {
          continue
        }
        let cached = sessionIndexCache.get(filePath)
        if (!cached || cached.mtimeMs !== st.mtimeMs) {
          const raw = await readFile(filePath, 'utf8').catch(() => '')
          cached = {
            filePath,
            sessionId: sDir.name,
            mtimeMs: st.mtimeMs,
            taskIds: scanUserTaskIds(raw)
          }
          sessionIndexCache.set(filePath, cached)
        }
        items.push(cached)
      }
    }
  } catch {
    return []
  }
  return items
}

export async function resolveSessionFileForTask(
  targetTaskId: string,
  rootDir = KIRO_SESSIONS_ROOT
): Promise<{ filePath: string; sessionId: string } | null> {
  const indexed = await listIndexedSessionFiles(rootDir)
  const matches = indexed.filter((item) => item.taskIds.includes(targetTaskId))
  if (matches.length === 0) {
    return null
  }
  matches.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return { filePath: matches[0].filePath, sessionId: matches[0].sessionId }
}

export async function isSessionOwnedByOtherTask(
  sessionId: string | null | undefined,
  targetTaskId: string | null | undefined,
  rootDir = KIRO_SESSIONS_ROOT
): Promise<boolean> {
  const cleanSid = sessionId?.trim() || ''
  const cleanTid = targetTaskId?.trim() || ''
  if (!cleanSid || !cleanTid) {
    return false
  }
  const indexed = await listIndexedSessionFiles(rootDir)
  const match = indexed.find((item) => item.sessionId === cleanSid)
  if (!match || match.taskIds.length === 0) {
    return false
  }
  return !match.taskIds.includes(cleanTid)
}

export function fmtLocalTime(iso: unknown): string {
  if (typeof iso !== 'string' || !iso.trim()) {
    return ''
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return iso.slice(11, 19)
  }
  return d.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

export function extractHumanPrompt(rawContent: string): string {
  const cleaned = rawContent
    .replace(/^\[LIVE STEERING[^\]]*\]\s*/i, '')
    .replace(/（team送达标记[^）]*）/g, '')
    .replace(/\(team送达标记[^)]*\)/g, '')
    .trim()
  if (/^You have \d+ orchestration messages?\./i.test(cleaned)) {
    return '【队友执行汇报 · 自动唤醒钢铁侠总控】'
  }
  const initialMatch = /##\s*本次用户输入\s*\n+([\s\S]*?)(?:\n+重要：|\n+##\s|$)/.exec(cleaned)
  if (initialMatch?.[1]?.trim()) {
    return initialMatch[1].trim()
  }
  const followMatch =
    /用户跟进：\s*\n+([\s\S]*?)(?:\n+活交接已更新：|\n+当前额度与换人建议|$)/.exec(cleaned)
  if (followMatch?.[1]?.trim()) {
    return followMatch[1].trim()
  }
  return cleaned.length > 600 ? `${cleaned.slice(0, 600)}…` : cleaned
}

export function classifyKiroTool(toolName: string, desc: string): string {
  const name = toolName.toLowerCase()
  const lowerDesc = desc.toLowerCase()
  if (
    name.includes('read') ||
    name.includes('glob') ||
    name.includes('grep') ||
    name.includes('search')
  ) {
    return '读取探索'
  }
  if (name.includes('write') || name.includes('edit') || name.includes('patch')) {
    return '写入文档'
  }
  return /test|pytest|vitest/.test(lowerDesc) ? '运行测试' : '执行命令'
}

export function firstSentence(text: string, maxLen = 88): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > maxLen ? `${line.slice(0, maxLen)}…` : line
}

export function extractTurnCredits(payload: Record<string, unknown>): number | null {
  if (Array.isArray(payload.promptTurnSummaries)) {
    let sum = 0
    let hasNum = false
    for (const row of payload.promptTurnSummaries) {
      if (
        row &&
        typeof row === 'object' &&
        typeof (row as { usage?: unknown }).usage === 'number'
      ) {
        sum += (row as { usage: number }).usage
        hasNum = true
      }
    }
    if (hasNum) {
      return sum
    }
  }
  if (typeof payload.totalCredits === 'number') {
    return payload.totalCredits
  }
  return typeof payload.credits === 'number' ? payload.credits : null
}
