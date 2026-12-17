import React from 'react'
import { FileText, GitBranch, Loader2 } from 'lucide-react'
import type {
  TeamHubTakeoverInspection,
  TeamHubTakeoverSessionRef
} from '../../../../shared/custom/team-hub/team-hub-types'

function fmtBytes(n: number): string {
  if (n < 1024) {
    return `${n} B`
  }
  if (n < 1024 * 1024) {
    return `${(n / 1024).toFixed(1)} KB`
  }
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

type TeamHubTakeoverPreviewProps = {
  session: TeamHubTakeoverSessionRef
  inspection: TeamHubTakeoverInspection | null
  inspecting: boolean
}

export function TeamHubTakeoverPreview({
  session,
  inspection,
  inspecting
}: TeamHubTakeoverPreviewProps): React.JSX.Element {
  const recentPreviews = session.previewMessages.filter((m) => m.text.trim()).slice(-4)
  const openingPrompt = inspection?.firstUserPrompt || session.firstUserPrompt

  return (
    <>
      <div
        className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-[11px]"
        style={{ background: 'var(--th-bg-subtle)', borderColor: 'var(--th-border-hairline)' }}
      >
        {inspecting ? (
          <span
            className="inline-flex items-center gap-1.5"
            style={{ color: 'var(--th-text-muted)' }}
          >
            <Loader2 className="size-3 animate-spin" />
            <span>正在探测转录文件、产物与 Git 现场状态...</span>
          </span>
        ) : inspection ? (
          <>
            <span
              className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{
                background: inspection.previewOnly ? 'var(--th-kiro-bg)' : 'var(--th-cursor-bg)',
                color: inspection.previewOnly ? 'var(--th-kiro)' : 'var(--th-cursor)'
              }}
            >
              {inspection.previewOnly
                ? '仅含预览（Cursor ACP）'
                : inspection.rawFileExists
                  ? `完整转录可读（${fmtBytes(inspection.rawFileSizeBytes)}）`
                  : '使用快照 / 预览接管'}
            </span>
            {inspection.artifacts.length > 0 ? (
              <span
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                style={{ background: 'var(--th-agy-bg)', color: 'var(--th-agy)' }}
              >
                <FileText className="size-3" />
                <span>含 {inspection.artifacts.length} 个关联产物文档</span>
              </span>
            ) : null}
            {inspection.cwdBranch ? (
              <span
                className="th-mono inline-flex items-center gap-1 text-[10.5px]"
                style={{ color: 'var(--th-text-muted)' }}
              >
                <GitBranch className="size-3" />
                <span>
                  {inspection.cwdBranch}
                  {inspection.cwdDirtyCount > 0 ? ` · ${inspection.cwdDirtyCount} 未提交` : ''}
                </span>
              </span>
            ) : null}
          </>
        ) : null}
      </div>

      <div
        className="flex flex-col gap-2 rounded-lg border p-2.5"
        style={{ background: 'var(--th-bg-panel)', borderColor: 'var(--th-border-hairline)' }}
      >
        {openingPrompt ? (
          <div>
            <div className="text-[10.5px] font-semibold" style={{ color: 'var(--th-kiro)' }}>
              开篇目标
            </div>
            <p
              className="mt-0.5 line-clamp-2 text-[11.5px]"
              style={{ color: 'var(--th-text-primary)' }}
            >
              {openingPrompt}
            </p>
          </div>
        ) : null}
        {recentPreviews.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <div className="text-[10.5px] font-semibold" style={{ color: 'var(--th-text-muted)' }}>
              最近对话预览（共 {session.messageCount} 条，接管时自动导出完整转录）
            </div>
            {recentPreviews.map((m, idx) => (
              <div
                key={idx}
                className="rounded border px-2 py-1.5 text-[11px]"
                style={{
                  background: 'var(--th-bg-elevated)',
                  borderColor: 'var(--th-border-hairline)'
                }}
              >
                <span
                  className="font-semibold"
                  style={{ color: m.role === 'user' ? 'var(--th-kiro)' : 'var(--th-agy)' }}
                >
                  {m.role === 'user' ? '你：' : '原助手：'}
                </span>
                <span className="line-clamp-2" style={{ color: 'var(--th-text-secondary)' }}>
                  {m.text}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {inspection && inspection.artifacts.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {inspection.artifacts.slice(0, 8).map((a) => (
              <span
                key={a.path}
                className="th-mono rounded border px-1.5 py-0.5 text-[10px]"
                style={{ borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }}
                title={a.path}
              >
                {a.name}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </>
  )
}
