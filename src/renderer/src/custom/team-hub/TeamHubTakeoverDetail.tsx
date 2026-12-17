import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  FolderOpen,
  Loader2,
  Rocket,
  Zap
} from 'lucide-react'
import type {
  TeamHubAgentId,
  TeamHubTakeoverContextMode,
  TeamHubTakeoverInspection,
  TeamHubTakeoverSessionRef,
  TeamHubTakeoverTargetMode,
  TeamHubTaskMode
} from '../../../../shared/custom/team-hub/team-hub-types'
import { TeamHubTakeoverPreview } from './TeamHubTakeoverPreview'
import { useTeamHubBranchesStore } from './use-team-hub-branches-store'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'
import { useTeamHubStore } from './use-team-hub-store'

type TeamHubTakeoverDetailProps = {
  session: TeamHubTakeoverSessionRef
  defaultProjectPath: string
  onDone: () => void
}

const DIRECT_AGENTS: { id: TeamHubAgentId; label: string }[] = [
  { id: 'codex', label: '雷神 · Codex' },
  { id: 'antigravity', label: '美队 · Agy' },
  { id: 'cursor', label: '浩克 · Cursor' }
]

const TEAM_MODES: { id: TeamHubTaskMode; label: string }[] = [
  { id: 'standard', label: '标准研发' },
  { id: 'quick', label: '快速直修' },
  { id: 'readonly', label: '只读续查' }
]

