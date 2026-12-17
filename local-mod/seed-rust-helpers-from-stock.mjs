#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { orcaSidecarFingerprint } from '../config/scripts/native-build/build-orca-sidecar.mjs'
import { orcaTerminalHostFingerprint } from '../config/scripts/native-build/build-orca-terminal-host.mjs'

const repoRoot = resolve(import.meta.dirname, '..')
const stockBinDir = '/Applications/Orca.app/Contents/Resources/bin'

const hasCargo = spawnSync('cargo', ['--version'], { stdio: 'ignore' }).status === 0
if (hasCargo) {
  console.log(
    '[seed-rust-helpers] cargo detected; electron-builder will compile Rust helpers natively.'
  )
  process.exit(0)
}

if (process.platform !== 'darwin') {
  console.error('[seed-rust-helpers] cargo is required on non-macOS platforms.')
  process.exit(1)
}

const arch = process.arch
const helpers = [
  {
    name: 'orca-terminal-host',
    fp: () => orcaTerminalHostFingerprint(repoRoot, 'darwin', arch, 'host', 'desktop')
  },
  {
    name: 'orca-sidecar',
    fp: () => orcaSidecarFingerprint(repoRoot, 'darwin', arch, 'host', 'desktop')
  }
]

for (const helper of helpers) {
  const src = join(stockBinDir, helper.name)
  if (!existsSync(src)) {
    console.error(
      `[seed-rust-helpers] missing ${src}; install Rust (cargo) or restore /Applications/Orca.app.`
    )
    process.exit(1)
  }
  const dest = join(repoRoot, 'native', helper.name, '.build', `darwin-${arch}`, helper.name)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(src, dest)
  chmodSync(dest, 0o755)
  const fp = helper.fp()
  const outSha = createHash('sha256').update(readFileSync(dest)).digest('hex')
  writeFileSync(`${dest}.sha256`, `host:${fp}:${outSha}`)
  console.log(`[seed-rust-helpers] seeded ${helper.name} (${arch}) from stock Orca.app`)
}
