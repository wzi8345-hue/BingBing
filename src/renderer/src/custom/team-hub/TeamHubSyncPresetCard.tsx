import React, { useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  ListPlus,
  Loader2,
  Pencil,
  Rocket,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react'
import type {
  TeamHubFrameworkSyncItem,
  TeamHubTaskMode
} from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubSyncPathBox } from './TeamHubSyncPathBox'
import { TeamHubSyncPresetEditor } from './TeamHubSyncPresetEditor'
import { useTeamHubStore } from './use-team-hub-store'
import { useTeamHubSyncStore } from './use-team-hub-sync-store'

type TeamHubSyncPresetCardProps = {
  item: TeamHubFrameworkSyncItem
  highlighted: boolean
  queuePosition: number | null
  anyOtherRunning: boolean
}

const SYNC_MODES: { id: TeamHubTaskMode; label: string }[] = [
  { id: 'standard', label: '标准研发' },
  { id: 'quick', label: '快速直修' },
  { id: 'readonly', label: '只读核对' }
]

function resolveAccentVars(accent: string): { fg: string; bg: string } {
  if (accent === 'antigravity') {
    return { fg: 'var(--th-agy)', bg: 'var(--th-agy-bg)' }
  }
  if (accent === 'codex') {
    return { fg: 'var(--th-codex)', bg: 'var(--th-codex-bg)' }
  }
  if (accent === 'cursor') {
    return { fg: 'var(--th-cursor)', bg: 'var(--th-cursor-bg)' }
  }
  return { fg: 'var(--th-kiro)', bg: 'var(--th-kiro-bg)' }
}

