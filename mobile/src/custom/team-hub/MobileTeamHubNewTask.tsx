import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { ArrowRightLeft, Check, FolderGit2, GitCompareArrows, Rocket } from 'lucide-react-native'
import type {
  TeamHubCreateTaskInput,
  TeamHubFrameworkSyncOverview,
  TeamHubLaunchSyncInput,
  TeamHubProjectsOverview,
  TeamHubTaskMode
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { MobileTeamHubTakeoverModal } from './MobileTeamHubTakeoverModal'

type MobileTeamHubNewTaskProps = {
  client: RpcClient | null
  projectsOverview: TeamHubProjectsOverview | null
  syncOverview: TeamHubFrameworkSyncOverview | null
  creating: boolean
  error: string | null
  onSubmit: (input: TeamHubCreateTaskInput) => Promise<void>
  onLaunchSync: (input: TeamHubLaunchSyncInput) => Promise<void>
  onTakenOver: (taskId: string | null, message: string) => void
}

const MODES: { id: TeamHubTaskMode; label: string; desc: string }[] = [
  { id: 'standard', label: '标准研发', desc: '美队方案 → 雷神执行 → 浩克审查' },
  { id: 'quick', label: '快速直修', desc: '跳过重方案，直接定位修改与验证' },
  { id: 'readonly', label: '只读诊断', desc: '只查代码和日志出结论，不改文件' }
]

export function MobileTeamHubNewTask({
  client,
  projectsOverview,
  syncOverview,
  creating,
  error,
  onSubmit,
  onLaunchSync,
  onTakenOver
}: MobileTeamHubNewTaskProps) {
  const styles = useThemedStyles(stylesSheet)
  const projects = projectsOverview?.projects ?? []
  const [takeoverOpen, setTakeoverOpen] = useState(false)
  const [selectedRepo, setSelectedRepo] = useState(
    projectsOverview?.currentRepoPath || projects[0]?.repoPath || ''
  )
  const [mode, setMode] = useState<TeamHubTaskMode>('standard')
  const [shortName, setShortName] = useState('')
  const [prompt, setPrompt] = useState('')

  const effectiveRepo =
    selectedRepo || projectsOverview?.currentRepoPath || projects[0]?.repoPath || ''

  const handleSubmit = async () => {
    if (creating || !prompt.trim() || !effectiveRepo) {
      return
    }
    await onSubmit({
      projectPath: effectiveRepo,
      prompt: prompt.trim(),
      shortName: shortName.trim() || undefined,
      mode
    })
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Pressable
        disabled={creating || !client}
        onPress={() => setTakeoverOpen(true)}
        style={styles.projectCard}
      >
        <ArrowRightLeft size={16} color="#38bdf8" />
        <View style={styles.projectInfo}>
          <Text style={styles.projectName}>接管其他 Agent App 会话</Text>
          <Text style={styles.projectPath}>
            从 Antigravity / Codex / Cursor / Kiro / Claude 继承上下文
          </Text>
        </View>
      </Pressable>

      <MobileTeamHubTakeoverModal
        visible={takeoverOpen}
        client={client}
        defaultProjectPath={effectiveRepo || ''}
        onClose={() => setTakeoverOpen(false)}
        onTakenOver={onTakenOver}
      />

      {syncOverview && syncOverview.items.length > 0 ? (
        <View style={styles.list}>
          <Text style={styles.sectionTitle}>固定任务 · 框架同步</Text>
          {syncOverview.items.map(({ preset, live }) => (
            <Pressable
              key={preset.id}
              disabled={creating || !live.readyToRun}
              onPress={() => void onLaunchSync({ presetId: preset.id, mode: 'standard' })}
              style={[styles.projectCard, !live.readyToRun && styles.submitBtnDisabled]}
            >
              <GitCompareArrows size={15} color="#f59e0b" />
              <View style={styles.projectInfo}>
                <Text style={styles.projectName}>
                  {preset.name}
                  {live.lastTaskStatus === 'running'
                    ? '（运行中）'
                    : syncOverview.queue?.queuedPresetIds.includes(preset.id)
                      ? '（排队中）'
                      : typeof live.pendingSourceCount === 'number'
                        ? live.pendingSourceCount > 0
                          ? `（+${live.pendingSourceCount} 提交）`
                          : '（已对齐）'
                        : preset.kind === 'custom-sop'
                          ? '（SOP）'
                          : ''}
                </Text>
                <Text style={styles.projectPath} numberOfLines={1}>
                  {preset.targetRepoPath}
                </Text>
              </View>
              <Rocket size={15} color="#f59e0b" />
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>1. 选择开发项目</Text>
      <View style={styles.list}>
        {projects.map((p) => {
          const picked = p.repoPath === effectiveRepo
          return (
            <Pressable
              key={p.repoPath}
              disabled={creating}
              onPress={() => setSelectedRepo(p.repoPath)}
              style={[styles.projectCard, picked && styles.projectCardActive]}
            >
              <FolderGit2 size={15} color={picked ? '#f59e0b' : styles.mutedIcon.color} />
              <View style={styles.projectInfo}>
                <Text style={styles.projectName}>{p.name}</Text>
                <Text style={styles.projectPath} numberOfLines={1}>
                  {p.repoPath}
                </Text>
              </View>
              {picked ? <Check size={16} color="#f59e0b" /> : null}
            </Pressable>
          )
        })}
      </View>

      <Text style={styles.sectionTitle}>2. 选择协作模式</Text>
      <View style={styles.modeRow}>
        {MODES.map((m) => {
          const on = mode === m.id
          return (
            <Pressable
              key={m.id}
              disabled={creating}
              onPress={() => setMode(m.id)}
              style={[styles.modeCard, on && styles.projectCardActive]}
            >
              <Text style={[styles.modeLabel, on && styles.modeLabelActive]}>{m.label}</Text>
              <Text style={styles.modeDesc}>{m.desc}</Text>
            </Pressable>
          )
        })}
      </View>

      <Text style={styles.sectionTitle}>3. 填写新任务需求</Text>
      <TextInput
        value={shortName}
        editable={!creating}
        onChangeText={setShortName}
        placeholder="会话短名（选填，如：支付修复）"
        placeholderTextColor={styles.mutedIcon.color}
        style={styles.shortInput}
      />
      <TextInput
        value={prompt}
        editable={!creating}
        onChangeText={setPrompt}
        multiline
        placeholder="描述要解决的问题或目标，将为所选项目开启全新独立 Kiro 会话..."
        placeholderTextColor={styles.mutedIcon.color}
        style={styles.promptInput}
      />

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Pressable
        disabled={creating || !prompt.trim() || !effectiveRepo}
        onPress={() => void handleSubmit()}
        style={[
          styles.submitBtn,
          (creating || !prompt.trim() || !effectiveRepo) && styles.submitBtnDisabled
        ]}
      >
        {creating ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : (
          <Rocket size={16} color="#ffffff" />
        )}
        <Text style={styles.submitText}>
          {creating ? '正在 Mac 上开启新 Kiro 会话...' : '开启新 Kiro 会话并派发'}
        </Text>
      </Pressable>
    </ScrollView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  scroll: { flex: 1, backgroundColor: colors.bgBase },
  content: { padding: 14, gap: 12 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginTop: 4 },
  mutedIcon: { color: colors.textMuted },
  list: { gap: 8 },
  projectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 10,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  projectCardActive: { borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.1)' },
  projectInfo: { flex: 1 },
  projectName: { fontSize: 13.5, fontWeight: '600', color: colors.textPrimary },
  projectPath: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  modeRow: { gap: 8 },
  modeCard: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  modeLabel: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  modeLabelActive: { color: '#f59e0b' },
  modeDesc: { fontSize: 11.5, color: colors.textMuted, marginTop: 2 },
  shortInput: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: colors.textPrimary
  },
  promptInput: {
    minHeight: 110,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlignVertical: 'top'
  },
  errorBox: {
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    padding: 10
  },
  errorText: { fontSize: 12, color: '#f87171', lineHeight: 18 },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#d97706',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4
  },
  submitBtnDisabled: { opacity: 0.45 },
  submitText: { fontSize: 14, fontWeight: '700', color: '#ffffff' }
}))
