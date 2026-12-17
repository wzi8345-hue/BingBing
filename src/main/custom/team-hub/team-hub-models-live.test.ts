import { describe, expect, it } from 'vitest'
import {
  buildLiveSwitchCommands,
  composeCursorMidSessionModel,
  updateCodexConfigTomlText
} from './team-hub-models-live'

describe('team-hub real-time model switching helpers', () => {
  it('updates top-level Codex config.toml model & effort without touching nested sections', () => {
    const raw = [
      'disable_response_storage = true',
      'model = "gpt-6.2-astra"',
      'model_reasoning_effort = "xhigh"',
      '',
      '[projects."/tmp/demo"]',
      'trust_level = "trusted"',
      ''
    ].join('\n')

    const next = updateCodexConfigTomlText(raw, 'gpt-6.3-astra', 'ultra')
    expect(next).toContain('model = "gpt-6.3-astra"')
    expect(next).toContain('model_reasoning_effort = "ultra"')
    expect(next).toContain('[projects."/tmp/demo"]\ntrust_level = "trusted"')
  })

  it('inserts model & effort before the first TOML section when missing', () => {
    const raw = 'disable_response_storage = true\n\n[features]\nmemories = true\n'
    const next = updateCodexConfigTomlText(raw, 'gpt-6.3-astra', 'persistent')
    expect(next.indexOf('model = "gpt-6.3-astra"')).toBeLessThan(next.indexOf('[features]'))
    expect(next.indexOf('model_reasoning_effort = "persistent"')).toBeLessThan(
      next.indexOf('[features]')
    )
  })

  it('composes Cursor mid-session model identifiers accurately', () => {
    expect(composeCursorMidSessionModel('default', 'high')).toBe('auto')
    expect(composeCursorMidSessionModel('grok-4.7', 'high')).toBe('grok-4.7-high')
    expect(composeCursorMidSessionModel('claude-opus-5-5', 'max')).toBe(
      'claude-opus-5-5-thinking-max'
    )
    expect(composeCursorMidSessionModel('grok-4.7-xhigh', 'low')).toBe('grok-4.7-xhigh')
  })

  it('builds safe live slash commands per agent without typing into Codex interactive picker', () => {
    expect(buildLiveSwitchCommands('kiro', 'claude-opus-5.5', 'high')).toEqual([
      '/model claude-opus-5.5',
      '/effort high'
    ])
    expect(buildLiveSwitchCommands('kiro', 'auto', 'high')).toEqual(['/model auto'])
    expect(buildLiveSwitchCommands('cursor', 'grok-4.7', 'xhigh')).toEqual([
      '/model grok-4.7-xhigh'
    ])
    expect(buildLiveSwitchCommands('antigravity', 'gemini-4-neon', 'xhigh')).toEqual([
      '/effort xhigh'
    ])
    expect(buildLiveSwitchCommands('codex', 'gpt-6.3-astra', 'ultra')).toEqual([])
  })
})
