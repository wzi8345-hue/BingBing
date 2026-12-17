<h1 align="center">
  <img src="resources/build/icon.png" alt="BingBing (饼饼)" width="72" valign="middle" />
  <br />
  BingBing (饼饼)
</h1>

<p align="center">
  <strong>A multi-agent Team Studio cockpit built on top of <a href="https://github.com/stablyai/orca">Orca</a>.</strong><br />
  Orchestrate heterogeneous coding agents (Kiro · Antigravity · Codex · Cursor) with live SSE streaming, hot-swappable models, structured diff review, pinned cross-repo sync SOPs, mobile E2EE control, and cross-agent session takeover.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/base-stablyai%2Forca%20v1.4.309-0ea5e9?style=flat-square" alt="Based on stablyai/orca v1.4.309" />
  <img src="https://img.shields.io/badge/license-MIT-10b981?style=flat-square" alt="License: MIT" />
  <img src="https://img.shields.io/badge/platform-macOS%20(primary)-64748b?style=flat-square" alt="Platform: macOS" />
  <img src="https://img.shields.io/badge/node-24%20%7C%20pnpm%2012.18-6366f1?style=flat-square" alt="Node 24 | pnpm 12.18" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.upstream.md">Upstream Orca README</a>
</p>

> **Upstream Attribution:** BingBing is a downstream fork/customization of [`stablyai/orca`](https://github.com/stablyai/orca) (aligned to `v1.4.309`, `main` anchor `7fe0950b1`), released under the original [MIT License](LICENSE) (`Copyright (c) 2026 Lovecast Inc.`). All core Orca IDE capabilities remain intact; custom additions are isolated behind minimal `// <ORCA-LOCAL-MOD>` hooks for low-conflict upstream syncing.

---

## Architecture & Agent Pipeline

BingBing adds a dedicated **Team Studio** view to Orca's left rail (and mobile companion), coordinating four complementary CLI/IDE agents while keeping all custom code isolated in `custom/team-hub/` and `local-mod/`.

```mermaid
flowchart LR
  U["User / Mobile / Feishu Inbox"] --> K["Kiro (Coordinator)"]
  K <--> A["Antigravity (Architecture & Fallback)"]
  K --> C["Codex (Implementation & Tests)"]
  C --> R["Cursor (Review & Orphan Scan)"]
  R --> K
  K --> B["Local team-board (:18787 SSE)"]
  B <--> UI["BingBing Desktop & Mobile RPC"]
  V["Orca ai-vault (External Sessions)"] --> T["Takeover Bundle (~/.orca/takeovers/)"]
  T --> K
```

| Agent | Codename | Pair | Primary Role |
| --- | --- | --- | --- |
| **Kiro** | Iron Man | Pair A | Coordinator dispatch & plan verification |
| **Antigravity** | Captain America | Pair A | Architecture design, root-cause analysis & fallback coordinator |
| **Codex** | Thor | Pair B | Strict implementation & unit testing |
| **Cursor** | Hulk | Pair B | Code review, orphan-file scan (veto) & A/B verification |

> Note: BingBing's Team Studio UI copy is currently in Simplified Chinese (matching the original author's workflow), while upstream Orca UI supports full upstream localization.

---

## Key Features

