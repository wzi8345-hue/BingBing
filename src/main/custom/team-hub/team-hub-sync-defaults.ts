import { homedir } from 'node:os'
import { join } from 'node:path'
import type {
  TeamHubFrameworkSyncLiveState,
  TeamHubFrameworkSyncPreset
} from '../../../shared/custom/team-hub/team-hub-types'

const PROJECTS_ROOT = join(homedir(), 'projects')

export const DEFAULT_SOURCE_REPO = join(PROJECTS_ROOT, 'my-app')
export const DEFAULT_LOCAL_DEV_TARGET = join(PROJECTS_ROOT, 'my-app-dev')
export const DEFAULT_SECONDARY_TARGET = join(PROJECTS_ROOT, 'my-app-ts')

export function buildDefaultFrameworkSyncPresets(): TeamHubFrameworkSyncPreset[] {
  return [
    {
      id: 'local-dev',
      kind: 'framework-sync',
      name: '本地 dev 同步',
      subtitle: '示例：将主仓 (main) 最新改动同步至本地开发分支副本（请按实际路径修改）',
      badge: '模板 · dev',
      accent: 'kiro',
      shortNamePrefix: 'sync-local-dev',
      projectPath: DEFAULT_SOURCE_REPO,
      sourceRepoPath: DEFAULT_SOURCE_REPO,
      sourceBranch: 'main',
      targetRepoPath: DEFAULT_LOCAL_DEV_TARGET,
      targetBranch: 'dev',
      lastSyncedSourceSha: null,
      lastTriggeredAt: null,
      lastTaskId: null,
      scopeSummary: [
        '保留目标分支的部署底座与环境配置，仅对齐核心业务模块改动',
        '源仓库严格只读，所有修改直接落入目标仓库目录；未经确认不执行 git push'
      ],
      verifyCommands: ['cd <TARGET> && pnpm test', 'cd <TARGET> && pnpm lint'],
      extraRules:
        '完成后建议在目标分支提交信息中注明 `align local-dev with main <最新短SHA>`，便于后续自动识别同步基线。可在 ~/.orca/team-sync-presets.json 或界面中随时修改路径。',
      builtIn: true
    },
    {
      id: 'ts-port',
      kind: 'framework-sync',
      name: 'TS 镜像同步',
      subtitle: '示例：将主仓 (main) 逻辑移植对齐到 TypeScript 目标工作树（请按实际路径修改）',
      badge: '模板 · TS',
      accent: 'antigravity',
      shortNamePrefix: 'sync-ts-port',
      projectPath: DEFAULT_SOURCE_REPO,
      sourceRepoPath: DEFAULT_SOURCE_REPO,
      sourceBranch: 'main',
      targetRepoPath: DEFAULT_SECONDARY_TARGET,
      targetBranch: 'ts-port',
      lastSyncedSourceSha: null,
      lastTriggeredAt: null,
      lastTaskId: null,
      scopeSummary: [
        '对比 main 自上次对齐基线至最新 HEAD 的改动，逐项移植到目标仓库对应模块',
        '源仓库严格只读，所有修改必须直接落入目标 worktree 目录；未经确认不执行 git push'
      ],
      verifyCommands: ['cd <TARGET> && npx tsc --noEmit', 'cd <TARGET> && pnpm test'],
      extraRules:
        '完成门禁并在本地提交时请在 commit message 中包含 `align ts-port with main <最新短SHA>`，以便后续自动检测同步差距。',
      builtIn: true
    }
  ]
}

export function extractSyncedMainShaFromSubjects(subjects: string[]): string | null {
  const patterns = [
    /align\s+[\w.-]+\s+with\s+main\s+([0-9a-f]{7,40})\b/i,
    /sync(?:\s+[\w.-]+)?\s+(?:with|to|from)\s+main\s+([0-9a-f]{7,40})\b/i,
    /\bmain[@\s]+([0-9a-f]{7,40})\b/i
  ]
  for (const subject of subjects) {
    for (const pattern of patterns) {
      const match = pattern.exec(subject)
      if (match?.[1]) {
        return match[1].toLowerCase()
      }
    }
  }
  return null
}

function expandTargetTokens(text: string, targetRepoPath: string): string {
  return text.replace(/<TARGET>/g, targetRepoPath)
}

