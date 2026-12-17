import React, { useState } from 'react'
import { FolderOpen, Loader2, Save } from 'lucide-react'
import type {
  TeamHubFrameworkSyncItem,
  TeamHubUpdateSyncPresetInput
} from '../../../../shared/custom/team-hub/team-hub-types'

type TeamHubSyncPresetEditorProps = {
  item: TeamHubFrameworkSyncItem
  saving: boolean
  onPickDirectory: (defaultPath?: string) => Promise<string | null>
  onSave: (input: TeamHubUpdateSyncPresetInput) => Promise<boolean>
  onCancel: () => void
}

export function TeamHubSyncPresetEditor({
  item,
  saving,
  onPickDirectory,
  onSave,
  onCancel
}: TeamHubSyncPresetEditorProps): React.JSX.Element {
  const { preset, live } = item
  const [sourcePath, setSourcePath] = useState(preset.sourceRepoPath)
  const [sourceBranch, setSourceBranch] = useState(preset.sourceBranch)
  const [targetPath, setTargetPath] = useState(preset.targetRepoPath)
  const [targetBranch, setTargetBranch] = useState(preset.targetBranch)
  const [baselineSha, setBaselineSha] = useState(
    preset.lastSyncedSourceSha || live.detectedBaselineSha || ''
  )
  const [extraRules, setExtraRules] = useState(preset.extraRules)

  const handlePick = async (kind: 'source' | 'target'): Promise<void> => {
    const picked = await onPickDirectory(kind === 'source' ? sourcePath : targetPath)
    if (!picked) {
      return
    }
    if (kind === 'source') {
      setSourcePath(picked)
    } else {
      setTargetPath(picked)
    }
  }

  const handleSave = async (): Promise<void> => {
    const ok = await onSave({
      id: preset.id,
      sourceRepoPath: sourcePath,
      sourceBranch,
      targetRepoPath: targetPath,
      targetBranch,
      lastSyncedSourceSha: baselineSha.trim() || null,
      extraRules
    })
    if (ok) {
      onCancel()
    }
  }

  return (
    <div
      className="flex flex-col gap-2.5 rounded-lg border p-3 text-xs"
      style={{ background: 'var(--th-bg-elevated)', borderColor: 'var(--th-border-default)' }}
    >
      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold" style={{ color: 'var(--th-text-muted)' }}>
          源基准仓绝对路径（只读）
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={sourcePath}
            onChange={(e) => setSourcePath(e.target.value)}
            className="th-mono flex-1 rounded-md border bg-transparent px-2 py-1 text-[11.5px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
          <button
            type="button"
            onClick={() => void handlePick('source')}
            className="th-btn-tool !h-7 !px-2 !text-[11px]"
          >
            <FolderOpen className="size-3" />
            <span>浏览</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold" style={{ color: 'var(--th-text-muted)' }}>
          目标本地绝对路径（修改落盘目录）
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={targetPath}
            onChange={(e) => setTargetPath(e.target.value)}
            className="th-mono flex-1 rounded-md border bg-transparent px-2 py-1 text-[11.5px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
          <button
            type="button"
            onClick={() => void handlePick('target')}
            className="th-btn-tool !h-7 !px-2 !text-[11px]"
          >
            <FolderOpen className="size-3" />
            <span>浏览</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            源分支
          </span>
          <input
            type="text"
            value={sourceBranch}
            onChange={(e) => setSourceBranch(e.target.value)}
            className="th-mono rounded-md border bg-transparent px-2 py-1 text-[11.5px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            目标分支
          </span>
          <input
            type="text"
            value={targetBranch}
            onChange={(e) => setTargetBranch(e.target.value)}
            className="th-mono rounded-md border bg-transparent px-2 py-1 text-[11.5px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            上次对齐 SHA
          </span>
          <input
            type="text"
            value={baselineSha}
            onChange={(e) => setBaselineSha(e.target.value)}
            placeholder="如 80b7e1f"
            className="th-mono rounded-md border bg-transparent px-2 py-1 text-[11.5px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
          固定附加规则（每次发起自动注入 Prompt）
        </span>
        <textarea
          rows={2}
          value={extraRules}
          onChange={(e) => setExtraRules(e.target.value)}
          className="rounded-md border bg-transparent px-2 py-1.5 text-[11.5px] focus:outline-none"
          style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
        />
      </label>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="th-btn-tool !h-7 !px-2.5 !text-[11px]"
        >
          取消
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="th-btn-primary !h-7 !px-3 !text-[11.5px]"
        >
          {saving ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
          <span>保存本地路径</span>
        </button>
      </div>
    </div>
  )
}