export function TeamHubTakeoverDetail({
  session,
  defaultProjectPath,
  onDone
}: TeamHubTakeoverDetailProps): React.JSX.Element {
  const [inspection, setInspection] = useState<TeamHubTakeoverInspection | null>(null)
  const [inspecting, setInspecting] = useState(true)
  const [projectPath, setProjectPath] = useState(session.cwd || defaultProjectPath)
  const [targetMode, setTargetMode] = useState<TeamHubTakeoverTargetMode>('team')
  const [directAgent, setDirectAgent] = useState<TeamHubAgentId>('codex')
  const [taskMode, setTaskMode] = useState<TeamHubTaskMode>('standard')
  const [contextMode, setContextMode] = useState<TeamHubTakeoverContextMode>('focused')
  const [instruction, setInstruction] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [copiedResume, setCopiedResume] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void window.api?.teamHub
      ?.inspectTakeoverSession(session)
      .then((res) => {
        if (active) {
          setInspection(res)
          setInspecting(false)
        }
      })
      .catch(() => {
        if (active) {
          setInspecting(false)
        }
      })
    return () => {
      active = false
    }
  }, [session])

  const handlePickDir = async (): Promise<void> => {
    const picked = await window.api?.teamHub?.pickDirectoryForSync(
      projectPath || defaultProjectPath
    )
    if (picked) {
      setProjectPath(picked)
    }
  }

  const handleCopyResume = async (): Promise<void> => {
    if (!session.resumeCommand) {
      return
    }
    await navigator.clipboard.writeText(session.resumeCommand).catch(() => undefined)
    setCopiedResume(true)
    setTimeout(() => setCopiedResume(false), 1800)
  }

  const handleTakeover = async (): Promise<void> => {
    const api = window.api?.teamHub
    if (!api || submitting || !projectPath.trim()) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const res = await api.takeoverAgentSession({
        session,
        projectPath: projectPath.trim(),
        targetMode,
        directAgent: targetMode === 'direct' ? directAgent : undefined,
        taskMode: targetMode === 'team' ? taskMode : undefined,
        contextMode,
        instruction: instruction.trim() || undefined
      })
      if (!res.ok) {
        setError(res.error || '会话接管失败')
        setSubmitting(false)
        return
      }
      const store = useTeamHubStore.getState()
      store.showFeedback(res.message || '已成功接管该会话')
      if (res.targetMode === 'team' && res.taskId) {
        store.bindNewTaskView(res.taskId)
        await Promise.all([
          store.refreshAll(res.taskId),
          useTeamHubProjectsStore.getState().hydrate()
        ])
        void useTeamHubBranchesStore.getState().refresh(projectPath.trim())
      }
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSubmitting(false)
    }
  }

  return (
    <div className="scrollbar-sleek flex h-full flex-col gap-3 overflow-y-auto p-4 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ background: 'var(--th-kiro-bg)', color: 'var(--th-kiro)' }}
            >
              {session.agentLabel || session.agent}
            </span>
            {session.model ? (
              <span
                className="th-mono rounded px-1.5 py-0.5 text-[10px]"
                style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-text-muted)' }}
              >
                {session.model}
              </span>
            ) : null}
            <span className="th-mono text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
              {session.messageCount} 条消息
            </span>
          </div>
          <h3 className="mt-1 text-[14.5px] font-semibold leading-snug">{session.title}</h3>
        </div>

        {session.resumeCommand ? (
          <button
            type="button"
            onClick={() => void handleCopyResume()}
            className="th-btn-tool shrink-0 !h-7 !px-2 !text-[10.5px]"
            title="复制原 App 同源续聊命令（不切换 Agent 时可直接粘贴终端）"
          >
            {copiedResume ? <Check className="size-3" /> : <Copy className="size-3" />}
            <span>{copiedResume ? '已复制' : '原生续聊命令'}</span>
          </button>
        ) : null}
      </div>

      <TeamHubTakeoverPreview session={session} inspection={inspection} inspecting={inspecting} />

      <div className="flex flex-col gap-1">
        <label className="text-[11px] font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
          1. 接管目标本地项目目录（默认沿用原会话 cwd）
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
            className="th-mono flex-1 rounded-md border bg-transparent px-2.5 py-1.5 text-[11px] focus:outline-none"
            style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
          />
          <button
            type="button"
            onClick={() => void handlePickDir()}
            className="th-btn-tool !h-8 !px-2"
          >
            <FolderOpen className="size-3.5" />
            <span>浏览</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
            2. 接管去向
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setTargetMode('team')}
              className="flex-1 rounded-md border px-2 py-1.5 text-[11px] font-semibold"
              style={
                targetMode === 'team'
                  ? {
                      borderColor: 'var(--th-kiro)',
                      background: 'var(--th-kiro-bg)',
                      color: 'var(--th-kiro)'
                    }
                  : { borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }
              }
            >
              4-Agent 正式接管
            </button>
            <button
              type="button"
              onClick={() => setTargetMode('direct')}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-semibold"
              style={
                targetMode === 'direct'
                  ? {
                      borderColor: 'var(--th-agy)',
                      background: 'var(--th-agy-bg)',
                      color: 'var(--th-agy)'
                    }
                  : { borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }
              }
            >
              <Zap className="size-3" />
              <span>快车道直连</span>
            </button>
          </div>
          <div className="flex gap-1">
            {targetMode === 'team'
              ? TEAM_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTaskMode(m.id)}
                    className="flex-1 rounded border px-1.5 py-1 text-[10.5px]"
                    style={
                      taskMode === m.id
                        ? { borderColor: 'var(--th-kiro)', color: 'var(--th-kiro)' }
                        : {
                            borderColor: 'var(--th-border-hairline)',
                            color: 'var(--th-text-muted)'
                          }
                    }
                  >
                    {m.label}
                  </button>
                ))
              : DIRECT_AGENTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setDirectAgent(a.id)}
                    className="flex-1 rounded border px-1.5 py-1 text-[10.5px]"
                    style={
                      directAgent === a.id
                        ? { borderColor: 'var(--th-agy)', color: 'var(--th-agy)' }
                        : {
                            borderColor: 'var(--th-border-hairline)',
                            color: 'var(--th-text-muted)'
                          }
                    }
                  >
                    {a.label.split(' · ')[0]}
                  </button>
                ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--th-text-secondary)' }}>
            3. 上下文读取策略
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setContextMode('focused')}
              className="flex-1 rounded-md border px-2 py-1.5 text-[11px] font-semibold"
              style={
                contextMode === 'focused'
                  ? {
                      borderColor: 'var(--th-cursor)',
                      background: 'var(--th-cursor-bg)',
                      color: 'var(--th-cursor)'
                    }
                  : { borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }
              }
            >
              聚焦模式（推荐）
            </button>
            <button
              type="button"
              onClick={() => setContextMode('full')}
              className="flex-1 rounded-md border px-2 py-1.5 text-[11px] font-semibold"
              style={
                contextMode === 'full'
                  ? {
                      borderColor: 'var(--th-kiro)',
                      background: 'var(--th-kiro-bg)',
                      color: 'var(--th-kiro)'
                    }
                  : { borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }
              }
            >
              全量通读模式
            </button>
          </div>
          <p className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
            {contextMode === 'focused'
              ? '先读简报 + Git 现场 + 产物，按需翻查完整转录（省额度不爆窗）。'
              : '强制在动手前通读导出的完整可读转录与全部产物文档。'}
          </p>
        </div>
      </div>

      <textarea
        rows={2}
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
        placeholder="4. 接管后第一步指令（选填，例如：跳过已完成步骤，直接修第 3 个问题并跑单测；留空则自动汇报断点后续跑）"
        className="scrollbar-sleek rounded-lg border bg-transparent px-2.5 py-2 text-xs focus:outline-none"
        style={{ borderColor: 'var(--th-border-default)', color: 'var(--th-text-primary)' }}
      />

      {error ? (
        <div
          className="flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px]"
          style={{
            background: 'var(--th-alert-bg)',
            color: 'var(--th-alert)',
            borderColor: 'var(--th-border-hairline)'
          }}
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div
        className="mt-auto flex items-center justify-between gap-2 border-t pt-3"
        style={{ borderColor: 'var(--th-border-hairline)' }}
      >
        <span className="text-[10.5px]" style={{ color: 'var(--th-text-muted)' }}>
          原 App 会话严格只读，接管包将自动归档至 ~/.orca/takeovers/
        </span>
        <button
          type="button"
          disabled={submitting || !projectPath.trim()}
          onClick={() => void handleTakeover()}
          className="th-btn-primary !h-9 !px-4 !text-xs disabled:opacity-45"
        >
          {submitting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : targetMode === 'team' ? (
            <Rocket className="size-3.5" />
          ) : (
            <ArrowRightLeft className="size-3.5" />
          )}
          <span>{submitting ? '正在打包上下文并接管...' : '立即接管并继续执行'}</span>
        </button>
      </div>
    </div>
  )
}
