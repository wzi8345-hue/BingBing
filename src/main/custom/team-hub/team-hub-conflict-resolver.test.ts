import { describe, expect, it } from 'vitest'
import { resolveZdiff3Text } from '../../../../local-mod/resolve-mod-conflicts.mjs'

describe('local-mod conflict auto-resolver', () => {
  it('resolves Case 1: pure additive <ORCA-LOCAL-MOD> next to upstream import addition', () => {
    const input = [
      "import { selectAppRailVisible } from '../../app-rail/app-rail-layout'",
      '<<<<<<< ours',
      '// <ORCA-LOCAL-MOD: MOD-001 Team Hub Sidebar Entry>',
      "import { TeamHubSidebarButton } from '@/custom/team-hub/TeamHubEntryButtons'",
      '// </ORCA-LOCAL-MOD: MOD-001>',
      '||||||| base',
      '=======',
      "import { appStoreActions } from '@/store/actions'",
      '>>>>>>> theirs',
      ''
    ].join('\n')

    const res = resolveZdiff3Text(input)
    expect(res.ok).toBe(true)
    expect(res.hunksResolved).toBe(1)
    expect(res.content).toContain("import { appStoreActions } from '@/store/actions'")
    expect(res.content).toContain(
      "import { TeamHubSidebarButton } from '@/custom/team-hub/TeamHubEntryButtons'"
    )
    expect(res.content).not.toContain('<<<<<<<')
  })

  it('resolves Case 2: boundary <ORCA-LOCAL-MOD> before refactored upstream JSX block', () => {
    const input = [
      "      {activeView === 'plugins' ? <PluginsPage /> : null}",
      '<<<<<<< ours',
      '      {/* <ORCA-LOCAL-MOD: MOD-001 Team Hub Page> */}',
      "      {activeView === 'team-hub' ? <TeamHubPage /> : null}",
      '      <TeamHubInterventionOverlay />',
      '      {/* </ORCA-LOCAL-MOD: MOD-001> */}',
      '      <BotShareReceiveMount />',
      '      <BotTemplatesMount />',
      '||||||| base',
      '      <BotShareReceiveMount />',
      '      <BotTemplatesMount />',
      '=======',
      '      <BotDialogMounts />',
      '>>>>>>> theirs'
    ].join('\n')

    const res = resolveZdiff3Text(input)
    expect(res.ok).toBe(true)
    expect(res.content).toContain(
      '<TeamHubInterventionOverlay />\n      {/* </ORCA-LOCAL-MOD: MOD-001> */}\n      <BotDialogMounts />'
    )
    expect(res.content).not.toContain('<BotShareReceiveMount />')
  })

  it('resolves Case 3: trailing comma append after base object property', () => {
    const input = [
      'const api = {',
      '<<<<<<< ours',
      '  speech: speechApi,',
      '  // <ORCA-LOCAL-MOD: MOD-001 Team Hub Preload>',
      '  teamHub: teamHubApi',
      '  // </ORCA-LOCAL-MOD: MOD-001>',
      '||||||| base',
      '  speech: speechApi',
      '=======',
      '  speech: speechApi,',
      '  browser: browserApi',
      '>>>>>>> theirs',
      '}'
    ].join('\n')

    const res = resolveZdiff3Text(input)
    expect(res.ok).toBe(true)
    expect(res.content).toContain(
      '  browser: browserApi,\n  // <ORCA-LOCAL-MOD: MOD-001 Team Hub Preload>'
    )
  })

  it('refuses to auto-resolve when non-marker lines were modified on our side', () => {
    const input = [
      '<<<<<<< ours',
      'const x = customValue()',
      '||||||| base',
      'const x = oldValue()',
      '=======',
      'const x = upstreamValue()',
      '>>>>>>> theirs'
    ].join('\n')

    const res = resolveZdiff3Text(input)
    expect(res.ok).toBe(false)
    expect(res.content).toBe(input)
  })
})
