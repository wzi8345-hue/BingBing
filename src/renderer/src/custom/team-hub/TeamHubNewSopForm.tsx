import React, { useState } from 'react'
import { FolderOpen, Loader2, Plus, Sparkles, X } from 'lucide-react'
import type {
  TeamHubCreateSyncPresetInput,
  TeamHubPresetKind
} from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubNewSopFormProps = {
  saving: boolean
  onPickDirectory: (defaultPath?: string) => Promise<string | null>
  onCreate: (input: TeamHubCreateSyncPresetInput) => Promise<boolean>
  onCancel: () => void
}

const STARTERS: { label: string; preset: TeamHubCreateSyncPresetInput }[] = [
  {
    label: '每日回归评测',
    preset: {
      kind: 'custom-sop',
      name: '每日回归评测',
      subtitle: '在目标项目上运行核心基准测试并生成结论摘要',
      badge: '评测 SOP',
      accent: 'codex',
      projectPath: '',
      promptTemplate:
        '请检查当前项目最新 main 提交，运行核心回归测试与基线对比，输出通过率、关键耗时与退化项清单。',
      verifyCommands: ['确认 0 报错并输出对比 Markdown 摘要']
    }
  },
  {
    label: '跨仓同步示例',
    preset: {
      kind: 'framework-sync',
      name: '跨仓同步示例',
      subtitle: '将源仓库分支改动按范围同步至目标仓库分支',
      badge: '双仓 · 同步',
      accent: 'cursor',
      projectPath: '',
      sourceRepoPath: '',
      sourceBranch: 'main',
      targetRepoPath: '',
      targetBranch: 'dev',
      scopeSummary: [
        '仅同步约定的核心模块改动，保留目标仓库的部署与鉴权配置',
        '严禁修改源仓库；未经确认不执行 git push'
      ]
    }
  }
]