- **Team Studio Cockpit** — Chronologically interleaved coordinator turns and worker reports, powered by SSE (`/api/stream`) with real-time connection indicators instead of blind polling.
- **Live Model & Effort Hot-Switch** — Inspect and switch models and reasoning effort levels directly on each of the four agent cards, backed by `~/.orca/team-models.json` and synced with Orca's launch choices.
- **Structured Diff & Activity Inspection** — Lazy-loaded `git diff --stat` and unified patch viewer (`TeamHubWorkerDiffPanel`) for every worker worktree, alongside structured tool-call and transcript timelines.
- **Cross-Agent Session Takeover (`ai-vault`)** — Inherit context from historical sessions across Antigravity, Codex, Cursor, Kiro, Claude, OpenCode, Cline, Copilot, and other agents indexed by Orca's native `ai-vault`. Generates a read-only 3-layer bundle under `~/.orca/takeovers/` (`TAKEOVER_BRIEF.md`, `FULL_TRANSCRIPT.md`, discovered Markdown artifacts, and a live Git snapshot) and hands it off to either the 4-agent team or a single fast-lane agent.
- **Fast Lane Direct Launch** — Spin up a single agent directly via `orca agent launch` for smaller tasks, and escalate to the 4-agent team in one click.
- **Pinned Framework Sync & Custom SOP Library** — Manage reusable single-repo SOPs and cross-repo Git sync presets in `~/.orca/team-sync-presets.json`. Auto-detects baseline commit SHAs, queues and auto-relays concurrent sync jobs, passes `TEAM_TARGET_CWD`, and runs post-sync verification to confirm the source repository stays strictly clean.
- **Worktree Branch Manager** — Highlights unmerged worktree branches scoped to unmerged Team tasks, with one-click merge into the main branch and safe worktree removal.
- **Watchdog, Scheduled Patrol & Receipts** — Detects trust prompts, model/effort errors, exited sessions, and silent stalls with global intervention popups. Includes optional daily patrol (macOS notification + optional Feishu custom-bot webhook card) and a per-task receipt ledger tracking credits and duration.
- **Optional Feishu Gateway Inbox** — Reads local `feishu-codex-gateway` status and SQLite task queues (configurable via `FEISHU_GATEWAY_LABEL` and `FEISHU_TEAMS_JSON`) to forward incoming requests to the coordinator. Stays gracefully inactive if not installed.
- **Mobile Companion Parity** — Exposes 25 `customTeamHub.*` RPC methods (verified free of `electron` imports) plus dedicated mobile screens for remote task dispatch, model switching, live logs & diffs, branch cleanup, sync presets, and session takeover.
- **Low-Conflict Upstream Sync & Packaging** — Tracks `stablyai/orca` stable releases via their linear anchor on `upstream/main` (avoiding detached release-tag `package.json` conflicts), with dry-run conflict checks, automatic backup tags, rollback, and standalone `/Applications/饼饼.app` bundling.

---

## Repository Layout & Isolation

Only **26** upstream files are modified, each wrapped in paired `// <ORCA-LOCAL-MOD: MOD-xxx>` markers. See [local-mod/MOD_REGISTRY.md](local-mod/MOD_REGISTRY.md) for the full registry.

```text
.
├── local-mod/                           # Upstream sync, isolated toolchain wrapper, icon builder, macOS packaging
│   ├── assets/icons/                    # Bundled concept-a (default) & concept-b tech icons
│   ├── apply-icon.sh                    # Switch icon variant (a | b) & regenerate .icns/.png/avatar
│   ├── autostart.sh                     # macOS LaunchAgent manager (com.bingbing.app)
│   ├── build-and-install-app.sh         # Build & ad-hoc sign standalone /Applications/饼饼.app
│   ├── dev.sh                           # Launch dev build without touching /Applications/Orca.app
│   ├── orca-env.sh                      # Wrapper for optional isolated Node 24 toolchain
│   ├── resolve-mod-conflicts.mjs        # Auto-resolver for additive <ORCA-LOCAL-MOD> boundary conflicts
│   └── sync-upstream.sh                 # Sync against stablyai/orca stable release anchors
├── src/
│   ├── main/custom/team-hub/            # IPC handlers, SSE client, RPC methods, sync, watchdog, takeover
│   ├── preload/api/custom/              # Preload bridge exposing window.api.teamHub
│   ├── renderer/src/custom/team-hub/    # Team Studio React UI, stores, modals, styles
│   └── shared/custom/team-hub/          # Shared TypeScript contracts & RPC method names
├── mobile/src/custom/team-hub/          # Mobile companion UI & RPC client
├── .github/workflows-upstream/          # Upstream CI workflows archived to avoid failing on forks
├── README.upstream.md                   # Original stablyai/orca README
└── LICENSE                              # MIT License (Copyright (c) 2026 Lovecast Inc.)
```

---

## External Local Dependencies (Important)

BingBing ships the complete desktop app, IPC/RPC layer, mobile screens, `ai-vault` takeover extractor, and upstream sync/packaging toolchain.

To use the **4-agent Team orchestration board** live, it connects to two external local components outside this repository:
1. **`~/.orca/team-board/team_board.py`** — Local HTTP/SSE board daemon (default port `18787`, or configured in `~/.orca/team-board/team-board.port`) serving task snapshots and `/api/stream`.
2. **`~/.local/bin/team`** — Local CLI dispatcher invoked when creating/steering Team tasks.

Without those two components, standard Orca IDE features, `ai-vault`, and the UI shell continue to work normally, while the Team Studio panel reports a disconnected board state.

---

## Getting Started (macOS)

### Prerequisites

- **Node.js 24** and **pnpm 12.18.0** (matching `package.json`; optionally placed inside `local-mod/.toolchain/` and invoked via `./local-mod/orca-env.sh`)
- **Rust (`cargo`)** to compile native helpers — **or** stock `/Applications/Orca.app` installed (used automatically by `local-mod/seed-rust-helpers-from-stock.mjs` when `cargo` is absent)
- Any CLI agents you want to run (e.g., Kiro, Antigravity, Codex, Cursor, Claude Code)