export function TeamHubSyncPresetCard({
  item,
  highlighted,
  queuePosition,
  anyOtherRunning
}: TeamHubSyncPresetCardProps): React.JSX.Element {
  const { preset, live } = item
  const launchingId = useTeamHubSyncStore((s) => s.launchingId)
  const savingId = useTeamHubSyncStore((s) => s.savingId)
  const verifyingId = useTeamHubSyncStore((s) => s.verifyingId)
  const verification = useTeamHubSyncStore((s) => s.verifications[preset.id] ?? null)
  const {
    updatePreset,
    deletePreset,
    verifyPreset,
    enqueuePreset,
    launchSync,
    pickDirectory,
    closeModal
  } = useTeamHubSyncStore.getState()

  const [editing, setEditing] = useState(false)
  const [commitsOpen, setCommitsOpen] = useState(
    Boolean(live.pendingSourceCount && live.pendingSourceCount > 0)
  )
  const [mode, setMode] = useState<TeamHubTaskMode>('standard')
  const [extraNote, setExtraNote] = useState('')

  const isLaunching = launchingId === preset.id
  const isSaving = savingId === preset.id
  const isVerifying = verifyingId === preset.id
  const anyLaunching = Boolean(launchingId)
  const isSop = preset.kind === 'custom-sop'
  const isTaskRunning = live.lastTaskStatus === 'running'
  const { fg: accentColor, bg: accentBg } = resolveAccentVars(preset.accent)

  const handleMarkAlignedNow = async (): Promise<void> => {
    if (!live.sourceHeadSha) {
      return
    }
    await updatePreset({ id: preset.id, lastSyncedSourceSha: live.sourceHeadSha })
  }

  const handleJumpLastTask = (): void => {
    if (!preset.lastTaskId) {
      return
    }
    closeModal()
    void useTeamHubStore.getState().selectTask(preset.lastTaskId)
  }

  const pendingCount = live.pendingSourceCount
  const statusTone = isTaskRunning
    ? { bg: 'var(--th-kiro-bg)', fg: 'var(--th-kiro)', label: live.lastTaskStage || '正在运行中' }
    : queuePosition !== null
      ? { bg: 'var(--th-agy-bg)', fg: 'var(--th-agy)', label: `已排队 #${queuePosition}` }
      : !live.readyToRun
        ? { bg: 'var(--th-alert-bg)', fg: 'var(--th-alert)', label: '目录缺失，需修正路径' }
        : isSop
          ? { bg: 'var(--th-cursor-bg)', fg: 'var(--th-cursor)', label: 'SOP 就绪，可随时运行' }
          : pendingCount === null
            ? { bg: 'var(--th-bg-subtle)', fg: 'var(--th-text-secondary)', label: '待扫描差距' }
            : pendingCount > 0
              ? {
                  bg: accentBg,
                  fg: accentColor,
                  label: `落后 ${preset.sourceBranch} ${pendingCount} 个提交`
                }
              : { bg: 'var(--th-cursor-bg)', fg: 'var(--th-cursor)', label: '已与主仓最新提交对齐' }

  return (
    <section
      className="flex flex-col gap-3 rounded-xl border p-4"
      style={{
        background: 'var(--th-bg-panel)',
        borderColor: highlighted ? accentColor : 'var(--th-border-default)',
        boxShadow: highlighted ? `0 0 0 1px ${accentColor}` : undefined
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold" style={{ color: 'var(--th-text-primary)' }}>
              {preset.name}
            </h3>
            <span
              className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ background: accentBg, color: accentColor }}
            >
              {preset.badge}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--th-text-muted)' }}>
            {preset.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isSop ? (
            <button
              type="button"
              disabled={anyLaunching || isVerifying || !live.readyToRun}
              onClick={() => void verifyPreset(preset.id)}
              className="th-btn-tool !h-7 !px-2 !text-[11px]"
              title="完工核验：检查源仓是否保持干净、目标仓是否有实际落盘改动"
            >
              {isVerifying ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <ShieldCheck className="size-3" />
              )}
              <span>核验结果</span>
            </button>
          ) : null}
          <button
            type="button"
            disabled={anyLaunching || isSaving}
            onClick={() => setEditing((v) => !v)}
            className="th-btn-tool !h-7 !px-2 !text-[11px]"
          >
            {editing ? <X className="size-3" /> : <Pencil className="size-3" />}
            <span>{editing ? '取消' : '改地址'}</span>
          </button>
          {!preset.builtIn ? (
            <button
              type="button"
              disabled={anyLaunching || isSaving}
              onClick={() => void deletePreset(preset.id)}
              className="th-btn-tool !h-7 !px-1.5"
              style={{ color: 'var(--th-alert)' }}
              title="删除此自定义固定任务"
            >
              <Trash2 className="size-3" />
            </button>
          ) : null}
        </div>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
        style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
            style={{ background: statusTone.bg, color: statusTone.fg }}
          >
            {isTaskRunning ? (
              <Loader2 className="size-3 animate-spin" />
            ) : !live.readyToRun ? (
              <AlertTriangle className="size-3" />
            ) : pendingCount === 0 || isSop ? (
              <CheckCircle2 className="size-3" />
            ) : (
              <GitBranch className="size-3" />
            )}
            <span>{statusTone.label}</span>
          </span>
          {!isSop && live.detectedBaselineSha && live.sourceHeadSha ? (
            <span className="th-mono text-[11px]" style={{ color: 'var(--th-text-muted)' }}>
              基线 {live.detectedBaselineSha} → {live.sourceHeadSha}
            </span>
          ) : null}
        </div>

        {!isSop && live.sourceHeadSha && pendingCount !== 0 ? (
          <button
            type="button"
            disabled={isSaving || anyLaunching}
            onClick={() => void handleMarkAlignedNow()}
            className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
            style={{ color: 'var(--th-text-secondary)' }}
          >
            <Check className="size-3" />
            <span>标记已对齐 {live.sourceHeadSha}</span>
          </button>
        ) : null}
      </div>

      {editing ? (
        <TeamHubSyncPresetEditor
          item={item}
          saving={isSaving}
          onPickDirectory={pickDirectory}
          onSave={updatePreset}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <TeamHubSyncPathBox
          item={item}
          accentColor={accentColor}
          commitsOpen={commitsOpen}
          onToggleCommits={() => setCommitsOpen((v) => !v)}
        />
      )}

      {verification ? (
        <div
          className="flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px]"
          style={{
            background:
              verification.verdict === 'fail'
                ? 'var(--th-alert-bg)'
                : verification.verdict === 'warn'
                  ? 'var(--th-kiro-bg)'
                  : 'var(--th-cursor-bg)',
            borderColor: 'var(--th-border-hairline)',
            color:
              verification.verdict === 'fail'
                ? 'var(--th-alert)'
                : verification.verdict === 'warn'
                  ? 'var(--th-kiro)'
                  : 'var(--th-cursor)'
          }}
        >
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {verification.summary}（{verification.checkedAt}）
          </span>
        </div>
      ) : null}

      {live.warnings.length > 0 ? (
        <div
          className="flex flex-col gap-1 rounded-lg border px-2.5 py-2 text-[11px]"
          style={{
            background: 'var(--th-kiro-bg)',
            borderColor: 'var(--th-border-hairline)',
            color: 'var(--th-text-secondary)'
          }}
        >
          {live.warnings.map((w) => (
            <div key={w} className="flex items-start gap-1.5">
              <AlertTriangle
                className="mt-0.5 size-3 shrink-0"
                style={{ color: 'var(--th-kiro)' }}
              />
              <span>{w}</span>
            </div>
          ))}
        </div>
      ) : null}

      {preset.scopeSummary.length > 0 ? (
        <ul
          className="flex flex-col gap-1 text-[11.5px]"
          style={{ color: 'var(--th-text-secondary)' }}
        >
          {preset.scopeSummary.map((line) => (
            <li key={line} className="flex items-start gap-1.5 leading-snug">
              <span
                className="mt-1 size-1.5 shrink-0 rounded-full"
                style={{ background: accentColor }}
              />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div
        className="mt-auto flex flex-col gap-2.5 border-t pt-3"
        style={{ borderColor: 'var(--th-border-hairline)' }}
      >
        <input
          type="text"
          disabled={anyLaunching}
          value={extraNote}
          onChange={(e) => setExtraNote(e.target.value)}
          placeholder="本次补充指令（选填）"
          className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-xs focus:outline-none"
          style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1">
            {SYNC_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={anyLaunching}
                onClick={() => setMode(m.id)}
                className="rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
                style={
                  mode === m.id
                    ? { borderColor: accentColor, background: accentBg, color: accentColor }
                    : { borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }
                }
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {preset.lastTaskId ? (
              <button
                type="button"
                onClick={handleJumpLastTask}
                className="inline-flex items-center gap-1 text-[11px] hover:underline"
                style={{ color: 'var(--th-text-muted)' }}
              >
                <ExternalLink className="size-3" />
                <span>{isTaskRunning ? '查看进度' : '上次会话'}</span>
              </button>
            ) : null}

            {anyOtherRunning && !isTaskRunning && queuePosition === null ? (
              <button
                type="button"
                disabled={anyLaunching}
                onClick={() => void enqueuePreset(preset.id)}
                className="th-btn-tool !h-8 !px-2.5 !text-xs"
              >
                <ListPlus className="size-3.5" />
                <span>加入排队</span>
              </button>
            ) : null}

            <button
              type="button"
              disabled={!live.readyToRun || anyLaunching}
              onClick={() =>
                void launchSync({
                  presetId: preset.id,
                  extraNote: extraNote.trim() || undefined,
                  mode
                })
              }
              className="th-btn-primary !h-8 !px-3.5 !text-xs disabled:opacity-45"
            >
              {isLaunching ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Rocket className="size-3.5" />
              )}
              <span>
                {isLaunching ? '正在派发...' : isSop ? '运行固定 SOP' : '新开 Kiro 会话并同步'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
