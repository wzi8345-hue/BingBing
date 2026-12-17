import { extractFailureReason } from './team-hub-release-query'

export function describePreflightFailure(out: string): string {
  const dirty = /DIRTY_FILES:([^\r\n]+)/.exec(out)?.[1]?.trim()
  if (dirty) {
    return `本地仓库有未提交文件（${dirty}），请先 commit 或 stash 后再同步（未修改任何本地文件）。`
  }
  const conflict = /CONFLICT_FILES:([^\r\n]+)/.exec(out)?.[1]?.trim()
  if (conflict) {
    return `官方新版本与本地魔改在以下文件存在非边界冲突：${conflict}（未改动任何本地文件）。`
  }
  if (out.includes('MERGE_HEAD')) {
    return '检测到本地仓库存在未完成的 Git 合并（MERGE_HEAD），请先完成合并或执行 git merge --abort。'
  }
  if (out.includes('未提交修改')) {
    return '本地仓库存在未提交改动，请先 commit 或 stash 后再同步。'
  }
  if (/(?:Could not resolve|unable to access|fatal:)/.test(out)) {
    return '拉取 GitHub 官方仓库失败，请检查网络连接后重试。'
  }
  return extractFailureReason(out, '预检未通过，未修改任何本地文件')
}

export function buildSelfUpdateHandoffScript(): string {
  return `#!/usr/bin/env bash
OLD_PID="$1"
STAGED_APP="$2"
TARGET_APP="/Applications/饼饼.app"
BACKUP_APP="\${TARGET_APP}.prev.$$"
for _ in $(seq 1 40); do
  kill -0 "$OLD_PID" 2>/dev/null || break
  sleep 0.25
done
sleep 0.4
REPLACED=0
if [ -d "$TARGET_APP" ]; then
  if mv "$TARGET_APP" "$BACKUP_APP" 2>/dev/null; then
    if ditto "$STAGED_APP" "$TARGET_APP" 2>/dev/null; then
      rm -rf "$BACKUP_APP" 2>/dev/null || true
      REPLACED=1
    else
      rm -rf "$TARGET_APP" 2>/dev/null || true
      mv "$BACKUP_APP" "$TARGET_APP" 2>/dev/null || true
    fi
  fi
elif ditto "$STAGED_APP" "$TARGET_APP" 2>/dev/null; then
  REPLACED=1
fi
if [ "$REPLACED" = "1" ]; then
  ln -sf "$TARGET_APP/Contents/Resources/bin/orca" /opt/homebrew/bin/orca 2>/dev/null || true
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$TARGET_APP" 2>/dev/null || true
  rm -rf "$(dirname "$STAGED_APP")" 2>/dev/null || true
  open "$TARGET_APP"
else
  ln -sf "$STAGED_APP/Contents/Resources/bin/orca" /opt/homebrew/bin/orca 2>/dev/null || true
  open "$STAGED_APP"
fi
`
}
