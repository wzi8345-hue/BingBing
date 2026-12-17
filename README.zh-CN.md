<h1 align="center">
  <img src="resources/build/icon.png" alt="饼饼 (BingBing)" width="72" valign="middle" />
  <br />
  饼饼 · BingBing
</h1>

<p align="center">
  <strong>基于 <a href="https://github.com/stablyai/orca">Orca</a> 打造的多 Agent 联合编排桌面中枢（Team Studio）。</strong><br />
  面向异构 Coding Agent 协同（Kiro · Antigravity · Codex · Cursor），内置 SSE 实时流、模型与推理强度热切换、结构化 Diff 检视、固定跨仓同步/SOP 库、移动端 E2EE 远程控制与跨 Agent 会话接管。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/base-stablyai%2Forca%20v1.4.309-0ea5e9?style=flat-square" alt="Based on stablyai/orca v1.4.309" />
  <img src="https://img.shields.io/badge/license-MIT-10b981?style=flat-square" alt="License: MIT" />
  <img src="https://img.shields.io/badge/platform-macOS%20(主力)-64748b?style=flat-square" alt="Platform: macOS" />
  <img src="https://img.shields.io/badge/node-24%20%7C%20pnpm%2012.18-6366f1?style=flat-square" alt="Node 24 | pnpm 12.18" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="README.upstream.md">上游 Orca README</a>
</p>

