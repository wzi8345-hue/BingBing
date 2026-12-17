# Orca 本地魔改 & 上游自动拉齐工作流指南

本仓库克隆自 [`stablyai/orca`](https://github.com/stablyai/orca)，已针对 Orca 仓库的两个特殊点做了专门优化：

1. **防超大规模拉取**：`stablyai/orca` 历史体积约 **4.77 GB**、有 **25,000+ 远程分支** 和 **2,300+ Tag**。本仓库已配置为 `--filter=tree:0`（无树按需拉取）+ 仅追踪 `upstream/main` + `--no-tags`，日常拉取只需数秒，本地 `.git` 仅百余 MB。
2. **避开 Orca 游离 Release Tag 的必现冲突**：Orca 的 CI（`.github/workflows/release-cut.yml`）发版时是从 `main` 切出游离提交、改写 `package.json` 版本号后打 `v1.4.xxx` Tag，且不合回 `main`，导致 `v1.4.304` 与 `v1.4.305` 并非父子关系，直接 merge 每次必现 `package.json` 冲突。本同步脚本默认追踪 **最新已发布稳定 Release 在 `upstream/main` 上的线性锚点（`merge-base`）**，既享稳定发版节奏，又保证每次升级严格线性、零假冲突，且可随时与 `upstream/main` 互切。

---

## 一、分支结构与纪律

| 分支                      | 用途                                 | 纪律                                                |
| ------------------------- | ------------------------------------ | --------------------------------------------------- |
| `main`                    | `upstream/main` 的 1:1 纯净镜像      | **严禁**直接提交任何魔改代码；由同步脚本自动快进    |
| `custom/main`             | 你的本地魔改主分支（日常开发在这里） | 所有魔改提交与上游同步合入均在此分支进行            |
| `custom/feat-xxx`（可选） | 较大的实验性魔改特性分支             | 从 `custom/main` 切出，验证完再合并回 `custom/main` |

已为你开启的仓库级安全配置：

- `remote.upstream.pushurl = DISABLED`：彻底杜绝误推到官方仓库。
- `rerere.enabled = true` & `rerere.autoupdate = true`：解决过一次的合并冲突会被 Git 自动记住。
- `merge.conflictstyle = zdiff3`：冲突块同时显示「你的改法 / 共同基线 / 上游改法」，解冲突一目了然。
- `diff.algorithm = histogram`：面对上游重构时 diff 更准确、误冲突更少。

---

## 二、日常拉齐上游的常用命令

都在仓库根目录（如 `~/BingBing`）下执行：

```bash
# 1. 查看当前同步状态、已魔改文件清单（加 --fetch 顺带联网检查有无新版本）
./local-mod/sync-upstream.sh --status --fetch

# 2. 【推荐先跑】无损预检：拉取上游并在内存中模拟三方合并，提前看有没有冲突或重叠文件
./local-mod/sync-upstream.sh --dry-run

# 3. 一键拉齐到最新已发布稳定 Release（默认模式，Merge 策略，合并前自动打备份 Tag）
./local-mod/sync-upstream.sh

# 4. 如果想直接追 upstream/main 最新提交（前沿版）
./local-mod/sync-upstream.sh --dry-run --main
./local-mod/sync-upstream.sh --main

# 5. 拉齐到指定 Release 版本（例如 v1.4.305）对应的 main 线性锚点
./local-mod/sync-upstream.sh --tag v1.4.305

# 6. 合并后如发现不满意，一键回滚到同步前状态
./local-mod/sync-upstream.sh --list-backups
./local-mod/sync-upstream.sh --rollback
```

> **提示**：如本次同步涉及 `pnpm-lock.yaml` / `package.json` 改动，脚本会自动提醒；加 `--install` 可在合并干净后自动运行 `pnpm install`。

---

## 三、如何接入你自己的 GitHub 远程备份（可选，随时可加）

目前仅配置了只读 `upstream`，如果你之后想把 `custom/main` 备份到自己的私有/公开 GitHub 仓库：

```bash
# 示例：用 gh 建一个私有仓库作为 origin（不改动 upstream）
gh repo create BingBing --private
git remote add origin git@github.com:<your-username>/BingBing.git
git push -u origin main custom/main
```

配置 `origin` 后，之后运行 `./local-mod/sync-upstream.sh --push` 即可同步完自动推送到你的远端。

---

## 四、本地隔离运行环境与启动（不影响全局 Node / 正式版 Orca）

为了不改动你本机全局的 Node 22（Hermes）与 pnpm 9，本仓库在 `local-mod/.toolchain/`（已写入 `.git/info/exclude`，不入库）中独立内置了 Orca 要求的运行时：

- **Node.js**：`v24.24.0`（`local-mod/.toolchain/node/bin/node`）
- **pnpm**：`12.18.0`（`local-mod/.toolchain/node/bin/pnpm`）
- **Bun**：`1.4.4`（`node_modules/.bin/bun`）

日常开发、类型检查、安装依赖、启动开发版统一走隔离包装脚本：

```bash
# 一键启动本地魔改版 Orca（独立 dev profile 与端口，不影响 /Applications/Orca.app）
./local-mod/dev.sh

# 首次启动时如需从现有 profile 导入工作区/设置，可加 --seed-profile
./local-mod/dev.sh --seed-profile

# 在隔离的 Node 24 + pnpm 12 + Bun 1.4.4 环境中执行任意 Orca 命令
./local-mod/orca-env.sh pnpm install
./local-mod/orca-env.sh pnpm tc
./local-mod/orca-env.sh pnpm test

# 若上游升级 Electron 版本且直连 GitHub 较慢，可走国内镜像重装 Electron 与原生模块：
ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/" ELECTRON_CUSTOM_DIR="{{ version }}" \
  ./local-mod/orca-env.sh pnpm run rebuild:electron

# 切换专属科技感图标（a = 四核轨道中枢，b = 四象晶核；拉齐上游后如图标被覆盖也可重跑）
./local-mod/apply-icon.sh a
./local-mod/apply-icon.sh b

# 管理电脑开机自动启动（LaunchAgent：com.bingbing.app）
./local-mod/autostart.sh status
./local-mod/autostart.sh enable
./local-mod/autostart.sh disable

# 打包安装独立 App 到 /Applications/饼饼.app（不覆盖原版 Orca.app）
./local-mod/build-and-install-app.sh
```
