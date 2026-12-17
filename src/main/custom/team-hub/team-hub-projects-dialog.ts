import { dialog, type BrowserWindow } from 'electron'
import type { TeamHubProjectsOverview } from '../../../shared/custom/team-hub/team-hub-types'
import { setActiveTeamHubProject } from './team-hub-projects'

export async function pickAndAddTeamHubProject(
  win: BrowserWindow | null
): Promise<TeamHubProjectsOverview | null> {
  const opts: Electron.OpenDialogOptions = {
    title: '选择要加入 Team Studio 的本地项目文件夹',
    buttonLabel: '导入并选中项目',
    properties: ['openDirectory']
  }
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  if (res.canceled || res.filePaths.length === 0) {
    return null
  }
  return setActiveTeamHubProject(res.filePaths[0])
}

export async function pickDirectoryForSync(
  win: BrowserWindow | null,
  defaultPath?: string
): Promise<string | null> {
  const opts: Electron.OpenDialogOptions = {
    title: '选择框架同步对应的本地目录',
    buttonLabel: '选择此目录',
    defaultPath: defaultPath?.trim() || undefined,
    properties: ['openDirectory', 'showHiddenFiles']
  }
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  if (res.canceled || res.filePaths.length === 0) {
    return null
  }
  return res.filePaths[0]
}
