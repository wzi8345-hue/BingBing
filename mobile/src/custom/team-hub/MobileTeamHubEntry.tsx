import { useCallback, useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ChevronRight, FolderGit2, RefreshCw, Sparkles, X } from 'lucide-react-native'
import type {
  TeamHubBoardSnapshot,
  TeamHubBranchOverview,
  TeamHubBranchWorktreeItem,
  TeamHubCreateTaskInput,
  TeamHubFrameworkSyncOverview,
  TeamHubLaunchSyncInput,
  TeamHubPlanBundle,
  TeamHubProjectsOverview
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { HostScreenController } from '../../host-screen/use-host-screen-controller'
import { useThemedStyles } from '../../theme/themed-styles'
import { MobileTeamHubBranchesTab } from './MobileTeamHubBranchesTab'
import { MobileTeamHubDetail } from './MobileTeamHubDetail'
import { MobileTeamHubNewTask } from './MobileTeamHubNewTask'
import { mobileTeamHubStyles } from './mobile-team-hub-styles'
import {
  createMobileTeamTask,
  fetchMobileFrameworkSync,
  fetchMobileTeamBranches,
  fetchMobileTeamPlanBundle,
  fetchMobileTeamProjects,
  fetchMobileTeamSnapshot,
  launchMobileFrameworkSync,
  mergeMobileWorktreeBranch,
  removeMobileWorktreeBranch,
  runMobileTeamCli,
  selectMobileTeamTask,
  setMobileActiveProject
} from './mobile-team-hub-rpc'

type ActiveTab = 'tasks' | 'branches' | 'new'

export function MobileTeamHubEntry({ controller }: { controller: HostScreenController }) {
  const styles = useThemedStyles(mobileTeamHubStyles)
  const { client, connState } = controller
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<ActiveTab>('tasks')
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<TeamHubBoardSnapshot | null>(null)
  const [projects, setProjects] = useState<TeamHubProjectsOverview | null>(null)
  const [syncOverview, setSyncOverview] = useState<TeamHubFrameworkSyncOverview | null>(null)
  const [branches, setBranches] = useState<TeamHubBranchOverview | null>(null)
  const [planBundle, setPlanBundle] = useState<TeamHubPlanBundle | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [lastRpcError, setLastRpcError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)

  const refreshBranches = useCallback(async () => {
    if (!client || connState !== 'connected') {
      return
    }
    const brRes = await fetchMobileTeamBranches(client)
    if (brRes.ok) {
      setBranches(brRes.data)
    }
  }, [client, connState])

  const refreshData = useCallback(
    async (targetTaskId?: string) => {
      if (!client || connState !== 'connected') {
        return
      }
      const [snapRes, projRes] = await Promise.all([
        fetchMobileTeamSnapshot(client, targetTaskId ?? detailTaskId ?? undefined),
        fetchMobileTeamProjects(client)
      ])
      if (snapRes.ok) {
        setSnapshot(snapRes.data)
        setLastRpcError(null)
      } else {
        setLastRpcError(snapRes.error)
      }
      if (projRes.ok) {
        setProjects(projRes.data)
      }
      const tid = targetTaskId || detailTaskId || (snapRes.ok ? snapRes.data.selectedTaskId : null)
      if (tid && open) {
        const pRes = await fetchMobileTeamPlanBundle(client, tid)
        if (pRes.ok) {
          setPlanBundle(pRes.data)
        }
      }
    },
    [client, connState, detailTaskId, open]
  )

  useEffect(() => {
    if (!client || connState !== 'connected') {
      return
    }
    void refreshData()
    const timer = setInterval(() => void refreshData(), open ? 4000 : 15000)
    return () => clearInterval(timer)
  }, [client, connState, open, refreshData])

  useEffect(() => {
    if (!client || connState !== 'connected' || !open) {
      return
    }
    if (tab === 'branches') {
      void refreshBranches()
    } else if (tab === 'new') {
      void fetchMobileFrameworkSync(client).then((r) =>
        r.ok ? setSyncOverview(r.data) : undefined
      )
    }
  }, [client, connState, open, tab, refreshBranches])

  const archivedSet = new Set(projects?.archivedTaskIds ?? [])
  const visibleTasks = (snapshot?.tasks ?? []).filter((t) => !archivedSet.has(t.id))
  const unmergedBranches = (branches?.items ?? []).filter(
    (b) => b.status === 'unmerged' || b.unappliedCount > 0
  )
  const attentionCount = (snapshot?.interventions.length ?? 0) + unmergedBranches.length
  const currentProject = projects?.projects.find((p) => p.repoPath === projects.currentRepoPath)
  const selectedTask = detailTaskId ? visibleTasks.find((t) => t.id === detailTaskId) : undefined

  const handleOpenTask = async (taskId: string) => {
    if (!client) {
      return
    }
    setDetailTaskId(taskId)
    setPlanBundle(null)
    setBusy(true)
    await selectMobileTeamTask(client, taskId)
    await refreshData(taskId)
    setBusy(false)
  }

  const handleSendCli = async (line: string) => {
    if (!client) {
      return
    }
    setBusy(true)
    const res = await runMobileTeamCli(client, line)
    setNotice(
      res.ok && res.data.ok
        ? '已送达 Mac 钢铁侠 Kiro 主控'
        : res.ok
          ? res.data.error || '指令失败'
          : res.error
    )
    await refreshData(detailTaskId ?? undefined)
    setBusy(false)
  }

  const runTaskLaunch = async (
    runner: () => Promise<
      | { ok: true; data: { ok: boolean; taskId?: string | null; error?: string } }
      | { ok: false; error: string }
    >,
    failFallback: string,
    successMsg: string
  ): Promise<void> => {
    setBusy(true)
    setCreateError(null)
    const res = await runner()
    if (!res.ok || !res.data.ok) {
      setCreateError(res.ok ? res.data.error || failFallback : res.error)
      setBusy(false)
      return
    }
    setTab('tasks')
    if (res.data.taskId) {
      setDetailTaskId(res.data.taskId)
      await refreshData(res.data.taskId)
    } else {
      await refreshData()
    }
    setNotice(successMsg)
    setBusy(false)
  }

  const handleCreateTask = (input: TeamHubCreateTaskInput) =>
    client
      ? runTaskLaunch(
          () => createMobileTeamTask(client, input),
          '创建失败',
          '已为所选项目新开独立 Kiro 会话'
        )
      : Promise.resolve()

  const handleLaunchSync = (input: TeamHubLaunchSyncInput) =>
    client
      ? runTaskLaunch(
          () => launchMobileFrameworkSync(client, input),
          '发起框架同步失败',
          '已开启固定框架同步 Kiro 会话'
        )
      : Promise.resolve()

  const handleMergeBranch = async (item: TeamHubBranchWorktreeItem) => {
    if (!client || !branches?.repoPath || !item.branch) {
      return
    }
    setBusy(true)
    const mRes = await mergeMobileWorktreeBranch(client, branches.repoPath, item.branch)
    if (mRes.ok && mRes.data.ok && !item.isActiveLocked && item.dirtyCount === 0) {
      await removeMobileWorktreeBranch(client, {
        repoPath: branches.repoPath,
        worktreePath: item.path,
        branch: item.branch,
        orcaManaged: item.orcaManaged,
        deleteBranch: true,
        force: false,
        squashMerged: item.status === 'squash-merged'
      })
    }
    setNotice(mRes.ok ? mRes.data.message : mRes.error)
    await refreshBranches()
    await refreshData()
    setBusy(false)
  }

  const bannerSubText =
    connState !== 'connected'
      ? '等待连接 Mac 饼饼...'
      : lastRpcError
        ? `同步重试中：${lastRpcError.slice(0, 36)}`
        : snapshot
          ? `${currentProject?.name || '未选择项目'} · ${visibleTasks.length} 个会话任务`
          : '正在同步 4-Agent Team 会话...'

  return (
    <>
      <Pressable
        onPress={() => {
          setOpen(true)
          void refreshData()
          void refreshBranches()
        }}
        style={styles.banner}
        accessibilityRole="button"
      >
        <View style={styles.bannerLeft}>
          <View style={styles.bannerIcon}>
            <Sparkles size={15} color="#f59e0b" />
          </View>
          <View style={styles.bannerTextWrap}>
            <Text style={styles.bannerTitle} numberOfLines={1}>
              饼饼 · Team 编排中枢
            </Text>
            <Text style={styles.bannerSub} numberOfLines={1}>
              {bannerSubText}
            </Text>
          </View>
        </View>
        <View style={styles.bannerRight}>
          {attentionCount > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{attentionCount} 待处理</Text>
            </View>
          ) : null}
          <ChevronRight size={16} color={styles.mutedIcon.color} />
        </View>
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          {detailTaskId ? (
            <MobileTeamHubDetail
              client={client}
              task={selectedTask}
              snapshot={snapshot}
              planBundle={planBundle}
              projectName={
                projects?.taskProjectMap[detailTaskId]?.split('/').pop() ||
                currentProject?.name ||
                null
              }
              busy={busy}
              onBack={() => setDetailTaskId(null)}
              onSendCli={handleSendCli}
              onNotice={setNotice}
            />
          ) : (
            <View style={styles.modalBody}>
              <View style={styles.modalHeader}>
                <View style={styles.headerTitleRow}>
                  <Sparkles size={16} color="#f59e0b" />
                  <Text style={styles.modalTitle}>饼饼 · Team Studio</Text>
                </View>
                <View style={styles.headerActions}>
                  <Pressable
                    onPress={() => void refreshData()}
                    style={styles.iconBtn}
                    accessibilityRole="button"
                  >
                    <RefreshCw size={16} color={styles.iconColor.color} />
                  </Pressable>
                  <Pressable
                    onPress={() => setOpen(false)}
                    style={styles.iconBtn}
                    accessibilityRole="button"
                  >
                    <X size={18} color={styles.iconColor.color} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.navTabs}>
                {(
                  [
                    ['tasks', `任务 (${visibleTasks.length})`],
                    ['branches', `分支验收 (${unmergedBranches.length})`],
                    ['new', '+ 新任务']
                  ] as [ActiveTab, string][]
                ).map(([id, label]) => (
                  <Pressable
                    key={id}
                    onPress={() => setTab(id)}
                    style={[styles.navTab, tab === id && styles.navTabActive]}
                  >
                    <Text style={[styles.navTabText, tab === id && styles.navTabTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {notice ? (
                <Pressable onPress={() => setNotice(null)} style={styles.noticeBar}>
                  <Text style={styles.noticeText}>{notice}</Text>
                </Pressable>
              ) : null}

              {tab === 'new' ? (
                <MobileTeamHubNewTask
                  client={client}
                  projectsOverview={projects}
                  syncOverview={syncOverview}
                  creating={busy}
                  error={createError}
                  onSubmit={handleCreateTask}
                  onLaunchSync={handleLaunchSync}
                  onTakenOver={(tid, msg) => {
                    setTab('tasks')
                    if (tid) {
                      setDetailTaskId(tid)
                    }
                    setNotice(msg)
                    void refreshData(tid ?? undefined)
                  }}
                />
              ) : tab === 'branches' ? (
                <MobileTeamHubBranchesTab
                  branches={branches}
                  unmergedBranches={unmergedBranches}
                  busy={busy}
                  onMergeBranch={handleMergeBranch}
                />
              ) : (
                <ScrollView style={styles.listScroll} contentContainerStyle={styles.listContent}>
                  {projects && projects.projects.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.projStrip}
                    >
                      {projects.projects.map((p) => {
                        const active = p.repoPath === projects.currentRepoPath
                        return (
                          <Pressable
                            key={p.repoPath}
                            onPress={async () => {
                              if (!client) {
                                return
                              }
                              const res = await setMobileActiveProject(client, p.repoPath)
                              if (res.ok) {
                                setProjects(res.data)
                                void refreshData()
                              }
                            }}
                            style={[styles.projChip, active && styles.projChipActive]}
                          >
                            <FolderGit2
                              size={12}
                              color={active ? '#f59e0b' : styles.mutedIcon.color}
                            />
                            <Text
                              style={[styles.projChipText, active && styles.projChipTextActive]}
                            >
                              {p.name}
                            </Text>
                          </Pressable>
                        )
                      })}
                    </ScrollView>
                  ) : null}

                  {visibleTasks.map((task) => {
                    const mappedRepo = projects?.taskProjectMap[task.id]
                    return (
                      <Pressable
                        key={task.id}
                        onPress={() => void handleOpenTask(task.id)}
                        style={styles.taskCard}
                      >
                        <View style={styles.taskTop}>
                          <Text style={styles.taskName} numberOfLines={1}>
                            {task.name || task.idShort || task.id}
                          </Text>
                          <Text style={styles.taskStatus}>{task.status}</Text>
                        </View>
                        <Text style={styles.taskSub} numberOfLines={2}>
                          {task.title}
                        </Text>
                        {mappedRepo ? (
                          <Text style={styles.taskProject}>{mappedRepo.split('/').pop()}</Text>
                        ) : null}
                      </Pressable>
                    )
                  })}
                </ScrollView>
              )}
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </>
  )
}