> **上游致谢与协议说明：** 饼饼（BingBing）基于开源项目 [`stablyai/orca`](https://github.com/stablyai/orca)（已对齐 `v1.4.309`，`main` 线性锚点 `7fe0950b1`）进行二次开发，遵循原始 [MIT License](LICENSE)（`Copyright (c) 2026 Lovecast Inc.`）。完整保留 Orca 全部原生 IDE 能力，所有自定义代码均通过极小 `// <ORCA-LOCAL-MOD>` 钩子隔离，便于长期低冲突跟进上游更新。

---

## 架构与 4-Agent 协同分工

饼饼在 Orca 左侧导航栏与移动端中增加了专属 **Team 编排中枢**，将四个互补的 CLI/IDE Agent 组织为「主控调度 + 方案架构 + 严格执行 + 独立审查」流水线：

```mermaid
flowchart LR
  U["用户 / 移动端 / 飞书收件箱"] --> K["Kiro · 钢铁侠（总控调度）"]
  K <--> A["Antigravity · 美国队长（架构/兜底）"]
  K --> C["Codex · 雷神（编码与单测）"]
  C --> R["Cursor · 浩克（审查/孤儿扫描）"]
  R --> K
  K --> B["本地 team-board (:18787 SSE)"]
  B <--> UI["饼饼 桌面端 & 移动端 RPC"]
  V["Orca ai-vault（外部 Agent 会话）"] --> T["只读接管包 (~/.orca/takeovers/)"]
  T --> K
```

| Agent | 代号 | 分组 | 核心职责 |
| --- | --- | --- | --- |
| **Kiro** | 钢铁侠 | Pair A | 总控调度、任务拆解与方案核对 |
| **Antigravity** | 美国队长 | Pair A | 架构方案、根因分析，可作为总控兜底 |
| **Codex** | 雷神 | Pair B | 严格按方案执行编码与单元测试 |
| **Cursor** | 浩克 | Pair B | 代码审查、孤儿文件扫描（一票否决）与 A/B 核验 |

---

## 核心特性

- **Team Studio 主交互中枢** — 将总控轮次、用户插话与各 Worker 执行汇报按时间顺序交错呈现；通过 SSE（`/api/stream`）实时推送状态，替代盲轮询。
- **全员模型与推理强度实时热切换** — 4 张 Agent 卡片均支持直接查看并切换模型与推理强度（持久化至 `~/.orca/team-models.json` 并联动 Orca 原生启动选项）。
- **结构化 Diff 与执行过程检视** — 懒加载每个 Worker worktree 的 `git diff --stat` 与 unified patch（`TeamHubWorkerDiffPanel`），配合步骤级活动时间线与完整日志面板。
- **跨 Agent 会话接管（`ai-vault`）** — 复用 Orca 原生 `ai-vault`，浏览并接管来自 Antigravity、Codex、Cursor、Kiro、Claude、OpenCode、Cline、Copilot 等外部 Agent App 的历史会话。自动在 `~/.orca/takeovers/` 生成只读三层交接包（`TAKEOVER_BRIEF.md`、`FULL_TRANSCRIPT.md`、关联 Markdown 产物与实时 Git 快照），可一键交给 4-Agent 团队或单 Agent 快车道继续执行（桌面端与移动端同步支持）。
- **单 Agent 快车道** — 轻量任务可通过 `orca agent launch` 一键直启单个 Agent，必要时随时升级转交 4-Agent 团队。
- **固定框架同步与自定义 SOP 库** — 支持单仓固定 SOP（评测/巡检/周报）与双仓 Git 同步预设，配置存于 `~/.orca/team-sync-presets.json`。支持自动识别目标仓基线 SHA、多任务自动排队接力、`TEAM_TARGET_CWD` 透传以及同步后双仓干净度校验（防止误改源仓）。
- **Worktree 分支管理** — 仅聚焦尚未合入主分支的 Team 任务 worktree，清晰标注合入状态，支持一键合入主分支并安全下线 worktree。
- **Watchdog 守护、定时巡检与回执账本** — 自动识别信任确认弹窗、模型/强度报错、会话异常退出与长时静默卡死并弹出全局介入提示；支持可选定时巡检（macOS 桌面通知 + 可选飞书自定义机器人 Webhook 卡片）与任务耗时/额度回执账本。
- **可选飞书网关收件箱** — 对接本地可选的 `feishu-codex-gateway`（通过 `FEISHU_GATEWAY_LABEL`、`FEISHU_TEAMS_JSON` 配置），将飞书消息一键转交总控跟进；未部署时自动静默显示离线。
- **移动端 E2EE 同步** — 暴露 25 个 `customTeamHub.*` 远程 RPC 方法（已通过 `check:runtime-electron-ratchet` 确保零 `electron` 依赖），在手机端即可远程派发任务、切换模型、查看实时日志与 Diff、清理分支、触发固定同步与接管会话。
- **低冲突上游拉齐与独立 App 打包** — `./local-mod/sync-upstream.sh` 自动追踪 `stablyai/orca` 最新稳定 Release 在 `upstream/main` 上的线性锚点（避开游离发版 Tag 导致的 `package.json` 假冲突），支持 `--dry-run` 内存预演、自动备份标签、一键回滚，以及不覆盖原版 `/Applications/Orca.app` 的独立打包脚本。

---

## 目录结构与隔离原则

全仓库仅在 **26** 个上游文件中插入了极小钩子，并统一使用成对 `// <ORCA-LOCAL-MOD: MOD-xxx>` 注释包裹，完整清单见 [local-mod/MOD_REGISTRY.md](local-mod/MOD_REGISTRY.md)。

```text
.
├── local-mod/                           # 上游同步、隔离工具链包装、图标构建、macOS 打包脚本
│   ├── assets/icons/                    # 内置 concept-a（默认）与 concept-b 抽象科技图标
│   ├── apply-icon.sh                    # 一键切换图标（a | b）并生成 .icns/.png/头像
│   ├── autostart.sh                     # macOS 开机自启管理（com.bingbing.app）
│   ├── build-and-install-app.sh         # 构建、签名并安装独立 /Applications/饼饼.app
│   ├── dev.sh                           # 开发模式启动（独立 profile，不影响原版 Orca.app）
│   ├── orca-env.sh                      # 隔离 Node 24 工具链环境包装器
│   ├── resolve-mod-conflicts.mjs        # <ORCA-LOCAL-MOD> 边界冲突自动消解器
│   └── sync-upstream.sh                 # 上游 stablyai/orca 稳定版线性锚点同步脚本
├── src/
│   ├── main/custom/team-hub/            # 主进程 IPC、SSE、RPC、同步队列、Watchdog、会话接管
│   ├── preload/api/custom/              # Preload 桥接（暴露 window.api.teamHub）
│   ├── renderer/src/custom/team-hub/    # Team Studio React 界面、Store、弹窗与样式
│   └── shared/custom/team-hub/          # 共享类型定义与 RPC 方法名
├── mobile/src/custom/team-hub/          # 移动端远程控制界面与 RPC 客户端
├── .github/workflows-upstream/          # 归档的上游 CI workflow（避免在 Fork 上报错）
├── README.upstream.md                   # 上游 stablyai/orca 原始 README
└── LICENSE                              # MIT License (Copyright (c) 2026 Lovecast Inc.)
```

---

## 外部本地依赖说明

本仓库包含完整的桌面端界面、主进程 IPC/RPC 层、移动端页面、`ai-vault` 会话接管提取器以及上游同步与打包脚本。

若要实时驱动 **4-Agent Team 编排看板**，本机需额外提供两个外部组件（不包含在本仓库中）：
1. **`~/.orca/team-board/team_board.py`** — 本地 HTTP/SSE 看板守护进程（默认端口 `18787`，可通过 `~/.orca/team-board/team-board.port` 覆盖），提供任务快照与 `/api/stream` 事件流。
2. **`~/.local/bin/team`** — 创建/驱动 Team 任务的本地 CLI 入口。

未部署上述两个组件时，Orca 全部原生 IDE 能力、`ai-vault` 与界面框架均可正常使用，仅 Team 看板区域会提示未连接。

---

## 快速开始（macOS）

### 环境要求

- **Node.js 24** 与 **pnpm 12.18.0**（与 `package.json` 一致；也可放入 `local-mod/.toolchain/` 并通过 `./local-mod/orca-env.sh` 隔离调用）
- **Rust (`cargo`)** 用于编译原生辅助程序 — **或**已安装官方 `/Applications/Orca.app`（无 `cargo` 时 `local-mod/seed-rust-helpers-from-stock.mjs` 会自动复用）
- 你希望编排的本地 CLI Agent（如 Kiro、Antigravity、Codex、Cursor、Claude Code 等）

### 安装依赖与开发启动

```bash
git clone https://github.com/wzi8345-hue/BingBing.git
cd BingBing

./local-mod/orca-env.sh pnpm install
./local-mod/dev.sh
```

`dev.sh` 使用独立的开发 profile 与端口，不会影响系统已安装的 `/Applications/Orca.app`。

### 打包为独立桌面应用

```bash
# 编译、签名并安装到 /Applications/饼饼.app（不覆盖原版 /Applications/Orca.app）
./local-mod/build-and-install-app.sh

# 仅构建到 dist/stage-<时间戳>/饼饼.app，不直接替换 /Applications
./local-mod/build-and-install-app.sh a --stage-only

# 切换内置科技感图标（a = 四核轨道中枢，b = 四象晶核）
./local-mod/apply-icon.sh a
./local-mod/apply-icon.sh b

# 可选：管理 macOS 开机自启（LaunchAgent：com.bingbing.app）
./local-mod/autostart.sh status
./local-mod/autostart.sh enable
```

> 若 macOS「App 管理」隐私权限拦截后台替换 `/Applications/饼饼.app`，脚本会保持原应用完好，并输出一行 `ditto` 命令供你在系统终端直接执行完成替换。

### 本地配置文件（`~/.orca/`）

所有个人路径、同步预设与 Webhook 均存放在本机 `~/.orca/`（不会提交到 Git）。`~/.orca/team-sync-presets.json` 示例：

```json
{
  "version": 2,
  "presets": [
    {
      "id": "local-dev",
      "kind": "framework-sync",
      "name": "本地 dev 同步",
      "subtitle": "将主仓 main 最新改动同步至本地开发副本",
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
      "scopeSummary": ["源仓库严格只读，所有修改落入目标目录"],
      "verifyCommands": ["cd <TARGET> && pnpm test"],
      "extraRules": "",
      "builtIn": true
    }
  ]
}
```

其他自动维护的本地运行时文件：
- `~/.orca/team-models.json` — 各 Agent 模型与推理强度配置
- `~/.orca/bingbing-mod-repo.json` — 指向本地仓库目录，供应用内更新检查使用
- `~/.orca/takeovers/` 与 `~/.orca/team-takeovers.json` — 跨 Agent 会话接管包与历史记录
- 可选飞书网关环境变量：`FEISHU_GATEWAY_LABEL`、`FEISHU_TEAMS_JSON`

---

## 同步上游 `stablyai/orca`

由于上游 `stablyai/orca` 完整历史体积较大，本仓库以对齐 `v1.4.309` 的干净快照发布。如需长期拉齐上游，请参考 [local-mod/README.md](local-mod/README.md) 配置 `--filter=tree:0` 轻量 `upstream` 远端并使用 `./local-mod/sync-upstream.sh`：

```bash
# 查看与上游的版本状态
./local-mod/sync-upstream.sh --status --fetch

# 无损内存预演合并冲突
./local-mod/sync-upstream.sh --dry-run

# 拉齐到最新稳定 Release 的 main 线性锚点
./local-mod/sync-upstream.sh
```

---

## 验证与测试

```bash
# 运行 Team Hub 单元测试
./local-mod/orca-env.sh pnpm exec vitest run --config config/vitest.config.ts \
  src/main/custom/team-hub src/renderer/src/custom/team-hub src/shared/custom/team-hub

# 桌面端类型检查与 runtime 零 electron 边界检查
./local-mod/orca-env.sh pnpm tc
./local-mod/orca-env.sh pnpm run check:runtime-electron-ratchet

# Lint 检查自定义模块
./local-mod/orca-env.sh pnpm exec oxlint \
  src/main/custom/team-hub src/renderer/src/custom/team-hub src/shared/custom/team-hub mobile/src/custom/team-hub
```

---

## 开源脱敏说明

- 开源导出前已清理全部个人本机路径、内部项目名称及个人定制形象原图；仓库仅包含通用占位路径（`~/projects/my-app*`）与抽象几何图标（`concept-a` / `concept-b`）。
- 原上游 CI workflow 已归档至 [.github/workflows-upstream/](.github/workflows-upstream/README.md)，避免在 Fork 或克隆仓库上因缺少上游 Runner/Secrets 产生失败告警。

## 开源协议

基于 [MIT License](LICENSE) 开源，衍生自 [`stablyai/orca`](https://github.com/stablyai/orca)（`Copyright (c) 2026 Lovecast Inc.`）。
