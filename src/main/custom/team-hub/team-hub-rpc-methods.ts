import { z } from 'zod'
import { defineMethod } from '../../runtime/rpc/core'
import {
  getTeamHubAgentLog,
  getTeamHubPlanBundle,
  getTeamHubSnapshot,
  runTeamHubCli,
  selectTeamHubTask
} from './team-hub-board-client'
import { mergeTeamHubWorktreeBranch, removeTeamHubWorktreeBranch } from './team-hub-branches-ops'
import { getTeamHubBranchOverview } from './team-hub-branches-scan'
import { getWorktreeStructuredDiff } from './team-hub-diff'
import { getTeamHubModelConfig, saveTeamHubModelConfig } from './team-hub-models'
import { listTaskReceipts } from './team-hub-receipts'
import { enqueueSyncPreset, setSyncAutoRelay } from './team-hub-sync-queue'
import {
  executeSessionTakeover,
  inspectTakeoverSession,
  listTakeoverHistory
} from './team-hub-takeover'
import {
  createNewTeamHubTask,
  listTeamHubProjects,
  setActiveTeamHubProject
} from './team-hub-projects'
import {
  getTeamHubProjectRules,
  saveTeamHubProjectRules,
  toggleArchivedTaskId
} from './team-hub-rules'
import { getFrameworkSyncOverview, launchFrameworkSyncTask } from './team-hub-sync-presets'

const OptionalTaskParams = z.object({ taskId: z.string().optional() }).optional()
const RequiredTaskParams = z.object({ taskId: z.string().min(1) })
const RunCliParams = z.object({ line: z.string().min(1), dryRun: z.boolean().optional() })
const RepoPathParams = z.object({ repoPath: z.string().min(1) })
const OptionalRepoParams = z.object({ repoPath: z.string().optional() }).optional()
const CreateTaskParams = z.object({
  projectPath: z.string().min(1),
  prompt: z.string().min(1),
  shortName: z.string().optional(),
  mode: z.enum(['standard', 'quick', 'readonly']).optional()
})
const MergeBranchParams = z.object({ repoPath: z.string().min(1), branch: z.string().min(1) })
const RemoveWorktreeParams = z.object({
  repoPath: z.string().min(1),
  worktreePath: z.string().min(1),
  branch: z.string().nullable(),
  orcaManaged: z.boolean(),
  deleteBranch: z.boolean(),
  force: z.boolean(),
  squashMerged: z.boolean().optional()
})
const SaveRulesParams = z.object({
  repoPath: z.string().min(1),
  rules: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      enabled: z.boolean()
    })
  )
})
const ToggleArchiveParams = z.object({ taskId: z.string().min(1), archived: z.boolean() })
const LaunchFrameworkSyncParams = z.object({
  presetId: z.string().min(1),
  extraNote: z.string().optional(),
  mode: z.enum(['standard', 'quick', 'readonly']).optional(),
  enqueueIfBusy: z.boolean().optional()
})
const AgentLogParams = z.object({
  taskId: z.string().min(1),
  agent: z.enum(['kiro', 'antigravity', 'codex', 'cursor'])
})
const OptionalForceRefreshParams = z.object({ forceRefresh: z.boolean().optional() }).optional()
const SaveModelConfigParams = z.object({
  scope: z.enum(['global', 'task']),
  taskId: z.string().nullable().optional(),
  agent: z.enum(['kiro', 'antigravity', 'codex', 'cursor']),
  model: z.string(),
  effort: z.string(),
  clearTaskOverride: z.boolean().optional(),
  liveTerminalHandle: z.string().nullable().optional(),
  agentBusy: z.boolean().optional(),
  applyLive: z.boolean().optional()
})
const WorktreeDiffParams = z.object({
  worktreePath: z.string().min(1),
  baseRef: z.string().optional()
})
const AutoRelayParams = z.object({ enabled: z.boolean() })
const PresetIdParams = z.object({ presetId: z.string().min(1) })
const TakeoverSessionRefSchema = z.object({
  id: z.string(),
  agent: z.string(),
  agentLabel: z.string().optional(),
  sessionId: z.string(),
  title: z.string(),
  cwd: z.string().nullable(),
  branch: z.string().nullable(),
  model: z.string().nullable(),
  filePath: z.string(),
  modifiedAt: z.string(),
  messageCount: z.number(),
  totalTokens: z.number(),
  firstUserPrompt: z.string().nullable().optional(),
  lastUserPrompt: z.string().nullable().optional(),
  resumeCommand: z.string().nullable().optional(),
  antigravityArtifactPath: z.string().nullable().optional(),
  previewMessages: z.array(
    z.object({ role: z.string(), text: z.string(), timestamp: z.string().nullable().optional() })
  )
})
const TakeoverInputParams = z.object({
  session: TakeoverSessionRefSchema,
  projectPath: z.string().min(1),
  targetMode: z.enum(['team', 'direct']),
  directAgent: z.enum(['kiro', 'antigravity', 'codex', 'cursor']).optional(),
  taskMode: z.enum(['standard', 'quick', 'readonly']).optional(),
  contextMode: z.enum(['focused', 'full']),
  instruction: z.string().optional()
})

export { CUSTOM_TEAM_HUB_RPC_METHOD_NAMES } from '../../../shared/custom/team-hub/team-hub-rpc-names'

