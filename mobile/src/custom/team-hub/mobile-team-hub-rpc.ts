import type {
  TeamHubAgentId,
  TeamHubAgentLogResult,
  TeamHubBoardSnapshot,
  TeamHubBranchActionResult,
  TeamHubBranchOverview,
  TeamHubCliResult,
  TeamHubCreateTaskInput,
  TeamHubCreateTaskResult,
  TeamHubFrameworkSyncOverview,
  TeamHubLaunchSyncInput,
  TeamHubLaunchSyncResult,
  TeamHubModelConfigSnapshot,
  TeamHubPlanBundle,
  TeamHubProjectsOverview,
  TeamHubRemoveWorktreeInput,
  TeamHubSaveModelConfigInput,
  TeamHubTakeoverInput,
  TeamHubTakeoverResult,
  TeamHubTakeoverSessionRef,
  TeamHubWorkerDiffResult
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'

type MobileRpcCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; unsupported: boolean; error: string }

async function callTeamHubRpc<T>(
  client: RpcClient,
  method: string,
  params?: unknown,
  responseTimeoutMs = 20_000
): Promise<MobileRpcCallResult<T>> {
  try {
    const res = await client.sendRequest(method, params, { responseTimeoutMs })
    if (res.ok) {
      return { ok: true, data: res.result as T }
    }
    const code = String(res.error?.code || '')
    const msg = String(res.error?.message || code || 'RPC failed')
    const unsupported =
      code === 'method_not_found' ||
      code === 'not_allowed' ||
      /method_not_found|unknown method/i.test(msg)
    return { ok: false, unsupported, error: msg }
  } catch (err) {
    return {
      ok: false,
      unsupported: false,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

export function fetchMobileTeamSnapshot(
  client: RpcClient,
  taskId?: string
): Promise<MobileRpcCallResult<TeamHubBoardSnapshot>> {
  return callTeamHubRpc<TeamHubBoardSnapshot>(
    client,
    'customTeamHub.getSnapshot',
    taskId ? { taskId } : {}
  )
}

export function fetchMobileTeamProjects(
  client: RpcClient
): Promise<MobileRpcCallResult<TeamHubProjectsOverview>> {
  return callTeamHubRpc<TeamHubProjectsOverview>(client, 'customTeamHub.getProjectsOverview')
}

export function setMobileActiveProject(
  client: RpcClient,
  repoPath: string
): Promise<MobileRpcCallResult<TeamHubProjectsOverview>> {
  return callTeamHubRpc<TeamHubProjectsOverview>(client, 'customTeamHub.setActiveProject', {
    repoPath
  })
}

export function fetchMobileTeamPlanBundle(
  client: RpcClient,
  taskId: string
): Promise<MobileRpcCallResult<TeamHubPlanBundle>> {
  return callTeamHubRpc<TeamHubPlanBundle>(client, 'customTeamHub.getPlanBundle', { taskId })
}

export function fetchMobileTeamBranches(
  client: RpcClient,
  repoPath?: string
): Promise<MobileRpcCallResult<TeamHubBranchOverview>> {
  return callTeamHubRpc<TeamHubBranchOverview>(
    client,
    'customTeamHub.getBranchOverview',
    repoPath ? { repoPath } : {}
  )
}

export function selectMobileTeamTask(
  client: RpcClient,
  taskId: string
): Promise<MobileRpcCallResult<TeamHubCliResult>> {
  return callTeamHubRpc<TeamHubCliResult>(client, 'customTeamHub.selectTask', { taskId })
}

export function runMobileTeamCli(
  client: RpcClient,
  line: string
): Promise<MobileRpcCallResult<TeamHubCliResult>> {
  return callTeamHubRpc<TeamHubCliResult>(client, 'customTeamHub.runCli', { line }, 35_000)
}

export function createMobileTeamTask(
  client: RpcClient,
  input: TeamHubCreateTaskInput
): Promise<MobileRpcCallResult<TeamHubCreateTaskResult>> {
  return callTeamHubRpc<TeamHubCreateTaskResult>(
    client,
    'customTeamHub.createNewTask',
    input,
    80_000
  )
}

export function mergeMobileWorktreeBranch(
  client: RpcClient,
  repoPath: string,
  branch: string
): Promise<MobileRpcCallResult<TeamHubBranchActionResult>> {
  return callTeamHubRpc<TeamHubBranchActionResult>(
    client,
    'customTeamHub.mergeWorktreeBranch',
    { repoPath, branch },
    25_000
  )
}

export function removeMobileWorktreeBranch(
  client: RpcClient,
  input: TeamHubRemoveWorktreeInput
): Promise<MobileRpcCallResult<TeamHubBranchActionResult>> {
  return callTeamHubRpc<TeamHubBranchActionResult>(
    client,
    'customTeamHub.removeWorktreeBranch',
    input,
    25_000
  )
}

export function fetchMobileFrameworkSync(
  client: RpcClient
): Promise<MobileRpcCallResult<TeamHubFrameworkSyncOverview>> {
  return callTeamHubRpc<TeamHubFrameworkSyncOverview>(
    client,
    'customTeamHub.getFrameworkSyncOverview',
    {},
    20_000
  )
}

export function launchMobileFrameworkSync(
  client: RpcClient,
  input: TeamHubLaunchSyncInput
): Promise<MobileRpcCallResult<TeamHubLaunchSyncResult>> {
  return callTeamHubRpc<TeamHubLaunchSyncResult>(
    client,
    'customTeamHub.launchFrameworkSync',
    input,
    80_000
  )
}

export function fetchMobileAgentLog(
  client: RpcClient,
  taskId: string,
  agent: TeamHubAgentId
): Promise<MobileRpcCallResult<TeamHubAgentLogResult>> {
  return callTeamHubRpc<TeamHubAgentLogResult>(client, 'customTeamHub.getAgentLog', {
    taskId,
    agent
  })
}

export function fetchMobileModelConfig(
  client: RpcClient,
  forceRefresh = false
): Promise<MobileRpcCallResult<TeamHubModelConfigSnapshot>> {
  return callTeamHubRpc<TeamHubModelConfigSnapshot>(
    client,
    'customTeamHub.getModelConfig',
    { forceRefresh },
    25_000
  )
}

export function saveMobileModelConfig(
  client: RpcClient,
  input: TeamHubSaveModelConfigInput
): Promise<MobileRpcCallResult<TeamHubModelConfigSnapshot>> {
  return callTeamHubRpc<TeamHubModelConfigSnapshot>(
    client,
    'customTeamHub.saveModelConfig',
    input,
    25_000
  )
}

export function fetchMobileWorktreeDiff(
  client: RpcClient,
  worktreePath: string
): Promise<MobileRpcCallResult<TeamHubWorkerDiffResult>> {
  return callTeamHubRpc<TeamHubWorkerDiffResult>(
    client,
    'customTeamHub.getWorktreeDiff',
    { worktreePath },
    20_000
  )
}

export function fetchMobileAiVaultSessions(
  client: RpcClient
): Promise<MobileRpcCallResult<{ sessions: TeamHubTakeoverSessionRef[] }>> {
  return callTeamHubRpc<{ sessions: TeamHubTakeoverSessionRef[] }>(
    client,
    'aiVault.listSessions',
    { limit: 60, includeAntigravityIdeSessions: true },
    35_000
  )
}

export function takeoverMobileAgentSession(
  client: RpcClient,
  input: TeamHubTakeoverInput
): Promise<MobileRpcCallResult<TeamHubTakeoverResult>> {
  return callTeamHubRpc<TeamHubTakeoverResult>(
    client,
    'customTeamHub.takeoverAgentSession',
    input,
    80_000
  )
}
