#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const MOD_START_RE = /^\s*(?:\/\/|\{\/\*|#|<!--)\s*<ORCA-LOCAL-MOD\b/
const MOD_END_RE = /^\s*(?:\/\/|\{\/\*|#|<!--)\s*<\/ORCA-LOCAL-MOD\b/

export const LOCAL_ICON_OURS_FILES = new Set([
  'resources/icon.png',
  'resources/icon-dev.png',
  'resources/icon-dev-mac.png',
  'resources/build/icon.png',
  'resources/build/icon.icns'
])

function arraysEqual(a, b) {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

/**
 * Partition `ours` lines into:
 *   prefixModLines + coreLines + suffixModLines
 * Returns null if markers are unbalanced, missing, or interleaved inside coreLines.
 */
function splitBoundaryModBlocks(ours) {
  let inMod = false
  let hasMod = false
  const tagged = []

  for (const line of ours) {
    if (!inMod && MOD_START_RE.test(line)) {
      inMod = true
      hasMod = true
      tagged.push({ mod: true, line })
      if (MOD_END_RE.test(line)) {
        inMod = false
      }
      continue
    }
    if (inMod) {
      tagged.push({ mod: true, line })
      if (MOD_END_RE.test(line)) {
        inMod = false
      }
      continue
    }
    if (MOD_END_RE.test(line)) {
      return null
    }
    tagged.push({ mod: false, line })
  }

  if (inMod || !hasMod) {
    return null
  }

  let firstCore = tagged.findIndex((t) => !t.mod)
  if (firstCore === -1) {
    return {
      prefixMod: ours.slice(),
      core: [],
      suffixMod: []
    }
  }

  let lastCore = tagged.length - 1
  while (lastCore >= 0 && tagged[lastCore].mod) {
    lastCore -= 1
  }

  // Ensure no mod block is interleaved INSIDE core
  for (let i = firstCore; i <= lastCore; i += 1) {
    if (tagged[i].mod) {
      return null
    }
  }

  return {
    prefixMod: tagged.slice(0, firstCore).map((t) => t.line),
    core: tagged.slice(firstCore, lastCore + 1).map((t) => t.line),
    suffixMod: tagged.slice(lastCore + 1).map((t) => t.line)
  }
}

function appendCommaToLastCodeLine(lines) {
  const out = lines.slice()
  for (let i = out.length - 1; i >= 0; i -= 1) {
    const trimmed = out[i].trim()
    if (!trimmed || trimmed.startsWith('//')) {
      continue
    }
    if (!trimmed.endsWith(',')) {
      out[i] = `${out[i]},`
    }
    return out
  }
  return out
}

function resolveSingleHunk(ours, base, theirs) {
  const split = splitBoundaryModBlocks(ours)
  if (!split) {
    return null
  }
  const { prefixMod, core, suffixMod } = split

  // Case 1: Empty base + pure <ORCA-LOCAL-MOD> addition
  if (base.length === 0 && core.length === 0) {
    return [...theirs, ...prefixMod]
  }

  // Case 2: Exact boundary insertion before/after untouched base
  if (arraysEqual(core, base)) {
    return [...prefixMod, ...theirs, ...suffixMod]
  }

  // Case 3: Pure trailing-comma append after base (e.g. object/array/registry item)
  if (
    base.length > 0 &&
    prefixMod.length === 0 &&
    suffixMod.length > 0 &&
    core.length === base.length &&
    arraysEqual(core.slice(0, -1), base.slice(0, -1)) &&
    core.at(-1) === `${base.at(-1)},` &&
    theirs.length >= base.length
  ) {
    return [...appendCommaToLastCodeLine(theirs), ...suffixMod]
  }

  return null
}

/**
 * Resolve zdiff3-formatted merged content if EVERY conflict hunk is a provably safe
 * `<ORCA-LOCAL-MOD>` boundary conflict. Returns `{ ok, content, hunksResolved, reason }`.
 */
export function resolveZdiff3Text(text) {
  const lines = text.split('\n')
  const out = []
  let i = 0
  let hunksResolved = 0

  while (i < lines.length) {
    if (!lines[i].startsWith('<<<<<<<')) {
      out.push(lines[i])
      i += 1
      continue
    }

    const ours = []
    const base = []
    const theirs = []
    let section = 'ours'
    let closed = false
    i += 1

    while (i < lines.length) {
      const line = lines[i]
      if (section === 'ours' && line.startsWith('|||||||')) {
        section = 'base'
      } else if ((section === 'ours' || section === 'base') && line.startsWith('=======')) {
        section = 'theirs'
      } else if (section === 'theirs' && line.startsWith('>>>>>>>')) {
        closed = true
        i += 1
        break
      } else if (section === 'ours') {
        ours.push(line)
      } else if (section === 'base') {
        base.push(line)
      } else {
        theirs.push(line)
      }
      i += 1
    }

    if (!closed) {
      return { ok: false, content: text, hunksResolved, reason: 'unclosed conflict marker' }
    }

    const resolved = resolveSingleHunk(ours, base, theirs)
    if (!resolved) {
      return {
        ok: false,
        content: text,
        hunksResolved,
        reason: 'conflict touches non-marker lines or non-boundary edits'
      }
    }
    out.push(...resolved)
    hunksResolved += 1
  }

  const content = out.join('\n')
  if (content.includes('<<<<<<<') || content.includes('>>>>>>>')) {
    return { ok: false, content: text, hunksResolved, reason: 'residual conflict markers' }
  }
  return { ok: true, content, hunksResolved, reason: null }
}

function gitBlobContent(repoRoot, refSpec) {
  return execFileSync('git', ['-C', repoRoot, 'cat-file', 'blob', refSpec], {
    encoding: 'utf8',
    maxBuffer: 25 * 1024 * 1024
  })
}

function mergeBlobsToZdiff3(baseContent, oursContent, theirsContent) {
  const dir = mkdtempSync(join(tmpdir(), 'orca-mod-merge-'))
  try {
    const basePath = join(dir, 'base')
    const oursPath = join(dir, 'ours')
    const theirsPath = join(dir, 'theirs')
    writeFileSync(basePath, baseContent, 'utf8')
    writeFileSync(oursPath, oursContent, 'utf8')
    writeFileSync(theirsPath, theirsContent, 'utf8')
    const res = spawnSync('git', ['merge-file', '-p', '--zdiff3', oursPath, basePath, theirsPath], {
      encoding: 'utf8',
      maxBuffer: 25 * 1024 * 1024
    })
    if (res.error) {
      throw res.error
    }
    return { exitCode: res.status ?? 1, text: res.stdout || '' }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function parseMergeTreeConflicts(stdout) {
  const byFile = new Map()
  for (const line of stdout.split('\n')) {
    const match = /^(\d{6}) ([0-9a-f]{40}) ([123])\t(.+)$/.exec(line)
    if (!match) {
      continue
    }
    const [, , oid, stage, filePath] = match
    const entry = byFile.get(filePath) || {}
    entry[stage] = oid
    byFile.set(filePath, entry)
  }
  return byFile
}

function runCheckMergeTree(repoRoot, headRef, targetRef) {
  const res = spawnSync(
    'git',
    ['-C', repoRoot, 'merge-tree', '--write-tree', '--messages', headRef, targetRef],
    { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
  )
  if (res.status === 0) {
    process.exit(0)
  }

  const byFile = parseMergeTreeConflicts(res.stdout || '')
  const autoResolved = []
  const unresolved = []

  for (const [filePath, stages] of byFile.entries()) {
    if (LOCAL_ICON_OURS_FILES.has(filePath)) {
      autoResolved.push(filePath)
      continue
    }
    if (!stages['1'] || !stages['2'] || !stages['3']) {
      unresolved.push(filePath)
      continue
    }
    const merged = mergeBlobsToZdiff3(
      gitBlobContent(repoRoot, stages['1']),
      gitBlobContent(repoRoot, stages['2']),
      gitBlobContent(repoRoot, stages['3'])
    )
    const checked = resolveZdiff3Text(merged.text)
    if (checked.ok) {
      autoResolved.push(filePath)
    } else {
      unresolved.push(filePath)
    }
  }

  if (autoResolved.length > 0) {
    console.log(`AUTO_RESOLVABLE_FILES:${autoResolved.join(',')}`)
  }
  if (unresolved.length > 0 || byFile.size === 0) {
    const list = unresolved.length > 0 ? unresolved.join(',') : 'unknown-merge-conflict'
    console.error(`CONFLICT_FILES:${list}`)
    process.exit(2)
  }
  process.exit(0)
}

function runApply(repoRoot) {
  const rawFiles = execFileSync('git', ['-C', repoRoot, 'diff', '--name-only', '--diff-filter=U'], {
    encoding: 'utf8'
  })
  const files = rawFiles
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

  if (files.length === 0) {
    process.exit(0)
  }

  const plannedWrites = []
  const iconOursFiles = []
  const unresolved = []

  for (const filePath of files) {
    if (LOCAL_ICON_OURS_FILES.has(filePath)) {
      iconOursFiles.push(filePath)
      continue
    }
    try {
      const merged = mergeBlobsToZdiff3(
        gitBlobContent(repoRoot, `:1:${filePath}`),
        gitBlobContent(repoRoot, `:2:${filePath}`),
        gitBlobContent(repoRoot, `:3:${filePath}`)
      )
      const checked = resolveZdiff3Text(merged.text)
      if (checked.ok) {
        plannedWrites.push({ filePath, content: checked.content })
      } else {
        unresolved.push(filePath)
      }
    } catch {
      unresolved.push(filePath)
    }
  }

  if (unresolved.length > 0) {
    console.error(`CONFLICT_FILES:${unresolved.join(',')}`)
    process.exit(2)
  }

  for (const item of plannedWrites) {
    writeFileSync(join(repoRoot, item.filePath), item.content, 'utf8')
  }
  for (const iconFile of iconOursFiles) {
    execFileSync('git', ['-C', repoRoot, 'checkout', '--ours', '--', iconFile])
  }

  const allResolved = [...plannedWrites.map((w) => w.filePath), ...iconOursFiles]
  console.log(`AUTO_RESOLVED_FILES:${allResolved.join(',')}`)
  process.exit(0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2]
  const repoRoot = process.cwd()
  if (mode === '--check-merge-tree' && process.argv[3] && process.argv[4]) {
    runCheckMergeTree(repoRoot, process.argv[3], process.argv[4])
  } else if (mode === '--apply') {
    runApply(repoRoot)
  } else {
    console.error('Usage: resolve-mod-conflicts.mjs --check-merge-tree <head> <target> | --apply')
    process.exit(1)
  }
}
