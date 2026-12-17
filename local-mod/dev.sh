#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# 一键启动本地魔改版 Orca（使用隔离的 Node 24 + pnpm 12.18.0 + Bun 1.4.4）
# 使用独立 dev profile 与端口，不影响系统里已安装的 /Applications/Orca.app。
#
# 示例：
#   ./local-mod/dev.sh                  # 标准开发启动（共享 orca-dev profile）
#   ./local-mod/dev.sh --seed-profile   # 首次启动时从现有 profile 拷贝项目/工作区配置
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$REPO_ROOT"
exec "$SCRIPT_DIR/orca-env.sh" pnpm dev "$@"