### Install & Run in Dev Mode

```bash
git clone https://github.com/wzi8345-hue/BingBing.git
cd BingBing

./local-mod/orca-env.sh pnpm install
./local-mod/dev.sh
```

`dev.sh` uses an isolated dev profile and port so it never interferes with stock `/Applications/Orca.app`.

### Build Standalone Desktop App

```bash
# Build, ad-hoc sign, and install to /Applications/饼饼.app (keeps /Applications/Orca.app intact)
./local-mod/build-and-install-app.sh

# Or stage under dist/stage-<timestamp>/饼饼.app without touching /Applications
./local-mod/build-and-install-app.sh a --stage-only

# Switch between bundled icons (a = Quad-Core Orbital Nexus, b = Aegis Command Lattice)
./local-mod/apply-icon.sh a
./local-mod/apply-icon.sh b

# Optional: manage macOS login autostart (LaunchAgent: com.bingbing.app)
./local-mod/autostart.sh status
./local-mod/autostart.sh enable
```

> If macOS App Management privacy permissions block background replacement of `/Applications/饼饼.app`, `build-and-install-app.sh` keeps the existing app untouched and prints a one-line `ditto` command to run in Terminal.

### Local Configuration (`~/.orca/`)

All personal paths, presets, and webhooks live locally under `~/.orca/` (never committed to Git). Example `~/.orca/team-sync-presets.json`:

```json
{
  "version": 2,
  "presets": [
    {
      "id": "local-dev",
      "kind": "framework-sync",
      "name": "Local Dev Sync",
      "subtitle": "Align main branch changes into local dev checkout",
      "badge": "dev",
      "accent": "kiro",
      "shortNamePrefix": "sync-local-dev",
      "projectPath": "/path/to/my-app",
      "sourceRepoPath": "/path/to/my-app",
      "sourceBranch": "main",
      "targetRepoPath": "/path/to/my-app-dev",
      "targetBranch": "dev",
      "lastSyncedSourceSha": null,
      "lastTriggeredAt": null,
      "lastTaskId": null,
      "scopeSummary": ["Keep source repository strictly read-only"],
      "verifyCommands": ["cd <TARGET> && pnpm test"],
      "extraRules": "",
      "builtIn": true
    }
  ]
}
```

Other runtime files managed automatically:
- `~/.orca/team-models.json` — Per-agent model and reasoning-effort selections
- `~/.orca/bingbing-mod-repo.json` — Pointer to your local clone for in-app update checks
- `~/.orca/takeovers/` & `~/.orca/team-takeovers.json` — Generated read-only session takeover bundles and history
- Optional Feishu gateway env vars: `FEISHU_GATEWAY_LABEL`, `FEISHU_TEAMS_JSON`

---

## Syncing with Upstream `stablyai/orca`

Because `stablyai/orca` has a large history, this repository is published as a clean snapshot aligned to `v1.4.309`. See [local-mod/README.md](local-mod/README.md) for configuring a lightweight `--filter=tree:0` upstream remote, running `--dry-run` preflight checks, and rolling back with `./local-mod/sync-upstream.sh`.

```bash
# Check status against upstream
./local-mod/sync-upstream.sh --status --fetch

# Non-destructive in-memory merge preflight
./local-mod/sync-upstream.sh --dry-run

# Sync to latest stable release linear anchor
./local-mod/sync-upstream.sh
```

---

## Testing & Verification

```bash
# Run custom Team Hub unit tests
./local-mod/orca-env.sh pnpm exec vitest run --config config/vitest.config.ts \
  src/main/custom/team-hub src/renderer/src/custom/team-hub src/shared/custom/team-hub

# Type-check desktop & runtime electron-free boundary
./local-mod/orca-env.sh pnpm tc
./local-mod/orca-env.sh pnpm run check:runtime-electron-ratchet

# Lint custom modules
./local-mod/orca-env.sh pnpm exec oxlint \
  src/main/custom/team-hub src/renderer/src/custom/team-hub src/shared/custom/team-hub mobile/src/custom/team-hub
```

---

## Notes & Privacy

- All personal paths, internal project names, and custom portrait assets were removed prior to open-sourcing; this repository ships with generic template paths (`~/projects/my-app*`) and abstract geometric icons (`concept-a` / `concept-b`).
- Upstream CI workflows live in [.github/workflows-upstream/](.github/workflows-upstream/README.md) so forks do not trigger upstream-only runners or scheduled jobs.

## License

Licensed under the [MIT License](LICENSE). Built on top of [`stablyai/orca`](https://github.com/stablyai/orca) (`Copyright (c) 2026 Lovecast Inc.`).
