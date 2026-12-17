#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# 一键打包并安装专属魔改桌面应用 /Applications/饼饼.app
# - 不覆盖原版 /Applications/Orca.app（原版保留作安全备份）
# - 共享 ~/Library/Application Support/orca，无缝继承工作区、历史 Run、team-board 与 4-Agent 编排
# - 已内置屏蔽官方自动覆盖更新（仅通过 ./local-mod/sync-upstream.sh + 本脚本受控升级）
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DISPLAY_NAME="饼饼"
TARGET_APP="/Applications/${APP_DISPLAY_NAME}.app"
STAGING_DIR="$REPO_ROOT/dist/stage-$(date +%Y%m%d-%H%M%S)"
STAGED_APP="$STAGING_DIR/${APP_DISPLAY_NAME}.app"
ENTITLEMENTS="$REPO_ROOT/resources/build/entitlements.mac.plist"

ICON_VARIANT="a"
INSTALL_ONLY=0
STAGE_ONLY=0
for arg in "$@"; do
  if [[ "$arg" == "--install-only" ]]; then
    INSTALL_ONLY=1
  elif [[ "$arg" == "--stage-only" ]]; then
    STAGE_ONLY=1
  else
    ICON_VARIANT="$arg"
  fi
done

mkdir -p "$HOME/.orca"
printf '{\n  "repoRoot": "%s"\n}\n' "$REPO_ROOT" >"$HOME/.orca/bingbing-mod-repo.json"

cd "$REPO_ROOT"

if [[ "$INSTALL_ONLY" -eq 0 ]]; then
  echo "[1/5] 确保已套用「饼饼」专属图标..."
  "$SCRIPT_DIR/apply-icon.sh" "$ICON_VARIANT" --no-hot-patch

  echo "[2/5] 检查并准备依赖与 macOS 原生辅助二进制..."
  if [[ ! -d "$REPO_ROOT/mobile/node_modules" ]]; then
    echo "  -> 首次打包：安装 mobile/ 子包依赖（构建内置 mobile-web 所需）..."
    "$SCRIPT_DIR/orca-env.sh" pnpm -C "$REPO_ROOT/mobile" install --frozen-lockfile
  fi
  "$SCRIPT_DIR/orca-env.sh" node "$SCRIPT_DIR/seed-rust-helpers-from-stock.mjs"

  echo "[3/5] 编译并打包 macOS 桌面应用（unpack 模式）..."
  export ORCA_REUSE_MACOS_NATIVE_HELPERS="${ORCA_REUSE_MACOS_NATIVE_HELPERS:-1}"
  export ELECTRON_MIRROR="${ELECTRON_MIRROR:-https://npmmirror.com/mirrors/electron/}"
  "$SCRIPT_DIR/orca-env.sh" pnpm run build:unpack
else
  echo "[1-3/5] --install-only：复用 dist/ 中最新已编译产物..."
fi

BUILT_APP="$(find "$REPO_ROOT/dist" -maxdepth 3 -name 'Orca.app' -type d | head -n 1 || true)"
if [[ -z "$BUILT_APP" || ! -d "$BUILT_APP" ]]; then
  echo "未在 dist/ 中找到生成的 Orca.app 包，请检查上方构建日志。" >&2
  exit 1
fi

echo "[4/5] 在本地暂存区完成中文名称「${APP_DISPLAY_NAME}」注入与签名..."
rm -rf "$STAGING_DIR"
mkdir -p "$STAGING_DIR"
ditto "$BUILT_APP" "$STAGED_APP"

# 移除官方 auto-updater 清单，双保险防止上游更新误覆盖本地魔改版
rm -f "$STAGED_APP/Contents/Resources/app-update.yml"

# 注入 Finder / Launchpad / Spotlight / Dock / 菜单栏中文显示名
# 保留 Info.plist 底层 CFBundleName=Orca 以兼容现有 macOS Keychain (Orca Safe Storage)，通过 InfoPlist.strings 显示「饼饼」
PLIST="$STAGED_APP/Contents/Info.plist"
/usr/bin/plutil -replace CFBundleDisplayName -string "$APP_DISPLAY_NAME" "$PLIST"
/usr/bin/plutil -replace LSHasLocalizedDisplayName -bool YES "$PLIST"

# 同步最近一次合入的官方 Release Tag 作为 CFBundleShortVersionString（避免直接改 package.json 引发上游合并冲突）
ALIGNED_TAG="$(git -C "$REPO_ROOT" log -n 40 --format='%s' | sed -nE 's/.*upstream (v[0-9]+\.[0-9]+\.[0-9]+).*/\1/p' | head -n 1 || true)"
if [[ -z "$ALIGNED_TAG" ]]; then
  ALIGNED_TAG="$(git -C "$REPO_ROOT" tag --merged HEAD 'v*' --sort=-version:refname | head -n 1 || true)"
