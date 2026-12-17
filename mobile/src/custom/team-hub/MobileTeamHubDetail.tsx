import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { ArrowLeft, CheckCircle2, FileText, RotateCcw, Send, Terminal } from 'lucide-react-native'
import type {
  TeamHubAgentId,
  TeamHubBoardSnapshot,
  TeamHubPlanBundle,
  TeamHubTaskCard
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { useThemedStyles } from '../../theme/themed-styles'
import { MobileTeamHubLogsTab, parseMobileTsMs } from './MobileTeamHubLogsTab'
import { MobileTeamHubModelsModal } from './MobileTeamHubModelsModal'
import { mobileTeamHubDetailStyles } from './mobile-team-hub-styles'

type MobileTeamHubDetailProps = {
  client: RpcClient | null
  task: TeamHubTaskCard | undefined
  snapshot: TeamHubBoardSnapshot | null
  planBundle: TeamHubPlanBundle | null
  projectName: string | null
  busy: boolean
  onBack: () => void
  onSendCli: (line: string) => Promise<void>
  onNotice?: (msg: string) => void
}

const AGENT_LABELS: { id: TeamHubAgentId; label: string; color: string }[] = [
  { id: 'kiro', label: '钢铁侠', color: '#f59e0b' },
  { id: 'antigravity', label: '美队', color: '#8b5cf6' },
  { id: 'codex', label: '雷神', color: '#3b82f6' },
  { id: 'cursor', label: '浩克', color: '#10b981' }
]

export function MobileTeamHubDetail({
  client,
  task,
  snapshot,
  planBundle,
  projectName,
  busy,
  onBack,
  onSendCli,
  onNotice
}: MobileTeamHubDetailProps) {
  const styles = useThemedStyles(mobileTeamHubDetailStyles)
  const [subTab, setSubTab] = useState<'chat' | 'docs' | 'logs'>('chat')
  const [modelAgent, setModelAgent] = useState<TeamHubAgentId | null>(null)
  const [draft, setDraft] = useState('')

  const selectedId = task?.id || snapshot?.selectedTaskId || ''
  const scopedKiro =
    snapshot?.kiroSession && (!selectedId || snapshot.kiroSession.taskId === selectedId)
      ? snapshot.kiroSession
      : null
  const scopedPlans =
    planBundle && (!selectedId || planBundle.taskId === selectedId) ? planBundle : null
  const turns = scopedKiro?.turns ?? []
  const docs = (scopedPlans?.documents ?? []).filter(
    (d) => !d.name.endsWith('-conversation.md') && !d.name.includes('-spec-')
  )
  const hasPlanGate =
    (snapshot?.interventions ?? []).some((i) => !i.taskId || i.taskId === selectedId) ||
    docs.some((d) => d.name.includes('-plan') || d.name.includes('-diagnosis'))

  const handleSend = async () => {
    const text = draft.trim()
    if (!text || busy) {
      return
    }
    setDraft('')
    await onSendCli(text)
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button">
          <ArrowLeft size={18} color={styles.iconColor.color} />
          <Text style={styles.backText}>任务列表</Text>
        </Pressable>
        <View style={styles.titleBox}>
          <Text style={styles.title} numberOfLines={1}>
            {task?.name || task?.title || selectedId || '任务详情'}
          </Text>
          {projectName ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              项目：{projectName} · {turns.length} 轮对话
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.agentStrip}>
        {AGENT_LABELS.map((ag) => {
          const out = snapshot?.agentOutputs.find((o) => o.id === ag.id)
          const wk = snapshot?.workers.find((w) => w.agent.toLowerCase() === ag.id)
          const st = (
            out?.status && out.status !== 'none'
              ? out.status
              : wk?.dispatchStatus || wk?.workerState || task?.agents[ag.id]?.status || 'idle'
          ).toLowerCase()
          const active =
            ag.id === 'kiro'
              ? Boolean(scopedKiro?.turnOpen)
              : Boolean(out?.live || st === 'active' || st === 'working' || st === 'dispatched')
          const done =
            st === 'done' ||
            st === 'succeeded' ||
            st === 'completed' ||
            Boolean(wk?.lastMail?.body) ||
            (ag.id === 'kiro' && turns.length > 0 && !active)
          return (
            <Pressable key={ag.id} onPress={() => setModelAgent(ag.id)} style={styles.agentPill}>
              <View
                style={[
                  styles.agentDot,
                  { backgroundColor: active || done ? ag.color : '#6b7280' }
                ]}
              />
              <Text style={styles.agentLabel}>{ag.label}</Text>
              <Text style={styles.agentState}>
                {active ? '执行中' : done ? '已完成' : '调模型'}
              </Text>
            </Pressable>
          )
        })}
      </View>

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => setSubTab('chat')}
          style={[styles.tabBtn, subTab === 'chat' && styles.tabBtnActive]}
        >
          <Text style={[styles.tabText, subTab === 'chat' && styles.tabTextActive]}>
            对话进展 ({turns.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('docs')}
          style={[styles.tabBtn, subTab === 'docs' && styles.tabBtnActive]}
        >
          <FileText size={13} color={subTab === 'docs' ? '#f59e0b' : styles.mutedIcon.color} />
          <Text style={[styles.tabText, subTab === 'docs' && styles.tabTextActive]}>
            方案 ({docs.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('logs')}
          style={[styles.tabBtn, subTab === 'logs' && styles.tabBtnActive]}
        >
          <Terminal size={13} color={subTab === 'logs' ? '#f59e0b' : styles.mutedIcon.color} />
          <Text style={[styles.tabText, subTab === 'logs' && styles.tabTextActive]}>日志/Diff</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {subTab === 'chat' ? (
          <>
            {(() => {
              const items: (
                | { kind: 'turn'; id: string; sortMs: number; turn: (typeof turns)[number] }
                | {
                    kind: 'worker'
                    id: string
                    sortMs: number
                    worker: NonNullable<typeof snapshot>['workers'][number]
                    live: boolean
                    liveScreen: string
                  }
              )[] = []
              turns.slice(-24).forEach((turn, idx) => {
                items.push({
                  kind: 'turn',
                  id: `t-${turn.id}-${idx}`,
                  sortMs: turn.startedAtMs ?? idx * 1000,
                  turn
                })
              })
              const maxTurnMs = items.reduce((mx, it) => Math.max(mx, it.sortMs), 0)
              ;(snapshot?.workers ?? []).forEach((w, idx) => {
                const out = snapshot?.agentOutputs.find((o) => o.id === w.agent.toLowerCase())
                const live = Boolean(
                  (out?.live && (!out.dispatchId || out.dispatchId === w.dispatchId)) ||
                  w.dispatchStatus === 'dispatched' ||
                  w.workerState === 'working'
                )
                if (!live && !w.lastMail?.body?.trim() && !w.outputPreview?.trim()) {
                  return
                }
                const sortMs = live
                  ? Math.max(maxTurnMs + 1, Date.now())
                  : (parseMobileTsMs(w.lastMail?.at) ??
                    parseMobileTsMs(w.lastOutputAt) ??
                    maxTurnMs + idx + 1)
                items.push({
                  kind: 'worker',
                  id: `w-${w.dispatchId || w.taskId || w.agent}-${idx}`,
                  sortMs,
                  worker: w,
                  live,
                  liveScreen: out?.liveScreen || ''
                })
              })
              items.sort((a, b) => {
                const diff = a.sortMs - b.sortMs
                if (Math.abs(diff) <= 1500) {
                  const aWake = a.kind === 'turn' && a.turn.userPrompt.includes('自动唤醒')
                  const bWake = b.kind === 'turn' && b.turn.userPrompt.includes('自动唤醒')
                  if (a.kind === 'worker' && bWake) {
                    return -1
                  }
                  if (b.kind === 'worker' && aWake) {
                    return 1
                  }
                }
                return diff
              })
              if (items.length === 0) {
                return (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>
                      {task?.title || '该任务暂无独立对话记录，可在下方直接向钢铁侠 Kiro 跟进。'}
                    </Text>
                  </View>
                )
              }
              return items.map((entry) => {
                if (entry.kind === 'turn') {
                  const { turn } = entry
                  const isWake = turn.userPrompt.includes('自动唤醒')
                  return (
                    <View key={entry.id} style={styles.turnWrap}>
                      {turn.userPrompt ? (
                        isWake ? (
                          <Text style={styles.metaText}>
                            ── {turn.startedAt} · 自动唤醒钢铁侠总控 ──
                          </Text>
                        ) : (
                          <View style={styles.userBubble}>
                            <Text style={styles.metaText}>
                              第 {turn.index} 轮 · {turn.startedAt}
                            </Text>
                            <Text style={styles.userText}>{turn.userPrompt}</Text>
                          </View>
                        )
                      ) : null}
                      <View style={styles.kiroCard}>
                        <View style={styles.kiroHeader}>
                          <Text style={styles.kiroName}>钢铁侠 · Kiro</Text>
                          <Text style={styles.metaText}>
                            {turn.running
                              ? `执行中 (${turn.steps.length} 步)`
                              : `${turn.steps.length} 步 · ${turn.endedAt || '完成'}`}
                          </Text>
                        </View>
                        <Text style={styles.kiroBody}>
                          {turn.assistantReply ||
                            (turn.running
                              ? '正在推理与执行工具，完成后自动同步...'
                              : '（本轮无文本结论）')}
                        </Text>
                      </View>
                    </View>
                  )
                }
                const { worker: w, live, liveScreen } = entry
                const ag = AGENT_LABELS.find((a) => a.id === w.agent.toLowerCase())
                return (
                  <View
                    key={entry.id}
                    style={[
                      styles.kiroCard,
                      { borderLeftWidth: 3, borderLeftColor: ag?.color || '#3b82f6' }
                    ]}
                  >
                    <View style={styles.kiroHeader}>
                      <Text style={[styles.kiroName, { color: ag?.color || '#3b82f6' }]}>
                        {ag?.label || w.agent}
                      </Text>
                      <Text style={styles.metaText}>
                        {live
                          ? '正在执行中'
                          : w.lastMail?.at ||
                            (w.lastMail ? '已交付结果' : w.workerState || '已完成')}
                      </Text>
                    </View>
                    {w.lastMail?.subject ? (
                      <Text style={styles.agentLabel}>{w.lastMail.subject}</Text>
                    ) : null}
                    <Text style={styles.kiroBody}>
                      {w.lastMail?.body ||
                        (live
                          ? (liveScreen || w.outputPreview || '正在执行中...').slice(-400)
                          : w.outputPreview || '该阶段已完成')}
                    </Text>
                  </View>
                )
              })
            })()}

            {hasPlanGate ? (
              <View style={styles.gateCard}>
                <Text style={styles.gateTitle}>快捷拍板操作</Text>
                <View style={styles.gateBtns}>
                  <Pressable
                    disabled={busy}
                    onPress={() => void onSendCli('--start-stage exec')}
                    style={styles.approveBtn}
                  >
                    <CheckCircle2 size={14} color="#ffffff" />
                    <Text style={styles.approveBtnText}>批准交雷神执行</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => void onSendCli('--start-stage plan')}
                    style={styles.rejectBtn}
                  >
                    <RotateCcw size={14} color={styles.iconColor.color} />
                    <Text style={styles.rejectBtnText}>退回美队改方案</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </>
        ) : subTab === 'logs' ? (
          <MobileTeamHubLogsTab client={client} taskId={selectedId} snapshot={snapshot} />
        ) : docs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>当前任务下暂无方案或诊断文档。</Text>
          </View>
        ) : (
          docs.map((doc) => (
            <View key={doc.path} style={styles.kiroCard}>
              <Text style={styles.kiroName}>
                {doc.tag} · {doc.name}
              </Text>
              <Text style={styles.docBody}>{doc.content.slice(0, 6000)}</Text>
            </View>
          ))
        )}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          placeholder="输入跟进指示发送给钢铁侠 Kiro..."
          placeholderTextColor={styles.mutedIcon.color}
          style={styles.input}
        />
        <Pressable
          disabled={busy || !draft.trim()}
          onPress={() => void handleSend()}
          style={[styles.sendBtn, (busy || !draft.trim()) && styles.sendBtnDisabled]}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Send size={16} color="#ffffff" />
          )}
        </Pressable>
      </View>
      <MobileTeamHubModelsModal
        visible={modelAgent !== null}
        client={client}
        initialAgent={modelAgent || 'codex'}
        onClose={() => setModelAgent(null)}
        onNotice={onNotice}
      />
    </View>
  )
}