export function TeamHubNewSopForm({
  saving,
  onPickDirectory,
  onCreate,
  onCancel
}: TeamHubNewSopFormProps): React.JSX.Element {
  const [kind, setKind] = useState<TeamHubPresetKind>('custom-sop')
  const [name, setName] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [badge, setBadge] = useState('自定义 SOP')
  const [projectPath, setProjectPath] = useState('')
  const [sourceBranch, setSourceBranch] = useState('main')
  const [targetRepoPath, setTargetRepoPath] = useState('')
  const [targetBranch, setTargetBranch] = useState('main')
  const [promptTemplate, setPromptTemplate] = useState('')
  const [verifyText, setVerifyText] = useState('')

  const applyStarter = (tpl: TeamHubCreateSyncPresetInput): void => {
    setKind(tpl.kind)
    setName(tpl.name)
    setSubtitle(tpl.subtitle || '')
    setBadge(tpl.badge || '自定义 SOP')
    setProjectPath(tpl.sourceRepoPath || tpl.projectPath)
    setSourceBranch(tpl.sourceBranch || 'main')
    setTargetRepoPath(tpl.targetRepoPath || '')
    setTargetBranch(tpl.targetBranch || 'main')
    setPromptTemplate(tpl.promptTemplate || '')
    setVerifyText((tpl.verifyCommands || []).join('\n'))
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!name.trim() || !projectPath.trim()) {
      return
    }
    const ok = await onCreate({
      kind,
      name: name.trim(),
      subtitle: subtitle.trim(),
      badge: badge.trim() || (kind === 'framework-sync' ? '框架同步' : '自定义 SOP'),
      projectPath: projectPath.trim(),
      sourceRepoPath: projectPath.trim(),
      sourceBranch: sourceBranch.trim() || 'main',
      targetRepoPath: kind === 'framework-sync' ? targetRepoPath.trim() : projectPath.trim(),
      targetBranch: targetBranch.trim() || 'main',
      promptTemplate: promptTemplate.trim(),
      verifyCommands: verifyText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    })
    if (ok) {
      onCancel()
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mb-4 flex flex-col gap-3 rounded-xl border p-4 text-xs"
      style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-kiro)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold">
          <Sparkles className="size-3.5" style={{ color: 'var(--th-kiro)' }} />
          <span>新建自定义固定任务 / SOP</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {STARTERS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => applyStarter(s.preset)}
              className="th-btn-tool !h-6 !px-2 !text-[10.5px]"
            >
              套用：{s.label}
            </button>
          ))}
          <button type="button" onClick={onCancel} className="th-btn-tool !h-6 !px-1.5">
            <X className="size-3" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            类型
          </span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as TeamHubPresetKind)}
            className="rounded-md border px-2 py-1.5 text-xs focus:outline-none"
            style={{
              background: 'var(--th-bg-elevated)',
              borderColor: 'var(--th-border-default)',
              color: 'var(--th-text-primary)'
            }}
          >
            <option value="custom-sop">单仓固定 SOP（评测/巡检/周报）</option>
            <option value="framework-sync">双仓同步（源 → 目标 Git 对比）</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            任务名称
          </span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="如：每日回归评测 / 跨仓同步"
            className="rounded-md border bg-transparent px-2 py-1.5 focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            标签
          </span>
          <input
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            className="rounded-md border bg-transparent px-2 py-1.5 focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            {kind === 'framework-sync' ? '源仓库路径（只读）' : '目标项目路径'}
          </span>
          <div className="flex gap-1.5">
            <input
              required
              value={projectPath}
              onChange={(e) => setProjectPath(e.target.value)}
              className="th-mono flex-1 rounded-md border bg-transparent px-2 py-1.5 text-[11px] focus:outline-none"
              style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
            />
            <button
              type="button"
              onClick={async () => {
                const picked = await onPickDirectory(projectPath)
                if (picked) {
                  setProjectPath(picked)
                }
              }}
              className="th-btn-tool !h-8 !px-2"
            >
              <FolderOpen className="size-3.5" />
            </button>
          </div>
        </div>

        {kind === 'framework-sync' ? (
          <div className="flex flex-col gap-1">
            <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              目标仓库路径（落盘）
            </span>
            <div className="flex gap-1.5">
              <input
                required
                value={targetRepoPath}
                onChange={(e) => setTargetRepoPath(e.target.value)}
                placeholder="/path/to/target-repo"
                className="th-mono flex-1 rounded-md border bg-transparent px-2 py-1.5 text-[11px] focus:outline-none"
                style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
              />
              <button
                type="button"
                onClick={async () => {
                  const picked = await onPickDirectory(targetRepoPath || projectPath)
                  if (picked) {
                    setTargetRepoPath(picked)
                  }
                }}
                className="th-btn-tool !h-8 !px-2"
              >
                <FolderOpen className="size-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <label className="flex flex-col gap-1">
            <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              一句话说明
            </span>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="简述该固定 SOP 的用途..."
              className="rounded-md border bg-transparent px-2 py-1.5 focus:outline-none"
              style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
            />
          </label>
        )}
      </div>

      {kind === 'framework-sync' ? (
        <div className="grid grid-cols-2 gap-2.5">
          <input
            value={sourceBranch}
            onChange={(e) => setSourceBranch(e.target.value)}
            placeholder="源分支（如 main）"
            className="th-mono rounded-md border bg-transparent px-2 py-1 text-[11px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
          <input
            value={targetBranch}
            onChange={(e) => setTargetBranch(e.target.value)}
            placeholder="目标分支（如 dev）"
            className="th-mono rounded-md border bg-transparent px-2 py-1 text-[11px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </div>
      ) : (
        <textarea
          rows={3}
          value={promptTemplate}
          onChange={(e) => setPromptTemplate(e.target.value)}
          placeholder="填写每次点击该固定任务时发给 Kiro 的完整 SOP 指令..."
          className="scrollbar-sleek rounded-md border bg-transparent px-2.5 py-1.5 text-xs focus:outline-none"
          style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
        />
      )}

      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className="th-btn-tool !h-7 !px-3">
          取消
        </button>
        <button
          type="submit"
          disabled={saving || !name.trim() || !projectPath.trim()}
          className="th-btn-primary !h-7 !px-3"
        >
          {saving ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
          <span>保存到固定任务库</span>
        </button>
      </div>
    </form>
  )
}
