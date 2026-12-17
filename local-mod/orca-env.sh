#!/usr/bin/env bash
# ==============================================================================
# Orca 隔离工具链环境包装器（Node 24 + pnpm 12.18.0 + Bun 1.4.4）
#
# 用法 1（直接执行任意命令）：
#   ./local-mod/orca-env.sh node -v
#   ./local-mod/orca-env.sh pnpm install
#   ./local-mod/orca-env.sh pnpm tc
#   ./local-mod/orca-env.sh pnpm dev
#
# 用法 2（在当前终端中临时启用）：
#   source ./local-mod/orca-env.sh
# ==============================================================================

_ORCA_ENV_SOURCE="${BASH_SOURCE[0]:-$0}"
_ORCA_MOD_DIR="$(cd "$(dirname "$_ORCA_ENV_SOURCE")" && pwd)"
_ORCA_TC_DIR="$_ORCA_MOD_DIR/.toolchain"

_ORCA_PREPEND=""
if [[ -d "$_ORCA_TC_DIR/node/bin" ]]; then
  _ORCA_PREPEND="$_ORCA_TC_DIR/node/bin"
fi
if [[ -d "$_ORCA_TC_DIR/bun" ]]; then
  _ORCA_PREPEND="${_ORCA_PREPEND:+${_ORCA_PREPEND}:}$_ORCA_TC_DIR/bun"
elif [[ -x "$_ORCA_MOD_DIR/../node_modules/.bin/bun" ]]; then
  _ORCA_PREPEND="${_ORCA_PREPEND:+${_ORCA_PREPEND}:}$_ORCA_MOD_DIR/../node_modules/.bin"
fi

if [[ -n "$_ORCA_PREPEND" ]]; then
  export PATH="${_ORCA_PREPEND}:${PATH}"
fi
# 避免从打包后的 Electron 应用触发构建/安装时继承 NODE_ENV=production 或 ELECTRON_RUN_AS_NODE
unset NODE_ENV ELECTRON_RUN_AS_NODE 2>/dev/null || true

# 判断是被 source 还是被直接执行
if [[ "${BASH_SOURCE[0]:-}" != "" && "${BASH_SOURCE[0]}" != "$0" ]]; then
  return 0
fi

set -euo pipefail
if [[ $# -eq 0 ]]; then
  echo "Orca 隔离工具链环境："
  echo "  node: $(command -v node) ($(node -v 2>/dev/null || echo 'N/A'))"
  echo "  pnpm: $(command -v pnpm) ($(pnpm -v 2>/dev/null || echo 'N/A'))"
  echo "  bun:  $(command -v bun) ($(bun -v 2>/dev/null || echo 'N/A'))"
  echo ""
  echo "用法：./local-mod/orca-env.sh <命令...>"
  echo "示例：./local-mod/orca-env.sh pnpm dev"
  exit 0
fi

exec "$@"
