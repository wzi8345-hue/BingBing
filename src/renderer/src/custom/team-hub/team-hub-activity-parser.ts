import type {
  TeamHubAgentId,
  TeamHubAgentOutputItem,
  TeamHubWorkerCard
} from '../../../../shared/custom/team-hub/team-hub-types'

export type AgentActivityKind = 'thought' | 'tool' | 'finding' | 'report' | 'error'

export type AgentActivityStep = {
  id: string
  kind: AgentActivityKind
  badge: string
  status: 'done' | 'running' | 'error'
  title: string
  detail?: string
  duration?: string
}

export type ParsedAgentActivity = {
  modelLabel: string
  elapsedLabel: string | null
  contextLabel: string | null
  costLabel: string | null
  branchLabel: string | null
  stepCount: number
  toolCount: number
  thoughtCount: number
  steps: AgentActivityStep[]
  latestConclusion: string
  latestStepLine: string
}

const DEFAULT_MODELS: Record<TeamHubAgentId, string> = {
  kiro: 'claude-opus-5.5',
  antigravity: 'Gemini 4 Neon',
  codex: 'Codex Worker',
  cursor: 'Cursor Review'
}

function classifyToolBadge(text: string): string {
  const lower = text.toLowerCase()
  if (/test|pytest|vitest/.test(lower)) {
    return '运行测试'
  }
  if (/read|explore|locate|find|identify|check|compare/.test(lower)) {
    return '探索代码'
  }
  if (/edit|write|update|record|save/.test(lower)) {
    return '写入更新'
  }
  if (/start|plan stage|orchestration/.test(lower)) {
    return '编排调度'
  }
  return '执行命令'
}

