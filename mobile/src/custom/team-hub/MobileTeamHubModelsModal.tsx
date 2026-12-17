import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Check, Cpu, X } from 'lucide-react-native'
import type {
  TeamHubAgentId,
  TeamHubModelConfigSnapshot
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { fetchMobileModelConfig, saveMobileModelConfig } from './mobile-team-hub-rpc'

type MobileTeamHubModelsModalProps = {
  visible: boolean
  client: RpcClient | null
  initialAgent: TeamHubAgentId
  onClose: () => void
  onNotice?: (msg: string) => void
}

const LABELS: Record<TeamHubAgentId, string> = {
  kiro: '钢铁侠 · Kiro',
  antigravity: '美队 · Antigravity',
  codex: '雷神 · Codex',
  cursor: '浩克 · Cursor'
}

export function MobileTeamHubModelsModal({
  visible,
  client,
  initialAgent,
  onClose,
  onNotice
}: MobileTeamHubModelsModalProps) {
  const styles = useThemedStyles(sheet)
  const [overrideAgent, setOverrideAgent] = useState<TeamHubAgentId | null>(null)
  const [cfg, setCfg] = useState<TeamHubModelConfigSnapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const agent = overrideAgent ?? initialAgent
  const handleClose = () => {
    setOverrideAgent(null)
    onClose()
  }

  const load = useCallback(async () => {
    if (!client || !visible) {
      return
    }
    setLoading(true)
    const res = await fetchMobileModelConfig(client, false)
    if (res.ok) {
      setCfg(res.data)
    }
    setLoading(false)
  }, [client, visible])

  useEffect(() => {
    void load()
  }, [load])

  const catalog = cfg?.catalogs[agent]
  const current = cfg?.agents[agent]
  const activeModel = catalog?.models.find((m) => m.id === current?.model)

  const handleApply = async (model: string, effort: string) => {
    if (!client || saving) {
      return
    }
    setSaving(true)
    const res = await saveMobileModelConfig(client, {
      scope: 'global',
      agent,
      model,
      effort,
      applyLive: true
    })
    if (res.ok) {
      setCfg(res.data)
      onNotice?.(`已切换 ${LABELS[agent]} → ${model}${effort ? ` / ${effort}` : ''}`)
    }
    setSaving(false)
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headRow}>
            <Cpu size={16} color="#f59e0b" />
            <Text style={styles.title}>远程切换 Agent 模型与强度</Text>
          </View>
          <Pressable onPress={handleClose} style={styles.closeBtn}>
            <X size={18} color={styles.title.color} />
          </Pressable>
        </View>

        <View style={styles.tabs}>
          {(['kiro', 'antigravity', 'codex', 'cursor'] as TeamHubAgentId[]).map((id) => (
            <Pressable
              key={id}
              onPress={() => setOverrideAgent(id)}
              style={[styles.tab, agent === id && styles.tabOn]}
            >
              <Text style={[styles.tabText, agent === id && styles.tabTextOn]}>
                {LABELS[id].split(' · ')[0]}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {loading ? (
            <ActivityIndicator color="#f59e0b" />
          ) : (
            <>
              <Text style={styles.section}>{LABELS[agent]} 模型列表</Text>
              {(catalog?.models ?? []).map((m) => {
                const picked = current?.model === m.id
                return (
                  <Pressable
                    key={m.id}
                    disabled={saving}
                    onPress={() =>
                      void handleApply(m.id, m.defaultEffort || m.efforts[0]?.value || '')
                    }
                    style={[styles.card, picked && styles.cardOn]}
                  >
                    <View style={styles.cardInfo}>
                      <Text style={styles.cardTitle}>{m.label || m.id}</Text>
                      <Text style={styles.cardSub}>{m.id}</Text>
                    </View>
                    {picked ? <Check size={16} color="#f59e0b" /> : null}
                  </Pressable>
                )
              })}

              {activeModel && activeModel.efforts.length > 0 ? (
                <>
                  <Text style={styles.section}>推理强度</Text>
                  <View style={styles.effortRow}>
                    {activeModel.efforts.map((ef) => {
                      const on = current?.effort === ef.value
                      return (
                        <Pressable
                          key={ef.value}
                          disabled={saving}
                          onPress={() => void handleApply(activeModel.id, ef.value)}
                          style={[styles.effortChip, on && styles.cardOn]}
                        >
                          <Text style={[styles.effortText, on && styles.tabTextOn]}>
                            {ef.label || ef.value}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </>
              ) : null}
            </>
          )}
        </ScrollView>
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  closeBtn: { padding: 6 },
  tabs: { flexDirection: 'row', gap: 6, padding: 12 },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  tabOn: { borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.14)' },
  tabText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  tabTextOn: { color: '#f59e0b' },
  body: { padding: 14, gap: 8 },
  section: { fontSize: 12.5, fontWeight: '700', color: colors.textPrimary, marginTop: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 10,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  cardOn: { borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.12)' },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 13.5, fontWeight: '600', color: colors.textPrimary },
  cardSub: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  effortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  effortChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  effortText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary }
}))
