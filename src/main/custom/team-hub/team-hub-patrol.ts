import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type {
  TeamHubBoardSnapshot,
  TeamHubPatrolConfig,
  TeamHubPatrolRunResult
} from '../../../shared/custom/team-hub/team-hub-types'
import { getFrameworkSyncOverview } from './team-hub-sync-presets'

const DEFAULT_PATROL_FILE = join(homedir(), '.orca', 'team-patrol.json')

const DEFAULT_CONFIG: TeamHubPatrolConfig = {
  enabled: false,
  intervalMinutes: 180,
  dailyHour: 18,
  feishuWebhookUrl: '',
  notifyOnGap: true,
  notifyOnStall: true,
  notifyOnFinish: true,
  lastRunAt: null,
  lastSummary: null
}

const sentEventKeys = new Set<string>()
let lastNotifiedGapDigest = ''
let lastDailyDateKey = ''

export async function getPatrolConfig(
  patrolFile = DEFAULT_PATROL_FILE
): Promise<TeamHubPatrolConfig> {
  try {
    const raw = JSON.parse(await readFile(patrolFile, 'utf8')) as Partial<TeamHubPatrolConfig>
    return {
      enabled: Boolean(raw.enabled),
      intervalMinutes:
        typeof raw.intervalMinutes === 'number' && raw.intervalMinutes >= 15
          ? Math.min(1440, Math.round(raw.intervalMinutes))
          : DEFAULT_CONFIG.intervalMinutes,
      dailyHour:
        typeof raw.dailyHour === 'number' && raw.dailyHour >= 0 && raw.dailyHour <= 23
          ? Math.round(raw.dailyHour)
          : null,
      feishuWebhookUrl: typeof raw.feishuWebhookUrl === 'string' ? raw.feishuWebhookUrl.trim() : '',
      notifyOnGap: raw.notifyOnGap !== false,
      notifyOnStall: raw.notifyOnStall !== false,
      notifyOnFinish: raw.notifyOnFinish !== false,
      lastRunAt: typeof raw.lastRunAt === 'string' ? raw.lastRunAt : null,
      lastSummary: typeof raw.lastSummary === 'string' ? raw.lastSummary : null
    }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

export async function savePatrolConfig(
  patch: Partial<TeamHubPatrolConfig>,
  patrolFile = DEFAULT_PATROL_FILE
): Promise<TeamHubPatrolConfig> {
  const prev = await getPatrolConfig(patrolFile)
  const next: TeamHubPatrolConfig = {
    ...prev,
    ...patch,
    feishuWebhookUrl:
      patch.feishuWebhookUrl !== undefined ? patch.feishuWebhookUrl.trim() : prev.feishuWebhookUrl
  }
  await mkdir(dirname(patrolFile), { recursive: true })
  await writeFile(patrolFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}

export async function sendFeishuWebhookCard(
  webhookUrl: string,
  title: string,
  lines: string[]
): Promise<boolean> {
  const url = webhookUrl.trim()
  if (!url || !/^https?:\/\//i.test(url)) {
    return false
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        msg_type: 'interactive',
        card: {
          header: {
            title: { tag: 'plain_text', content: title },
            template: 'blue'
          },
          elements: [
            {
              tag: 'markdown',
              content: lines.join('\n')
            }
          ]
        }
      })
    })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export async function runTeamHubPatrolNow(
  latestSnapshot: TeamHubBoardSnapshot | null,
  notifyDesktop?: (title: string, body: string) => void,
  patrolFile = DEFAULT_PATROL_FILE,
  forceNotify = true
): Promise<TeamHubPatrolRunResult> {
  const cfg = await getPatrolConfig(patrolFile)
  const syncOverview = await getFrameworkSyncOverview()
  const gaps = syncOverview.items.filter(
    (item) => item.preset.kind !== 'custom-sop' && (item.live.pendingSourceCount ?? 0) > 0
  )
  const stalls = (latestSnapshot?.interventions ?? []).filter((i) => i.kind === 'watchdog_stall')

  const details: string[] = []
  for (const g of gaps) {
    details.push(
      `• **${g.preset.name}**：落后 \`${g.preset.sourceBranch}\` **${g.live.pendingSourceCount}** 个提交（\`${g.live.detectedBaselineSha || '?'} → ${g.live.sourceHeadSha || '?'}\`）`
    )
  }
  for (const s of stalls) {
    details.push(`• **告警 · ${s.title}**：${s.summary}`)
  }

  const ranAt = new Date().toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
  const summary =
    details.length > 0
      ? `发现 ${gaps.length} 项框架待同步、${stalls.length} 项 Agent 卡点告警`
      : '巡检正常：所有框架均已对齐，无 Agent 卡死告警'

  const digest = `${gaps.map((g) => `${g.preset.id}:${g.live.sourceHeadSha}:${g.live.pendingSourceCount}`).join('|')}#${stalls.map((s) => s.id).join('|')}`
  const shouldNotify =
    details.length > 0 &&
    (forceNotify || digest !== lastNotifiedGapDigest) &&
    ((gaps.length > 0 && cfg.notifyOnGap) || (stalls.length > 0 && cfg.notifyOnStall))

  let feishuSent = false
  if (shouldNotify) {
    lastNotifiedGapDigest = digest
    notifyDesktop?.('饼饼 · 自动巡检提醒', summary)
    if (cfg.feishuWebhookUrl) {
      feishuSent = await sendFeishuWebhookCard(cfg.feishuWebhookUrl, '饼饼 · 巡检提醒', [
        summary,
        '',
        ...details,
        '',
        `扫描时间：${ranAt}`
      ])
    }
  }

  await savePatrolConfig({ lastRunAt: ranAt, lastSummary: summary }, patrolFile).catch(
    () => undefined
  )
  return {
    ok: true,
    ranAt,
    gapCount: gaps.length,
    stallCount: stalls.length,
    feishuSent,
    summary,
    details
  }
}

export function isPatrolDue(cfg: TeamHubPatrolConfig, now = new Date()): boolean {
  if (!cfg.enabled) {
    return false
  }
  if (cfg.dailyHour !== null) {
    const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${cfg.dailyHour}`
    if (now.getHours() === cfg.dailyHour && now.getMinutes() < 5 && lastDailyDateKey !== dayKey) {
      lastDailyDateKey = dayKey
      return true
    }
  }
  return false
}

export async function dispatchPatrolEventOnce(
  eventKey: string,
  kind: 'stall' | 'finish',
  title: string,
  body: string,
  notifyDesktop?: (title: string, body: string) => void
): Promise<void> {
  if (!eventKey || sentEventKeys.has(eventKey)) {
    return
  }
  sentEventKeys.add(eventKey)
  if (sentEventKeys.size > 300) {
    const first = sentEventKeys.values().next().value
    if (first) {
      sentEventKeys.delete(first)
    }
  }
  const cfg = await getPatrolConfig().catch(() => null)
  if (!cfg) {
    return
  }
  if ((kind === 'stall' && !cfg.notifyOnStall) || (kind === 'finish' && !cfg.notifyOnFinish)) {
    return
  }
  notifyDesktop?.(title, body)
  if (cfg.feishuWebhookUrl) {
    await sendFeishuWebhookCard(cfg.feishuWebhookUrl, title, [body])
  }
}
