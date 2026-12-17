import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { FileDiff, RefreshCw } from 'lucide-react-native'
import type {
  TeamHubAgentId,
  TeamHubBoardSnapshot,
  TeamHubWorkerDiffResult
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { fetchMobileAgentLog, fetchMobileWorktreeDiff } from './mobile-team-hub-rpc'

export function parseMobileTsMs(raw: string | null | undefined): number | null {
  const text = (raw || '').trim()
  if (!text) {
    return null
  }
  const m = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text)
  if (m) {
    const now = new Date()
    let yr = now.getFullYear()
    const cand = new Date(
      yr,
      Number(m[1]) - 1,
      Number(m[2]),
      Number(m[3]),
      Number(m[4]),
      Number(m[5] || 0)
    )
    if (cand.getTime() - now.getTime() > 14 * 86400_000) {
      yr -= 1
    }
    return new Date(
      yr,
      Number(m[1]) - 1,
      Number(m[2]),
      Number(m[3]),
      Number(m[4]),
      Number(m[5] || 0)
    ).getTime()
  }
  const ms = Date.parse(text)
  return Number.isNaN(ms) ? null : ms
}

type MobileTeamHubLogsTabProps = {
  client: RpcClient | null
  taskId: string
  snapshot: TeamHubBoardSnapshot | null
}

const AGENTS: { id: TeamHubAgentId; label: string }[] = [
  { id: 'kiro', label: '钢铁侠' },
  { id: 'antigravity', label: '美队' },
  { id: 'codex', label: '雷神' },
  { id: 'cursor', label: '浩克' }
]

export function MobileTeamHubLogsTab({ client, taskId, snapshot }: MobileTeamHubLogsTabProps) {
  const styles = useThemedStyles(sheet)
  const [agent, setAgent] = useState<TeamHubAgentId>('codex')
  const [loading, setLoading] = useState(false)
  const [logText, setLogText] = useState('')
  const [diff, setDiff] = useState<TeamHubWorkerDiffResult | null>(null)

  const workerPath =
    snapshot?.workers.find((w) => w.agent.toLowerCase() === agent)?.worktreePath || null

  const load = useCallback(async () => {
    if (!client || !taskId) {
      return
    }
    setLoading(true)
    const [logRes, diffRes] = await Promise.all([
      fetchMobileAgentLog(client, taskId, agent),
      workerPath ? fetchMobileWorktreeDiff(client, workerPath) : Promise.resolve(null)
    ])
    if (logRes.ok && logRes.data.ok) {
      setLogText((logRes.data.transcript || logRes.data.lines.join('\n')).slice(-5000))
    } else {
      const live = snapshot?.agentOutputs.find((o) => o.id === agent)?.liveScreen || ''
      setLogText(live ? live.slice(-5000) : '暂无该 Agent 日志输出。')
    }
    setDiff(diffRes?.ok && diffRes.data.ok ? diffRes.data : null)
    setLoading(false)
  }, [client, taskId, agent, workerPath, snapshot?.agentOutputs])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {AGENTS.map((a) => (
          <Pressable
            key={a.id}
            onPress={() => setAgent(a.id)}
            style={[styles.chip, agent === a.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, agent === a.id && styles.chipTextActive]}>
              {a.label}
            </Text>
          </Pressable>
        ))}
        <Pressable onPress={() => void load()} style={styles.refreshBtn}>
          {loading ? (
            <ActivityIndicator size="small" color="#f59e0b" />
          ) : (
            <RefreshCw size={14} color="#f59e0b" />
          )}
        </Pressable>
      </View>

      {diff && diff.files.length > 0 ? (
        <View style={styles.diffBox}>
          <View style={styles.diffHead}>
            <FileDiff size={13} color="#38bdf8" />
            <Text style={styles.diffTitle}>
              Diff：{diff.files.length} 文件 · +{diff.totalAdditions} / -{diff.totalDeletions}
            </Text>
          </View>
          {diff.files.slice(0, 12).map((f) => (
            <Text key={f.path} style={styles.diffLine} numberOfLines={1}>
              [{f.status}] {f.path} (+{f.additions}/-{f.deletions})
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.termBox}>
        <Text style={styles.termText}>{logText || '暂无日志'}</Text>
      </View>
    </View>
  )
}

const sheet = themedStyleSheet((colors) => ({
  wrap: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel
  },
  chipActive: { borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.14)' },
  chipText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: '#f59e0b' },
  refreshBtn: { marginLeft: 'auto', padding: 6 },
  diffBox: {
    borderRadius: 10,
    padding: 10,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 4
  },
  diffHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  diffTitle: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  diffLine: { fontSize: 11, color: colors.textMuted, fontFamily: 'monospace' },
  termBox: { borderRadius: 10, padding: 10, backgroundColor: '#090e1a' },
  termText: { fontSize: 11, lineHeight: 16, color: '#cbd5e1', fontFamily: 'monospace' }
}))
