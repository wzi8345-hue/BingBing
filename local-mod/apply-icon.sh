#!/usr/bin/env bash
set -euo pipefail

# 一键切换「饼饼」专属图标，并可热更新已安装的 /Applications/饼饼.app：
#   ./local-mod/apply-icon.sh a               # 科技感四核轨道中枢（默认）
#   ./local-mod/apply-icon.sh b               # 科技感四象晶核
# 可选第 2 参数：--no-hot-patch（仅更新仓库 resources/，不改已安装 App）

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
VARIANT="${1:-a}"
HOT_PATCH="${2:-}"
TARGET_APP="/Applications/饼饼.app"
ENTITLEMENTS="$REPO_ROOT/resources/build/entitlements.mac.plist"

"$SCRIPT_DIR/orca-env.sh" node "$SCRIPT_DIR/assets/build-custom-icon.mjs" "$VARIANT"

if [[ "$HOT_PATCH" != "--no-hot-patch" && -d "$TARGET_APP" ]]; then
  cp "$REPO_ROOT/resources/build/icon.icns" "$TARGET_APP/Contents/Resources/icon.icns"
  if [[ -d "$TARGET_APP/Contents/Resources/app.asar.unpacked/resources" ]]; then
    cp "$REPO_ROOT/resources/icon.png" "$TARGET_APP/Contents/Resources/app.asar.unpacked/resources/icon.png"
    cp "$REPO_ROOT/resources/icon-dev.png" "$TARGET_APP/Contents/Resources/app.asar.unpacked/resources/icon-dev.png"
    cp "$REPO_ROOT/resources/icon-dev-mac.png" "$TARGET_APP/Contents/Resources/app.asar.unpacked/resources/icon-dev-mac.png"
  fi
  codesign --force --sign - --entitlements "$ENTITLEMENTS" "$TARGET_APP" >/dev/null 2>&1
  codesign --verify --strict "$TARGET_APP"
  touch "$TARGET_APP"
  LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
  if [[ -x "$LSREGISTER" ]]; then
    "$LSREGISTER" -f "$TARGET_APP" >/dev/null 2>&1 || true
  fi
  echo "  - 已同步热更新 ${TARGET_APP} 图标并刷新系统缓存"
fi
