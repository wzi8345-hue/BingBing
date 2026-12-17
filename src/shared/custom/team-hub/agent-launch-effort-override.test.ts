import { describe, expect, it } from 'vitest'
import { checkAgentLaunchModelPreferences } from '../../agent-launch/choices/agent-launch-model-preferences'
import { resolveAgentSessionOptionLaunch } from '../../agent-session/options/launch/agent-session-option-launch'

describe('Custom MOD-002: extended worker-start reasoning effort support', () => {
  it('accepts xhigh for Antigravity gemini-4-neon and emits --model and --effort args', () => {
    const checked = checkAgentLaunchModelPreferences({
      agent: 'antigravity',
      model: 'gemini-4-neon',
      effort: 'xhigh'
    })
    expect(checked).toEqual({
      preferences: { model: 'gemini-4-neon', effort: 'xhigh' }
    })

    const launch = resolveAgentSessionOptionLaunch('antigravity', {
      model: 'gemini-4-neon',
      effort: 'xhigh'
    })
    expect(launch.args).toEqual(['--model', 'gemini-4-neon', '--effort', 'xhigh'])
    expect(launch.appliedValues).toEqual({ model: 'gemini-4-neon', effort: 'xhigh' })
  })

  it('accepts extended efforts for Codex and Cursor models', () => {
    expect(
      checkAgentLaunchModelPreferences({
        agent: 'codex',
        model: 'gpt-6.2-sol',
        effort: 'ultra'
      })
    ).toEqual({
      preferences: { model: 'gpt-6.2-sol', effort: 'ultra' }
    })

    expect(
      checkAgentLaunchModelPreferences({
        agent: 'cursor',
        model: 'claude-opus-4-8',
        effort: 'xhigh'
      })
    ).toEqual({
      preferences: { model: 'claude-opus-4-8', effort: 'xhigh' }
    })

    expect(
      checkAgentLaunchModelPreferences({
        agent: 'cursor',
        model: 'claude-opus-5-5',
        effort: 'max'
      })
    ).toEqual({
      preferences: { model: 'claude-opus-5-5', effort: 'max' }
    })
  })
})