function isTerminalChromeLine(trimmed: string): boolean {
  return (
    /^[─━═\-_]{5,}$/.test(trimmed) ||
    trimmed.startsWith('Trust All Tools active') ||
    trimmed.startsWith('…(前面已截断)') ||
    trimmed.startsWith('› ask a question') ||
    trimmed.startsWith('›  ask a question') ||
    trimmed.startsWith('→ Add a follow-up') ||
    trimmed.startsWith('? for shortcuts') ||
    trimmed.startsWith('Tip: Cursor CLI') ||
    trimmed.startsWith('└ Tip:') ||
    trimmed === '+ Show details' ||
    trimmed === '>' ||
    /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷]\s+Running command/i.test(trimmed) ||
    /^•\s*Working\s*\(/i.test(trimmed) ||
    trimmed === '--- 信件 ---' ||
    /^\([a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+\)$/.test(trimmed) ||
    trimmed.startsWith('~/orca/workspaces/')
  )
}

function summarizeFirstLine(text: string, maxLen = 82): string {
  const first = text.split('\n')[0]?.trim() || ''
  return first.length > maxLen ? `${first.slice(0, maxLen)}…` : first
}

export function parseAgentActivity(params: {
  agentId: TeamHubAgentId
  output: TeamHubAgentOutputItem | undefined
  worker: TeamHubWorkerCard | undefined
  rawTranscript: string
  quotaText: string
  coordinatorBranch?: string | null
}): ParsedAgentActivity {
  const { agentId, output, worker, rawTranscript, quotaText, coordinatorBranch } = params
  const liveScreen = output?.liveScreen || ''
  const combinedSource =
    output?.live && liveScreen && !rawTranscript.includes(liveScreen.slice(-160))
      ? `${rawTranscript}\n${liveScreen}`
      : rawTranscript || liveScreen

  let detectedModel = output?.usage?.model
    ? `${output.usage.model}${output.usage.effort ? ` · ${output.usage.effort}` : ''}`
    : ''
  let detectedContext =
    typeof output?.usage?.contextPercent === 'number'
      ? `上下文 ${Math.round(output.usage.contextPercent)}%`
      : null
  let detectedElapsed: string | null = null
  let detectedTurnCredits: string | null =
    typeof output?.usage?.lastTurn === 'number'
      ? `本轮 ${output.usage.lastTurn.toFixed(2)} cr`
      : typeof output?.usage?.sessionTotal === 'number'
        ? `会话 ${output.usage.sessionTotal.toFixed(1)} cr`
        : null

  const steps: AgentActivityStep[] = []
  let proseBuffer: string[] = []
  let thoughtBuffer: string[] = []
  let pendingThoughtDur: string | undefined
  let pendingThoughtRunning = false

  const pushStep = (
    kind: AgentActivityKind,
    badge: string,
    title: string,
    opts?: { status?: 'done' | 'running' | 'error'; detail?: string; duration?: string }
  ): void => {
    steps.push({
      id: `${kind}-${steps.length}`,
      kind,
      badge,
      status: opts?.status ?? 'done',
      title,
      detail: opts?.detail,
      duration: opts?.duration
    })
  }

  const flushProse = (): void => {
    const joined = proseBuffer.join('\n').trim()
    proseBuffer = []
    if (
      !joined ||
      joined.length < 6 ||
      joined.startsWith('当前任务暂无') ||
      joined.startsWith('当前任务还没有')
    ) {
      return
    }
    pushStep('finding', '阶段产出', summarizeFirstLine(joined, 84), { detail: joined })
  }

  const flushThought = (): void => {
    const joined = thoughtBuffer.join(' ').replace(/\s+/g, ' ').trim()
    thoughtBuffer = []
    if (joined) {
      pushStep('thought', '思考分析', summarizeFirstLine(joined, 86), {
        status: pendingThoughtRunning ? 'running' : 'done',
        detail: joined,
        duration: pendingThoughtDur
      })
    }
    pendingThoughtDur = undefined
    pendingThoughtRunning = false
  }

  for (const rawLine of combinedSource.split('\n')) {
    const trimmed = rawLine.trim()
    const workingMatch = /Kiro is working\s*·\s*([^·\n]+)/i.exec(trimmed)
    if (workingMatch) {
      detectedElapsed = `运行中 ${workingMatch[1].trim()}`
      continue
    }
    const creditsMatch = /Credits:\s*turn\s*([0-9.]+).*?\|\s*Time:\s*([^\n]+)/i.exec(trimmed)
    if (creditsMatch) {
      detectedTurnCredits = `本轮 ${creditsMatch[1]} cr`
      detectedElapsed = creditsMatch[2].trim()
      continue
    }
    const kiroFooter =
      /^Default\s*·\s*([^\s·]+)\s*·.*?·\s*(low|medium|high|xhigh)\s*·\s*[◔◑◕●○]?\s*([0-9]+%)/i.exec(
        trimmed
      )
    if (kiroFooter) {
      detectedModel ||= `${kiroFooter[1]} · ${kiroFooter[2]}`
      detectedContext ||= `上下文 ${kiroFooter[3]}`
      continue
    }
    const cursorFooter =
      /^([A-Za-z0-9 ._-]+?)\s*·\s*([0-9.]+%)\s*·\s*([0-9]+\s+files?\s+edited)/i.exec(trimmed)
    if (cursorFooter) {
      detectedModel = cursorFooter[1].trim()
      detectedContext = `${cursorFooter[2]} · ${cursorFooter[3]}`
      continue
    }
    if (/^\[[0-9:]+\]\s*——\s*回合(开始|结束).*——$/.test(trimmed) || isTerminalChromeLine(trimmed)) {
      continue
    }
    if (!trimmed) {
      if (thoughtBuffer.length > 0) {
        flushThought()
      }
      continue
    }

    const kiroThought = /^[•○]\s*Thought for\s+([^.…(]+?)(?:\.{2,}|$)/i.exec(trimmed)
    if (kiroThought && !trimmed.includes('(')) {
      flushProse()
      flushThought()
      pendingThoughtDur = kiroThought[1].trim()
      continue
    }
    if (trimmed.startsWith('ᗧ Thinking')) {
      flushProse()
      flushThought()
      pendingThoughtRunning = true
      continue
    }
    if (trimmed.startsWith('╰ ') || (thoughtBuffer.length > 0 && rawLine.startsWith('      '))) {
      flushProse()
      thoughtBuffer.push(trimmed.replace(/^╰\s*/, ''))
      continue
    }
    if (thoughtBuffer.length > 0) {
      flushThought()
    }

    const agyThought = /^[○•]\s*Thought for\s+([^(]+)\((.+)\)\s*$/i.exec(trimmed)
    if (agyThought) {
      flushProse()
      pushStep('thought', '思考推理', summarizeFirstLine(agyThought[2], 84), {
        detail: agyThought[2].trim(),
        duration: agyThought[1].trim()
      })
      continue
    }

    const kiroRun =
      /^[✓✔]\s*(run|read|edit|bash|tool)\s+(.+?)(?:\s{2,}([0-9.]+s|[0-9]+m\s*[0-9]*s))?$/i.exec(
        trimmed
      )
    if (kiroRun) {
      flushProse()
      const title = kiroRun[2].trim()
      pushStep('tool', classifyToolBadge(`${kiroRun[1]} ${title}`), title, {
        duration: kiroRun[3]?.trim()
      })
      continue
    }

    const kiroRollup =
      /^▸\s*([0-9]+\s+steps?\s*·\s*.+?)(?:\s{2,}([0-9.]+s|[0-9]+m\s*[0-9]*s))?$/i.exec(trimmed)
    if (kiroRollup) {
      flushProse()
      const title = kiroRollup[1].trim()
      pushStep('tool', classifyToolBadge(title), title, { duration: kiroRollup[2]?.trim() })
      continue
    }

    const agyTool = /^●\s*(Ran|Explored|Edited|Read|Searched)\b(.*)$/i.exec(trimmed)
    if (agyTool) {
      flushProse()
      const fullTitle = `${agyTool[1]}${agyTool[2]}`.replace(/\(ctrl\+o to expand\)/gi, '').trim()
      pushStep('tool', classifyToolBadge(fullTitle), fullTitle)
      continue
    }

    if (/^[•!]?\s*Error:/i.test(trimmed) || /is not available\. Please select/i.test(trimmed)) {
      flushProse()
      pushStep('error', '异常提示', trimmed.replace(/^[•!]\s*/, ''), { status: 'error' })
      continue
    }

    proseBuffer.push(trimmed)
  }

  flushThought()
  flushProse()

  if (worker?.lastMail?.body) {
    const mailBody = worker.lastMail.body.trim()
    if (!steps.some((s) => s.detail && s.detail.includes(mailBody.slice(0, 60)))) {
      pushStep(
        'report',
        '汇报回执',
        worker.lastMail.subject || `${worker.lastMail.type || 'worker_done'} 阶段交付`,
        { detail: mailBody, duration: worker.lastMail.at }
      )
    }
  }

  const latestFinding = steps.findLast((s) => s.kind === 'finding' || s.kind === 'report')
  const latestAnyStep = steps.at(-1)
  const rawBranch = worker?.branch || (agentId === 'kiro' ? coordinatorBranch : null) || null

  const mailBody = worker?.lastMail?.body?.trim() || ''

  return {
    modelLabel: detectedModel || DEFAULT_MODELS[agentId],
    elapsedLabel: detectedElapsed,
    contextLabel: detectedContext,
    costLabel: detectedTurnCredits || (quotaText !== '待采集' ? quotaText : null),
    branchLabel: rawBranch ? rawBranch.replace(/^refs\/heads\//, '') : null,
    stepCount: steps.length,
    toolCount: steps.filter((s) => s.kind === 'tool').length,
    thoughtCount: steps.filter((s) => s.kind === 'thought').length,
    steps,
    latestConclusion:
      (agentId !== 'kiro' && mailBody) ||
      latestFinding?.detail ||
      mailBody ||
      latestAnyStep?.detail ||
      latestAnyStep?.title ||
      '',
    latestStepLine: latestAnyStep ? `[${latestAnyStep.badge}] ${latestAnyStep.title}` : ''
  }
}
