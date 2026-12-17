import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type {
  TeamHubBoardSnapshot,
  TeamHubConversationTurn,
  TeamHubPlanBundle,
  TeamHubPlanDocument
} from '../../../shared/custom/team-hub/team-hub-types'

const ORCA_HOME = join(homedir(), '.orca')
const TEAM_PLANS_DIR = join(ORCA_HOME, 'plans')
const TEAM_TASKS_DIR = join(ORCA_HOME, 'tasks')
const TEAM_QUEUE_FILE = join(ORCA_HOME, 'team-queue.json')

export async function readQueueItems(): Promise<TeamHubBoardSnapshot['queueItems']> {
  try {
    const raw = await readFile(TEAM_QUEUE_FILE, 'utf8')
    const parsed = JSON.parse(raw) as {
      items?: {
        id?: string
        title?: string
        prompt?: string
        repo?: string
        branch?: string
        status?: string
      }[]
    }
    const items = Array.isArray(parsed.items) ? parsed.items : []
    return items.slice(0, 12).map((item, idx) => ({
      id: String(item.id || `queue-${idx + 1}`),
      title: String(item.title || item.prompt || `排队任务 #${idx + 1}`).slice(0, 80),
      repo: item.repo ? basename(item.repo) : undefined,
      branch: item.branch,
      status: item.status || 'queued'
    }))
  } catch {
    return []
  }
}

export async function readTaskShortNames(): Promise<Record<string, string>> {
  const names: Record<string, string> = {}
  try {
    const files = await readdir(TEAM_TASKS_DIR)
    await Promise.all(
      files
        .filter((f) => f.endsWith('.json'))
        .slice(0, 40)
        .map(async (f) => {
          try {
            const raw = JSON.parse(await readFile(join(TEAM_TASKS_DIR, f), 'utf8')) as {
              taskId?: string
              name?: string
            }
            const tid = String(raw.taskId || f.slice(0, -'.json'.length))
            const shortName = String(raw.name || '').trim()
            if (tid && shortName) {
              names[tid] = shortName
            }
          } catch {
            // ignore malformed task record
          }
        })
    )
  } catch {
    // ignore missing tasks dir
  }
  return names
}

async function readTruncatedText(filePath: string, maxChars = 18000): Promise<string | null> {
  try {
    const content = await readFile(filePath, 'utf8')
    return content.length > maxChars ? `${content.slice(0, maxChars)}\n\n... (已截断显示)` : content
  } catch {
    return null
  }
}

function parseConversationMarkdown(raw: string | null): TeamHubConversationTurn[] {
  if (!raw) {
    return []
  }
  const turns: TeamHubConversationTurn[] = []
  const sections = raw.split(/^###\s+/m).filter((chunk) => chunk.trim().length > 0)
  for (const section of sections) {
    const newlineIdx = section.indexOf('\n')
    if (newlineIdx <= 0) {
      continue
    }
    const timestamp = section.slice(0, newlineIdx).trim()
    const text = section.slice(newlineIdx + 1).trim()
    if (text) {
      turns.push({ timestamp, text })
    }
  }
  return turns
}

function classifyPlanDocTag(fileName: string): string {
  if (fileName.includes('-diagnosis')) {
    return '问题诊断报告'
  }
  if (fileName.includes('-review')) {
    return '审查结论报告'
  }
  if (fileName.endsWith('.diff')) {
    return '工作区差异快照'
  }
  if (fileName.endsWith('-handoff.md')) {
    return '活交接总账'
  }
  if (fileName.endsWith('-conversation.md')) {
    return '你与主控对话'
  }
  if (fileName.endsWith('-structure.md')) {
    return '代码结构摘要'
  }
  if (fileName.endsWith('-kiro-plan-check.md')) {
    return '主控核对记录'
  }
  if (fileName.includes('-plan')) {
    return '确认版方案全文'
  }
  if (fileName.includes('-spec-')) {
    return '阶段派发规格书'
  }
  return '阶段产出文档'
}

export async function getTeamHubPlanBundle(taskId: string): Promise<TeamHubPlanBundle> {
  const safeId = taskId.replace(/[^a-zA-Z0-9_-]/g, '')
  const result: TeamHubPlanBundle = {
    taskId: safeId,
    handoffPath: null,
    handoffContent: null,
    structurePath: null,
    structureContent: null,
    planCheckPath: null,
    planCheckContent: null,
    conversationTurns: [],
    documents: [],
    relatedFiles: []
  }
  if (!safeId) {
    return result
  }
  try {
    const files = await readdir(TEAM_PLANS_DIR)
    const related = files
      .filter((f) => f.includes(safeId) && (f.endsWith('.md') || f.endsWith('.diff')))
      .sort()
    result.relatedFiles = related

    const diagnosisFiles = related.filter((f) => f.includes('-diagnosis') || f.includes('-review'))
    const handoffFile = related.find((f) => f.endsWith('-handoff.md'))
    const planFile = related.find(
      (f) => f.endsWith('-plan.md') || (f.includes('-plan') && !f.endsWith('-kiro-plan-check.md'))
    )
    const structureFile = related.find((f) => f.endsWith('-structure.md'))
    const checkFile = related.find((f) => f.endsWith('-kiro-plan-check.md'))
    const convFile = related.find((f) => f.endsWith('-conversation.md'))
    const diffFiles = related.filter((f) => f.endsWith('.diff'))
    const otherDocs = related.filter(
      (f) =>
        f.endsWith('.md') &&
        !f.includes('-spec-') &&
        !diagnosisFiles.includes(f) &&
        f !== handoffFile &&
        f !== planFile &&
        f !== structureFile &&
        f !== checkFile &&
        f !== convFile
    )
    const latestSpecs = related.filter((f) => f.includes('-spec-')).slice(-2)

    const prioritized = Array.from(
      new Set(
        [
          ...diagnosisFiles,
          planFile,
          handoffFile,
          checkFile,
          structureFile,
          ...otherDocs,
          convFile,
          ...diffFiles,
          ...latestSpecs
        ].filter((f): f is string => Boolean(f))
      )
    )

    const docs: TeamHubPlanDocument[] = []
    for (const fileName of prioritized) {
      const fullPath = join(TEAM_PLANS_DIR, fileName)
      const content = await readTruncatedText(fullPath)
      if (content) {
        docs.push({
          name: fileName,
          tag: classifyPlanDocTag(fileName),
          path: fullPath,
          content
        })
      }
    }
    result.documents = docs

    const findDoc = (name?: string) => (name ? docs.find((d) => d.name === name) : undefined)
    const handoffDoc = findDoc(handoffFile) ?? findDoc(planFile)
    if (handoffDoc) {
      result.handoffPath = handoffDoc.path
      result.handoffContent = handoffDoc.content
    }
    const structureDoc = findDoc(structureFile)
    if (structureDoc) {
      result.structurePath = structureDoc.path
      result.structureContent = structureDoc.content
    }
    const checkDoc = findDoc(checkFile)
    if (checkDoc) {
      result.planCheckPath = checkDoc.path
      result.planCheckContent = checkDoc.content
    }
    if (convFile) {
      const convRaw = await readTruncatedText(join(TEAM_PLANS_DIR, convFile), 32000)
      result.conversationTurns = parseConversationMarkdown(convRaw)
    }
  } catch {
    // ignore
  }
  return result
}
