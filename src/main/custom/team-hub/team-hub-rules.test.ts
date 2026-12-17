import { rm } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { saveTeamHubPastedImage } from './team-hub-attachments'
import { buildTaskModeAndRulesPrefix } from './team-hub-rules'

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

describe('team-hub rules prefix & image attachment helpers', () => {
  it('builds task mode and enabled project rules prefix cleanly', () => {
    const rules = [
      { id: '1', text: '绝不 push 远端', enabled: true },
      { id: '2', text: '已关闭规则', enabled: false },
      { id: '3', text: '必须附带单测', enabled: true }
    ]

    const std = buildTaskModeAndRulesPrefix('standard', rules)
    expect(std).not.toContain('协作模式')
    expect(std).toContain('【项目红线】绝不 push 远端；必须附带单测')
    expect(std).not.toContain('已关闭规则')

    const quick = buildTaskModeAndRulesPrefix('quick', rules)
    expect(quick).toContain('【协作模式：快速直修】')
    expect(quick).toContain('【项目红线】绝不 push 远端；必须附带单测')

    const ro = buildTaskModeAndRulesPrefix('readonly', [])
    expect(ro).toContain('【协作模式：只读诊断】')
    expect(ro).not.toContain('【项目红线】')
  })

  it('saves valid pasted PNG image and rejects invalid data URLs', async () => {
    const bad = await saveTeamHubPastedImage('not-a-data-url')
    expect(bad.ok).toBe(false)

    const good = await saveTeamHubPastedImage(TINY_PNG_DATA_URL, 'ui-bug.png')
    expect(good.ok).toBe(true)
    expect(good.filePath).toBeTruthy()
    expect(good.fileName).toMatch(/^ui-bug-\d+-[a-f0-9]+\.png$/)
    if (good.filePath) {
      await rm(good.filePath, { force: true })
    }
  })
})