export const CUSTOM_TEAM_HUB_RPC_METHODS = [
  defineMethod({
    name: 'customTeamHub.getSnapshot',
    permission: 'workspace',
    share: 'not-shared',
    params: OptionalTaskParams,
    handler: async (params) => getTeamHubSnapshot(params?.taskId)
  }),
  defineMethod({
    name: 'customTeamHub.getProjectsOverview',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => listTeamHubProjects()
  }),
  defineMethod({
    name: 'customTeamHub.setActiveProject',
    permission: 'workspace',
    share: 'not-shared',
    params: RepoPathParams,
    handler: async (params) => setActiveTeamHubProject(params.repoPath)
  }),
  defineMethod({
    name: 'customTeamHub.getPlanBundle',
    permission: 'workspace',
    share: 'not-shared',
    params: RequiredTaskParams,
    handler: async (params) => getTeamHubPlanBundle(params.taskId)
  }),
  defineMethod({
    name: 'customTeamHub.runCli',
    permission: 'workspace',
    share: 'not-shared',
    params: RunCliParams,
    handler: async (params) => runTeamHubCli(params.line, Boolean(params.dryRun))
  }),
  defineMethod({
    name: 'customTeamHub.selectTask',
    permission: 'workspace',
    share: 'not-shared',
    params: RequiredTaskParams,
    handler: async (params) => selectTeamHubTask(params.taskId)
  }),
  defineMethod({
    name: 'customTeamHub.createNewTask',
    permission: 'workspace',
    share: 'not-shared',
    params: CreateTaskParams,
    handler: async (params) => createNewTeamHubTask(params)
  }),
  defineMethod({
    name: 'customTeamHub.getBranchOverview',
    permission: 'workspace',
    share: 'not-shared',
    params: OptionalRepoParams,
    handler: async (params) => getTeamHubBranchOverview(params?.repoPath)
  }),
  defineMethod({
    name: 'customTeamHub.mergeWorktreeBranch',
    permission: 'workspace',
    share: 'not-shared',
    params: MergeBranchParams,
    handler: async (params) => mergeTeamHubWorktreeBranch(params.repoPath, params.branch)
  }),
  defineMethod({
    name: 'customTeamHub.removeWorktreeBranch',
    permission: 'workspace',
    share: 'not-shared',
    params: RemoveWorktreeParams,
    handler: async (params) => removeTeamHubWorktreeBranch(params)
  }),
  defineMethod({
    name: 'customTeamHub.getProjectRules',
    permission: 'workspace',
    share: 'not-shared',
    params: RepoPathParams,
    handler: async (params) => getTeamHubProjectRules(params.repoPath)
  }),
  defineMethod({
    name: 'customTeamHub.saveProjectRules',
    permission: 'workspace',
    share: 'not-shared',
    params: SaveRulesParams,
    handler: async (params) => saveTeamHubProjectRules(params.repoPath, params.rules)
  }),
  defineMethod({
    name: 'customTeamHub.toggleArchiveTask',
    permission: 'workspace',
    share: 'not-shared',
    params: ToggleArchiveParams,
    handler: async (params) => toggleArchivedTaskId(params.taskId, params.archived)
  }),
  defineMethod({
    name: 'customTeamHub.getFrameworkSyncOverview',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => getFrameworkSyncOverview()
  }),
  defineMethod({
    name: 'customTeamHub.launchFrameworkSync',
    permission: 'workspace',
    share: 'not-shared',
    params: LaunchFrameworkSyncParams,
    handler: async (params) => launchFrameworkSyncTask(params)
  }),
  defineMethod({
    name: 'customTeamHub.getAgentLog',
    permission: 'workspace',
    share: 'not-shared',
    params: AgentLogParams,
    handler: async (params) => getTeamHubAgentLog(params.taskId, params.agent)
  }),
  defineMethod({
    name: 'customTeamHub.getModelConfig',
    permission: 'workspace',
    share: 'not-shared',
    params: OptionalForceRefreshParams,
    handler: async (params) => getTeamHubModelConfig(Boolean(params?.forceRefresh))
  }),
  defineMethod({
    name: 'customTeamHub.saveModelConfig',
    permission: 'workspace',
    share: 'not-shared',
    params: SaveModelConfigParams,
    handler: async (params) => saveTeamHubModelConfig(params)
  }),
  defineMethod({
    name: 'customTeamHub.getWorktreeDiff',
    permission: 'workspace',
    share: 'not-shared',
    params: WorktreeDiffParams,
    handler: async (params) => getWorktreeStructuredDiff(params.worktreePath, params.baseRef)
  }),
  defineMethod({
    name: 'customTeamHub.listTaskReceipts',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => listTaskReceipts()
  }),
  defineMethod({
    name: 'customTeamHub.setSyncAutoRelay',
    permission: 'workspace',
    share: 'not-shared',
    params: AutoRelayParams,
    handler: async (params) => setSyncAutoRelay(params.enabled)
  }),
  defineMethod({
    name: 'customTeamHub.enqueueSyncPreset',
    permission: 'workspace',
    share: 'not-shared',
    params: PresetIdParams,
    handler: async (params) => enqueueSyncPreset(params.presetId)
  }),
  defineMethod({
    name: 'customTeamHub.inspectTakeoverSession',
    permission: 'workspace',
    share: 'not-shared',
    params: TakeoverSessionRefSchema,
    handler: async (params) => inspectTakeoverSession(params)
  }),
  defineMethod({
    name: 'customTeamHub.takeoverAgentSession',
    permission: 'workspace',
    share: 'not-shared',
    params: TakeoverInputParams,
    handler: async (params) => executeSessionTakeover(params)
  }),
  defineMethod({
    name: 'customTeamHub.listTakeoverHistory',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => listTakeoverHistory()
  })
]