fi
if [[ -n "$ALIGNED_TAG" ]]; then
  /usr/bin/plutil -replace CFBundleShortVersionString -string "${ALIGNED_TAG#v}" "$PLIST"
fi

for LOCALE in Base.lproj zh_CN.lproj zh-Hans.lproj en.lproj; do
  LDIR="$STAGED_APP/Contents/Resources/${LOCALE}"
  mkdir -p "$LDIR"
  cat >"$LDIR/InfoPlist.strings" <<EOF
"CFBundleDisplayName" = "${APP_DISPLAY_NAME}";
"CFBundleName" = "${APP_DISPLAY_NAME}";
EOF
done

# 在本地独立暂存目录完成重签与校验
xattr -cr "$STAGED_APP" 2>/dev/null || true
codesign --force --sign - --entitlements "$ENTITLEMENTS" "$STAGED_APP"
codesign --verify --strict "$STAGED_APP"

# 自动清理过期 stage-* 暂存包（仅保留最新 2 份，绝不删除当前正在运行的 饼饼.app 所在暂存目录）
prune_old_stages() {
  local keep=2
  local running_cmds
  running_cmds="$(ps -Ao command= 2>/dev/null | grep '饼饼.app/Contents/MacOS/Orca' || true)"
  local idx=0
  local dir
  while IFS= read -r dir; do
    [[ -z "$dir" ]] && continue
    idx=$((idx + 1))
    if [[ "$idx" -le "$keep" ]]; then
      continue
    fi
    if [[ -n "$running_cmds" ]] && printf '%s\n' "$running_cmds" | grep -Fq "$dir/"; then
      continue
    fi
    rm -rf "$dir" 2>/dev/null || true
  done < <(ls -1dt "$REPO_ROOT"/dist/stage-* 2>/dev/null || true)
}

prune_old_stages

if [[ "$STAGE_ONLY" -eq 1 ]]; then
  echo "BINGBING_STAGED_APP=${STAGED_APP}"
  exit 0
fi

if pgrep -f "/${APP_DISPLAY_NAME}.app/Contents/MacOS/Orca" >/dev/null 2>&1; then
  echo "  -> 检测到「${APP_DISPLAY_NAME}」正在运行，先优雅退出界面（后台 PTY 终端由守护进程无损保留）..."
  osascript -e "tell application \"${APP_DISPLAY_NAME}\" to quit" >/dev/null 2>&1 || true
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    pgrep -f "/${APP_DISPLAY_NAME}.app/Contents/MacOS/Orca" >/dev/null 2>&1 || break
    sleep 0.3
  done
fi

echo "  -> 正在安全原子替换 ${TARGET_APP}（绝不在无权限时破坏原应用）..."
BACKUP_APP="${TARGET_APP}.prev.$$"
REPLACED=0
if [[ -d "$TARGET_APP" ]]; then
  if mv "$TARGET_APP" "$BACKUP_APP" 2>/dev/null; then
    if ditto "$STAGED_APP" "$TARGET_APP" 2>/dev/null; then
      rm -rf "$BACKUP_APP" 2>/dev/null || true
      REPLACED=1
    else
      rm -rf "$TARGET_APP" 2>/dev/null || true
      mv "$BACKUP_APP" "$TARGET_APP" 2>/dev/null || true
    fi
  fi
else
  if ditto "$STAGED_APP" "$TARGET_APP" 2>/dev/null; then
    REPLACED=1
  fi
fi

if [[ "$REPLACED" -ne 1 ]]; then
  echo "" >&2
  echo "⚠️  macOS「App 管理 (App Management)」隐私权限拦截了后台替换 ${TARGET_APP}（原应用未被破坏）。" >&2
  echo "   完整签名的最新包已就绪于：${STAGED_APP}" >&2
  echo "   请在系统「终端 (Terminal)」执行一次以下命令完成正式替换：" >&2
  echo "   rm -rf \"${TARGET_APP}\" && ditto \"${STAGED_APP}\" \"${TARGET_APP}\" && ln -sf \"${TARGET_APP}/Contents/Resources/bin/orca\" /opt/homebrew/bin/orca" >&2
  exit 1
fi
rm -rf "$STAGING_DIR"

# 刷新 macOS LaunchServices，使应用程序文件夹 / Launchpad / Spotlight 立即识别新名称与图标
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
if [[ -x "$LSREGISTER" ]]; then
  "$LSREGISTER" -f "$TARGET_APP" >/dev/null 2>&1 || true
fi

echo "[5/5] 刷新 macOS 开机自启目标为 ${TARGET_APP}..."
"$SCRIPT_DIR/autostart.sh" enable

echo "完成！已安装 ${TARGET_APP}（专属科技感图标 + Team Studio + 继承全部 Team 编排与飞书机器人通道）。"
