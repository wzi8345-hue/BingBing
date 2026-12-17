import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, FolderGit2, FolderOpen, FolderPlus, Loader2 } from 'lucide-react'
import { useTeamHubProjectsStore } from './use-team-hub-projects-store'

function shortenPath(fullPath: string): string {
  return fullPath.replace(/^\/Users\/[^/]+/, '~')
}

export function TeamHubProjectSwitcher(): React.JSX.Element {
  const overview = useTeamHubProjectsStore((s) => s.overview)
  const loading = useTeamHubProjectsStore((s) => s.loading)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const onDown = (e: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  const projects = overview?.projects ?? []
  const currentProject =
    projects.find((p) => p.repoPath === overview?.currentRepoPath) ?? projects[0]

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="th-btn-tool max-w-[210px]"
        style={{
          borderColor: open ? 'var(--th-kiro)' : undefined,
          background: open ? 'var(--th-kiro-bg)' : undefined
        }}
        title={
          currentProject
            ? `当前开发项目：${currentProject.name}\n${currentProject.repoPath}\n点击切换或导入本地项目`
            : '选择默认开发项目'
        }
      >
        {loading ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin" style={{ color: 'var(--th-kiro)' }} />
        ) : currentProject?.kind === 'folder' ? (
          <FolderOpen className="size-3.5 shrink-0" style={{ color: 'var(--th-kiro)' }} />
        ) : (
          <FolderGit2 className="size-3.5 shrink-0" style={{ color: 'var(--th-kiro)' }} />
        )}
        <span className="truncate font-medium">
          {currentProject ? currentProject.name : '选择项目'}
        </span>
        <ChevronDown className="size-3 shrink-0 opacity-70" />
      </button>

      {open ? (
        <div
          className="absolute top-[calc(100%+6px)] left-0 z-50 flex w-[310px] flex-col overflow-hidden rounded-xl border"
          style={{
            background: 'var(--th-bg-elevated)',
            borderColor: 'var(--th-border-default)',
            boxShadow: 'var(--th-shadow-md)'
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3 py-2 text-[11.5px] font-semibold"
            style={{ borderColor: 'var(--th-border-hairline)', color: 'var(--th-text-muted)' }}
          >
            <span>开发项目切换（同步分支管理与新任务）</span>
            <span className="th-mono">{projects.length}</span>
          </div>

          <div className="scrollbar-sleek flex max-h-[260px] flex-col gap-0.5 overflow-y-auto p-1.5">
            {projects.map((proj) => {
              const active = proj.repoPath === overview?.currentRepoPath
              return (
                <button
                  key={proj.repoPath}
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    void useTeamHubProjectsStore.getState().selectProject(proj.repoPath)
                  }}
                  className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors"
                  style={{
                    background: active ? 'var(--th-kiro-bg)' : 'transparent'
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {proj.kind === 'git' ? (
                        <FolderGit2
                          className="size-3.5 shrink-0"
                          style={{ color: active ? 'var(--th-kiro)' : 'var(--th-text-muted)' }}
                        />
                      ) : (
                        <FolderOpen
                          className="size-3.5 shrink-0"
                          style={{ color: active ? 'var(--th-kiro)' : 'var(--th-text-muted)' }}
                        />
                      )}
                      <span
                        className="truncate text-[12.5px] font-semibold"
                        style={{ color: 'var(--th-text-primary)' }}
                      >
                        {proj.name}
                      </span>
                      <span
                        className="shrink-0 rounded px-1 py-0.2 text-[10px]"
                        style={{
                          background: 'var(--th-bg-subtle)',
                          color: 'var(--th-text-muted)'
                        }}
                      >
                        {proj.kind === 'git' ? 'Git' : '目录'}
                      </span>
                    </div>
                    <div
                      className="th-mono mt-0.5 truncate pl-5 text-[10.8px]"
                      style={{ color: 'var(--th-text-muted)' }}
                    >
                      {shortenPath(proj.repoPath)}
                    </div>
                  </div>
                  {active ? (
                    <Check
                      className="mt-0.5 size-3.5 shrink-0"
                      style={{ color: 'var(--th-kiro)' }}
                    />
                  ) : null}
                </button>
              )
            })}
          </div>

          <div className="border-t p-1.5" style={{ borderColor: 'var(--th-border-hairline)' }}>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                void useTeamHubProjectsStore.getState().pickAndAddProject()
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={{
                borderColor: 'var(--th-border-default)',
                color: 'var(--th-kiro)'
              }}
            >
              <FolderPlus className="size-3.5" />
              <span>导入其他本地项目文件夹...</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
