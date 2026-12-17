#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# macOS 开机自动启动管理脚本（com.bingbing.app）
# 用法：
#   ./local-mod/autostart.sh status   # 查看当前自启状态
#   ./local-mod/autostart.sh enable   # 开启开机自启（优先启动 /Applications/饼饼.app，并预热 team-board）
#   ./local-mod/autostart.sh disable  # 关闭并移除自启配置
# ==============================================================================

LABEL="com.bingbing.app"
LEGACY_PLIST="$HOME/Library/LaunchAgents/com.bingbing.orca-nexus.plist"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"
PACKAGED_APP="/Applications/饼饼.app"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEAM_BOARD="$HOME/.orca/team-board/team_board.py"
CMD="${1:-status}"

case "$CMD" in
  status)
    if [[ -f "$PLIST" ]]; then
      echo "开机自启：已开启 ($PLIST)"
      if [[ -d "$PACKAGED_APP" ]]; then
        echo "启动目标：打包版 $PACKAGED_APP + team-board"
      else
        echo "启动目标：本地开发版 ${REPO_ROOT}/local-mod/dev.sh + team-board"
      fi
    else
      echo "开机自启：未开启"
    fi
    ;;
  enable)
    mkdir -p "$HOME/Library/LaunchAgents"
    if [[ -f "$LEGACY_PLIST" ]]; then
      launchctl unload "$LEGACY_PLIST" 2>/dev/null || true
      rm -f "$LEGACY_PLIST"
    fi
    if [[ -d "$PACKAGED_APP" ]]; then
      LAUNCH_CMD="open -a \"${PACKAGED_APP}\""
    else
      LAUNCH_CMD="\"${REPO_ROOT}/local-mod/dev.sh\""
    fi
    cat >"$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>-lc</string>
    <string>python3 "${TEAM_BOARD}" --no-window &gt;/dev/null 2&gt;&amp;1 || true; ${LAUNCH_CMD}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>LimitLoadToSessionType</key>
  <string>Aqua</string>
  <key>StandardOutPath</key>
  <string>${HOME}/Library/Logs/orca-bingbing-autostart.log</string>
  <key>StandardErrorPath</key>
  <string>${HOME}/Library/Logs/orca-bingbing-autostart.error.log</string>
</dict>
</plist>
EOF
    echo "已写入 macOS 开机自启配置：$PLIST"
    echo "提示：也可随时在「饼饼」左侧「Team 编排中枢」左下角开关一键启停。"
    ;;
  disable)
    launchctl unload "$PLIST" 2>/dev/null || true
    launchctl unload "$LEGACY_PLIST" 2>/dev/null || true
    rm -f "$PLIST" "$LEGACY_PLIST"
    echo "已关闭并移除开机自启配置：$PLIST"
    ;;
  *)
    echo "用法：$0 {status|enable|disable}" >&2
    exit 1
    ;;
esac
