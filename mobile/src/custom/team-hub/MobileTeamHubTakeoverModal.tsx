import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowRightLeft, RefreshCw, Rocket, X } from 'lucide-react-native'
import type {
  TeamHubTakeoverContextMode,
  TeamHubTakeoverSessionRef
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { fetchMobileAiVaultSessions, takeoverMobileAgentSession } from './mobile-team-hub-rpc'

type MobileTeamHubTakeoverModalProps = {
  visible: boolean
  client: RpcClient | null
  defaultProjectPath: string
  onClose: () => void
  onTakenOver: (taskId: string | null, message: string) => void
}

export function MobileTeamHubTakeoverModal({
  visible,
  client,
  defaultProjectPath,
  onClose,
  onTakenOver
}: MobileTeamHubTakeoverModalProps) {
  const styles = useThemedStyles(sheet)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sessions, setSessions] = useState<TeamHubTakeoverSessionRef[]>([])
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [contextMode, setContextMode] = useState<TeamHubTakeoverContextMode>('focused')
  const [instruction, setInstruction] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!client || !visible) {
      return
    }
    setLoading(true)
    setError(null)
    const res = await fetchMobileAiVaultSessions(client)
    if (res.ok) {
      const sorted = [...(res.data.sessions || [])].sort(
        (a, b) => Date.parse(b.modifiedAt || '0') - Date.parse(a.modifiedAt || '0')
      )
      setSessions(sorted)
    } else {
      setError(res.error)
    }
    setLoading(false)
  }, [client, visible])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      return sessions
    }
    return sessions.filter((s) => `${s.title} ${s.agent} ${s.cwd || ''}`.toLowerCase().includes(q))
  }, [sessions, query])

  const selected = (selectedId ? filtered.find((s) => s.id === selectedId) : undefined) ?? null

  const handleConfirm = async () => {
    if (!client || !selected || submitting) {
      return
    }
    setSubmitting(true)
    setError(null)
    const res = await takeoverMobileAgentSession(client, {
      session: selected,
      projectPath: selected.cwd || defaultProjectPath,
      targetMode: 'team',
      taskMode: 'standard',
      contextMode,
      instruction: instruction.trim() || undefined
    })
    setSubmitting(false)
    if (!res.ok || !res.data.ok) {
      setError(res.ok ? res.data.error || '接管失败' : res.error)
      return
    }
    setSelectedId(null)
    setInstruction('')
    onClose()
    onTakenOver(res.data.taskId ?? null, res.data.message || '已接管该会话')
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headRow}>
            <ArrowRightLeft size={16} color="#38bdf8" />
            <Text style={styles.title}>接管其他 Agent 会话</Text>
          </View>
          <View style={styles.headRow}>
            <Pressable onPress={() => void load()} style={styles.iconBtn}>
              <RefreshCw size={15} color={styles.title.color} />
            </Pressable>
            <Pressable onPress={onClose} style={styles.iconBtn}>
              <X size={18} color={styles.title.color} />
            </Pressable>
          </View>
        </View>

        <View style={styles.searchWrap}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="搜会话标题 / App / 项目..."
            placeholderTextColor={styles.muted.color}
            style={styles.searchInput}
          />
        </View>

        {error ? <Text style={styles.errText}>{error}</Text> : null}

        <ScrollView contentContainerStyle={styles.list}>
          {loading && sessions.length === 0 ? (
            <ActivityIndicator color="#38bdf8" />
          ) : (
            filtered.slice(0, 40).map((s) => {
              const on = selected?.id === s.id
              return (
                <Pressable
                  key={s.id}
                  onPress={() => setSelectedId(s.id)}
                  style={[styles.card, on && styles.cardOn]}
                >
                  <Text style={styles.agent}>
                    {s.agentLabel || s.agent} · {s.messageCount} 消息
                  </Text>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {s.title}
                  </Text>
                  <Text style={styles.cardPath} numberOfLines={1}>
                    {s.cwd || '未知目录'}
                  </Text>
                </Pressable>
              )
            })
          )}
        </ScrollView>

        {selected ? (
          <View style={styles.footer}>
            <View style={styles.modeRow}>
              {(['focused', 'full'] as TeamHubTakeoverContextMode[]).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setContextMode(m)}
                  style={[styles.modeBtn, contextMode === m && styles.cardOn]}
                >
                  <Text style={styles.modeText}>
                    {m === 'focused' ? '聚焦模式（推荐）' : '全量通读'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={instruction}
              onChangeText={setInstruction}
              placeholder="接管后指令（选填）..."
              placeholderTextColor={styles.muted.color}
              style={styles.searchInput}
            />
            <Pressable
              disabled={submitting}
              onPress={() => void handleConfirm()}
              style={[styles.submitBtn, submitting && styles.disabled]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Rocket size={15} color="#fff" />
              )}
              <Text style={styles.submitText}>
                {submitting ? '正在打包接管...' : '交由 4-Agent 接管继续'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  )
}

const sheet = themedStyleSheet((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bgBase },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  iconBtn: { padding: 6 },
  muted: { color: colors.textMuted },
  searchWrap: { padding: 12, paddingBottom: 6 },
  searchInput: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.textPrimary
  },
  errText: { color: '#f87171', fontSize: 12, paddingHorizontal: 14, paddingBottom: 6 },
  list: { padding: 12, gap: 8 },
  card: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    padding: 11,
    gap: 3
  },
  cardOn: { borderColor: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.12)' },
  agent: { fontSize: 11, fontWeight: '700', color: '#38bdf8' },
  cardTitle: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  cardPath: { fontSize: 10.5, color: colors.textMuted },
  footer: {
    padding: 12,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel
  },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  modeText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingVertical: 11
  },
  disabled: { opacity: 0.5 },
  submitText: { fontSize: 13.5, fontWeight: '700', color: '#fff' }
}))