export function buildFrameworkSyncPrompt(
  preset: TeamHubFrameworkSyncPreset,
  live: TeamHubFrameworkSyncLiveState,
  extraNote?: string
): string {
  if (preset.kind === 'custom-sop') {
    const body = (preset.promptTemplate || '').trim() || preset.subtitle
    const sopLines = [
      `【固定 SOP 任务：${preset.name}】`,
      `- 目标项目目录：\`${preset.projectPath || preset.sourceRepoPath}\``,
      '',
      body
    ]
    if (preset.scopeSummary.length > 0) {
      sopLines.push('', '## 执行要点', ...preset.scopeSummary.map((s) => `- ${s}`))
    }
    if (preset.verifyCommands.length > 0) {
      sopLines.push('', '## 验证要求', ...preset.verifyCommands.map((c) => `- \`${c}\``))
    }
    if (preset.extraRules.trim()) {
      sopLines.push('', '## 附加约束', preset.extraRules.trim())
    }
    if (extraNote?.trim()) {
      sopLines.push('', '## 本次补充说明', extraNote.trim())
    }
    return sopLines.join('\n')
  }

  const sourceRef = `${preset.sourceBranch}${live.sourceHeadSha ? ` @ ${live.sourceHeadSha}` : ''}`
  const targetRef = `${live.targetBranchActual || preset.targetBranch}${
    live.targetHeadSha ? ` @ ${live.targetHeadSha}` : ''
  }`
  const lines: string[] = [
    `【固定框架同步任务：${preset.name}】`,
    `${preset.subtitle}`,
    '',
    '## 1. 本地仓库精确地址（已核实，严禁写错目录）',
    `- **源基准仓（严格只读，禁止修改）**：\`${preset.sourceRepoPath}\`（分支：\`${sourceRef}\`）`,
    `- **目标仓库（所有修改必须直接落入此本地真实目录）**：\`${preset.targetRepoPath}\`（期望分支：\`${preset.targetBranch}\`，当前状态：\`${targetRef}\`${
      live.targetDirtyCount > 0 ? `，含 ${live.targetDirtyCount} 处未提交改动` : '，工作区干净'
    }）`,
    '- **路径纪律**：切勿在源仓库修改业务代码，也不要只改在 Orca 临时 worktree 里而未落入上述目标目录。',
    ''
  ]

  if (live.detectedBaselineSha) {
    const gapText =
      typeof live.pendingSourceCount === 'number'
        ? `当前落后 \`${preset.sourceBranch}\` 共 **${live.pendingSourceCount}** 个提交（\`${live.detectedBaselineSha}..${live.sourceHeadSha || preset.sourceBranch}\`）`
        : `参考基线：\`${live.detectedBaselineSha}\``
    lines.push('## 2. 本次待同步提交范围', `- ${gapText}`)
    if (live.pendingSourceCommits.length > 0) {
      for (const c of live.pendingSourceCommits) {
        lines.push(`  - \`${c.sha}\` (${c.date}) ${c.subject}`)
      }
      if (
        typeof live.pendingSourceCount === 'number' &&
        live.pendingSourceCount > live.pendingSourceCommits.length
      ) {
        lines.push(
          `  - … 其余 ${live.pendingSourceCount - live.pendingSourceCommits.length} 个提交请用 \`git -C "${preset.sourceRepoPath}" log --oneline ${live.detectedBaselineSha}..${preset.sourceBranch}\` 完整核对`
        )
      }
    }
    lines.push('')
  } else {
    lines.push(
      '## 2. 本次待同步范围',
      `- 请先对比源仓 \`${preset.sourceRepoPath}\`（\`${sourceRef}\`）与目标仓 \`${preset.targetRepoPath}\`（\`${targetRef}\`）当前差异并列出待同步清单。`,
      ''
    )
  }

  lines.push('## 3. 同步边界与硬性约束')
  for (const item of preset.scopeSummary) {
    lines.push(`- ${expandTargetTokens(item, preset.targetRepoPath)}`)
  }
  if (preset.extraRules.trim()) {
    lines.push(`- ${expandTargetTokens(preset.extraRules.trim(), preset.targetRepoPath)}`)
  }

  lines.push('', '## 4. 必须执行的验证门禁')
  for (const cmd of preset.verifyCommands) {
    lines.push(`- \`${expandTargetTokens(cmd, preset.targetRepoPath)}\``)
  }

  const trimmedExtra = (extraNote || '').trim()
  if (trimmedExtra) {
    lines.push('', '## 5. 本次补充说明', trimmedExtra)
  }

  lines.push(
    '',
    '## 交付要求',
    '- 完成后汇报：逐项同步文件清单、测试与类型检查实测结果、是否涉及额外人工决策（如是否需要推送远端或更新对接文档）。'
  )

  return lines.join('\n')
}
