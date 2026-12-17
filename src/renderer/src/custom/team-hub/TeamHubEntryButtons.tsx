import React from 'react'
import { useAppStore } from '@/store/index'
import { cn } from '@/lib/class-names'
import { AppRailButton, RailItem } from '@/components/app-rail/AppRailButton'
import { navigateFromRail } from '@/components/app-rail/app-rail-navigation'
import { TeamRailGlyph } from './TeamHubAgentMedallions'
import { useTeamHubStore } from './use-team-hub-store'

function usePendingInterventionCount(): number {
  return useTeamHubStore((s) => {
    const items = s.snapshot?.interventions || []
    return items.filter((item) => !s.dismissedIds.includes(item.id)).length
  })
}

/** Mounted inside AppRail.tsx (experimental left rail click column). */
export function TeamHubRailButton({ tabStop }: { tabStop: boolean }): React.JSX.Element {
  const active = useAppStore((s) => s.activeView === 'team-hub')
  const count = usePendingInterventionCount()

  const handleOpen = (): void => {
    navigateFromRail(() => {
      const state = useAppStore.getState()
      if (state.activeView === 'settings') {
        state.closeSettingsPage()
      }
      state.openTeamHubPage()
    })
  }

  return (
    <RailItem tooltip={count > 0 ? `Team 编排中枢（${count} 项待介入）` : 'Team 编排中枢'}>
      <div className="relative">
        <AppRailButton
          itemId="team-hub"
          icon={<TeamRailGlyph size={16} />}
          label="Team 编排中枢"
          active={active}
          tabStop={tabStop}
          onClick={handleOpen}
          className={cn(
            active &&
              'border border-sky-400/50 bg-sky-500/15 text-sky-200 shadow-[0_0_16px_-4px_rgba(56,189,248,0.75)]'
          )}
        />
        {count > 0 ? (
          <span className="pointer-events-none absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
            {count}
          </span>
        ) : null}
      </div>
    </RailItem>
  )
}

/** Mounted inside SidebarNav.tsx (classic left sidebar navigation list). */
export function TeamHubSidebarButton(): React.JSX.Element {
  const active = useAppStore((s) => s.activeView === 'team-hub')
  const openTeamHubPage = useAppStore((s) => s.openTeamHubPage)
  const count = usePendingInterventionCount()

  return (
    <button
      type="button"
      onClick={openTeamHubPage}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight transition-colors',
        active
          ? 'border border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_16px_-6px_rgba(56,189,248,0.75)]'
          : 'text-worktree-sidebar-foreground/75 hover:bg-worktree-sidebar-foreground/8 hover:text-worktree-sidebar-foreground'
      )}
    >
      <span className="flex size-4 shrink-0 items-center justify-center">
        <TeamRailGlyph size={16} />
      </span>
      <span className="flex-1 truncate">Team 编排中枢</span>
      {count > 0 ? (
        <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
          {count}
        </span>
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-sky-400/80" />
      )}
    </button>
  )
}
