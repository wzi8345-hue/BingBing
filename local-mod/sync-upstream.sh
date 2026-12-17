#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Orca 上游同步拉齐脚本 (stablyai/orca -> 本地魔改分支 custom/main)
#
# 设计要点：
# 1. 仅拉取 upstream/main 及目标单个 Release Tag（避免拉取上游 25,000+ 分支与 2,300+ tag）
# 2. 默认按「最新已发布稳定 Release Tag 对应的 main 线性锚点」拉齐：
#    stablyai/orca 的 Release Tag 是 CI 切出的游离提交（含 package.json 版本号改动），
#    直接合并相邻 Tag 会必现 package.json 冲突；追踪其 merge-base(tag, upstream/main)
#    可保持严格线性推进，零假冲突，且可与 --main 无缝切换。
# 3. 合并前自动打 backup/pre-sync-* 备份标签，支持一键回滚。
# 4. 内置 --dry-run（基于 git merge-tree 内存预演冲突）和「语义重叠文件检测」。
# ==============================================================================

UPSTREAM_REMOTE="upstream"
UPSTREAM_REPO="stablyai/orca"
MIRROR_BRANCH="main"
DEFAULT_MOD_BRANCH="custom/main"

# 终端颜色（非 TTY 时自动禁用）
if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_RED=$'\033[31m'
  C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'
  C_BLUE=$'\033[34m'
  C_CYAN=$'\033[36m'
  C_DIM=$'\033[2m'
else
  C_RESET=""
  C_BOLD=""
  C_RED=""
  C_GREEN=""
  C_YELLOW=""
  C_BLUE=""
  C_CYAN=""
  C_DIM=""
fi

info()    { printf "%s[INFO]%s %s\n"    "$C_BLUE"   "$C_RESET" "$*"; }
ok()      { printf "%s[OK]%s   %s\n"    "$C_GREEN"  "$C_RESET" "$*"; }
warn()    { printf "%s[WARN]%s %s\n"    "$C_YELLOW" "$C_RESET" "$*"; }
err()     { printf "%s[ERR]%s  %s\n"    "$C_RED"    "$C_RESET" "$*" >&2; }
section() { printf "\n%s=== %s ===%s\n" "$C_BOLD$C_CYAN" "$*" "$C_RESET"; }

usage() {
  cat <<'EOF'
用法：
  ./local-mod/sync-upstream.sh [选项]

默认行为（无参数）：
  拉取最新上游，定位最新已发布桌面端稳定 Release（如 v1.4.305）在 upstream/main 上的线性锚点，
  先自动备份当前分支，再以 Merge 模式拉齐到当前魔改分支（默认 custom/main）。

同步目标选项（互斥）：
  --release              默认模式：追踪最新已发布桌面稳定 Release 的 main 线性锚点
  --main                 追踪 upstream/main 最新提交（前沿版）
  --tag <vX.Y.Z>         追踪指定 Release Tag 在 upstream/main 上的线性锚点
  --exact-tag <vX.Y.Z>   直接合并指定游离 Release Tag 本身（注意：下次升版会在 package.json 冲突）

操作模式选项：
  --dry-run, --check     只预检不改动工作树：拉取上游 + 内存模拟合并，提前报告冲突与重叠文件
  --status               查看当前同步状态、已魔改文件清单与备份标签（默认不联网，可配 --fetch）
  --fetch                配合 --status 使用，顺带联网检查上游最新版本
  --install              合并完成后，如检测到锁文件变更则自动执行 pnpm install
  --push                 如果已配置 origin 远程，同步完成后自动推送 main 和当前魔改分支
  --list-backups         列出所有同步前备份标签（backup/pre-sync-*）
  --rollback [tag]       回滚当前分支到指定（或最近一次）同步前备份标签
  -h, --help             显示本帮助

示例：
  ./local-mod/sync-upstream.sh --status --fetch         # 查看当前落后上游多少、有无新版本
  ./local-mod/sync-upstream.sh --dry-run                # 预检同步到最新稳定 Release 是否冲突
  ./local-mod/sync-upstream.sh                          # 正式同步到最新稳定 Release
  ./local-mod/sync-upstream.sh --dry-run --main         # 预检同步到 upstream/main 是否冲突
  ./local-mod/sync-upstream.sh --main                   # 正式同步到 upstream/main
  ./local-mod/sync-upstream.sh --tag v1.4.305           # 同步到指定版本的 main 锚点
  ./local-mod/sync-upstream.sh --rollback               # 回滚到最近一次同步前状态
EOF
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(git -C "$SCRIPT_DIR/.." rev-parse --show-toplevel 2>/dev/null || true)"
if [[ -z "$REPO_ROOT" ]]; then
  err "当前目录不在 Git 仓库内。"
  exit 1
fi
cd "$REPO_ROOT"

STATE_DIR="$REPO_ROOT/local-mod/.state"
STATE_FILE="$STATE_DIR/last-sync.env"

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/orca-sync.XXXXXX")"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

# 解析参数
ACTION="sync"         # sync | status | list-backups | rollback
TARGET_MODE="release" # release | main | tag | exact-tag
TARGET_TAG=""
DRY_RUN=0
DO_FETCH=0
AUTO_INSTALL=0
AUTO_PUSH=0
ABORT_ON_CONFLICT=0
STRICT_CLEAN=0
ROLLBACK_TAG=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --release)
      TARGET_MODE="release"
      shift
      ;;
    --main)
      TARGET_MODE="main"
      shift
      ;;
    --tag)
      if [[ $# -lt 2 ]]; then err "--tag 需要指定版本号，例如 --tag v1.4.305"; exit 1; fi
      TARGET_MODE="tag"
      TARGET_TAG="$2"
      shift 2
      ;;
    --exact-tag)
      if [[ $# -lt 2 ]]; then err "--exact-tag 需要指定版本号，例如 --exact-tag v1.4.305"; exit 1; fi
      TARGET_MODE="exact-tag"
      TARGET_TAG="$2"
      shift 2
      ;;
    --dry-run|--check)
      DRY_RUN=1
      shift
      ;;
    --status)
      ACTION="status"
      shift
      ;;
    --fetch)
      DO_FETCH=1
      shift
      ;;
    --install)
      AUTO_INSTALL=1
      shift
      ;;
    --push)
      AUTO_PUSH=1
      shift
      ;;
    --abort-on-conflict)
      ABORT_ON_CONFLICT=1
      shift
      ;;
    --strict-clean)
      STRICT_CLEAN=1
      shift
      ;;
    --list-backups)
      ACTION="list-backups"
      shift
      ;;
    --rollback)
      ACTION="rollback"
      if [[ $# -ge 2 && "${2:0:1}" != "-" ]]; then
        ROLLBACK_TAG="$2"
        shift 2
      else
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      err "未知参数：$1（运行 --help 查看用法）"
      exit 1
      ;;
  esac
done

ensure_upstream_remote() {
  if ! git remote get-url "$UPSTREAM_REMOTE" >/dev/null 2>&1; then
    err "未找到远程 ${UPSTREAM_REMOTE}。请先执行："
    err "  git remote add upstream https://github.com/${UPSTREAM_REPO}.git"
    exit 1
  fi
}

load_state() {
  LAST_SYNC_MODE=""
  LAST_SYNC_LABEL=""
  LAST_SYNC_TAG=""
  LAST_SYNC_SHA=""
  LAST_SYNC_AT=""
  if [[ -f "$STATE_FILE" ]]; then
    # shellcheck disable=SC1090
    source "$STATE_FILE"
  fi
}

save_state() {
  local mode="$1" label="$2" tag="$3" sha="$4"
  mkdir -p "$STATE_DIR"
  cat >"$STATE_FILE" <<EOF
LAST_SYNC_MODE="${mode}"
LAST_SYNC_LABEL="${label}"
LAST_SYNC_TAG="${tag}"
LAST_SYNC_SHA="${sha}"
LAST_SYNC_AT="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
EOF
}

fetch_upstream_main() {
  info "正在拉取 ${UPSTREAM_REMOTE}/main（treeless 极速模式，不拉取多余分支和全量 tag）..."
  git fetch --filter=tree:0 --no-tags "$UPSTREAM_REMOTE" "+refs/heads/main:refs/remotes/${UPSTREAM_REMOTE}/main"
}

query_latest_published_release() {
  local tag=""
  if command -v gh >/dev/null 2>&1; then
    tag="$(gh api "repos/${UPSTREAM_REPO}/releases?per_page=25" \
      --jq '[.[] | select(.draft == false and .prerelease == false and (.tag_name | test("^v[0-9]+\\.[0-9]+\\.[0-9]+$")))][0].tag_name' \
      2>/dev/null || true)"
  fi
  if [[ -z "$tag" || "$tag" == "null" ]]; then
    warn "未通过 gh 获取到已发布 Release，回退为按上游稳定语义化 Tag（vX.Y.Z）检索..." >&2
    tag="$(git ls-remote --tags --refs "$UPSTREAM_REMOTE" 'refs/tags/v[0-9]*' \
      | awk '{print $2}' \
      | sed 's|^refs/tags/||' \
      | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' \
      | sort -V \
      | tail -n 1)"
  fi
  if [[ -z "$tag" ]]; then
    err "无法解析上游最新桌面端稳定 Release Tag。"
    exit 1
  fi
  printf "%s\n" "$tag"
}

fetch_single_tag() {
  local tag="$1"
  info "正在按需拉取单个 Tag：${tag}..."
  if ! git fetch --filter=tree:0 --no-tags "$UPSTREAM_REMOTE" "refs/tags/${tag}:refs/tags/${tag}"; then
    err "拉取 Tag '${tag}' 失败，请检查版本号是否存在。"
    exit 1
  fi
}

update_mirror_main() {
  local current_branch
  current_branch="$(git symbolic-ref --short -q HEAD || true)"
  if ! git show-ref --verify --quiet "refs/heads/${MIRROR_BRANCH}"; then
    git branch "$MIRROR_BRANCH" "${UPSTREAM_REMOTE}/main"
    ok "已创建本地镜像分支 ${MIRROR_BRANCH} -> ${UPSTREAM_REMOTE}/main"
    return
  fi

  local local_main upstream_main
  local_main="$(git rev-parse "$MIRROR_BRANCH")"
  upstream_main="$(git rev-parse "${UPSTREAM_REMOTE}/main")"
  if [[ "$local_main" == "$upstream_main" ]]; then
    return
  fi

  if git merge-base --is-ancestor "$local_main" "$upstream_main"; then
    if [[ "$current_branch" == "$MIRROR_BRANCH" ]]; then
      git merge --ff-only "${UPSTREAM_REMOTE}/main"
    else
      git branch -f "$MIRROR_BRANCH" "${UPSTREAM_REMOTE}/main"
    fi
    ok "本地镜像分支 ${MIRROR_BRANCH} 已快进至 ${upstream_main:0:9}"
  else
    warn "本地分支 ${MIRROR_BRANCH} 存在非上游提交，未自动覆盖（请勿在 ${MIRROR_BRANCH} 上直接提交魔改代码）。"
  fi
}

list_backups() {
  section "同步前备份标签（最新在前）"
  local tags
  tags="$(git for-each-ref --sort=-creatordate --format='%(refname:short)  %(objectname:short)  %(creatordate:short)  %(subject)' 'refs/tags/backup/pre-sync-*')"
  if [[ -z "$tags" ]]; then
    echo "（暂无备份标签）"
  else
    printf "%s\n" "$tags"
  fi
}

do_rollback() {
  local current_branch
  current_branch="$(git symbolic-ref --short -q HEAD || true)"
  if [[ -z "$current_branch" ]]; then
    err "当前处于 detached HEAD 状态，请先切换到魔改分支（如 git checkout ${DEFAULT_MOD_BRANCH}）。"
    exit 1
  fi
  if [[ "$current_branch" == "$MIRROR_BRANCH" ]]; then
    err "禁止对上游镜像分支 ${MIRROR_BRANCH} 执行回滚，请先切换到魔改分支。"
    exit 1
  fi

  if [[ -f "$(git rev-parse --git-path MERGE_HEAD)" ]]; then
    warn "检测到有未完成的合并（MERGE_HEAD 存在），直接执行 git merge --abort 即可中止合并："
    echo "  git merge --abort"
    exit 1
  fi

  if [[ -n "$(git status --porcelain)" ]]; then
    err "工作树有未提交修改，为避免丢代码拒绝回滚。请先 commit 或 stash 后重试。"
    exit 1
  fi

  local tag="$ROLLBACK_TAG"
  if [[ -z "$tag" ]]; then
    tag="$(git for-each-ref --sort=-creatordate --format='%(refname:short)' 'refs/tags/backup/pre-sync-*' | head -n 1)"
  fi
  if [[ -z "$tag" ]]; then
    err "未找到任何 backup/pre-sync-* 备份标签。"
    exit 1
  fi
  if ! git rev-parse --verify --quiet "refs/tags/${tag}" >/dev/null; then
    err "备份标签不存在：${tag}"
    list_backups
    exit 1
  fi

  local safety_tag="backup/pre-rollback-$(date '+%Y%m%d-%H%M%S')"
  git tag "$safety_tag" HEAD
  git reset --hard "$tag"
  ok "已将分支 ${current_branch} 回滚到 ${tag}（$(git rev-parse --short HEAD)）。"
  info "回滚前状态已保存至安全标签：${safety_tag}（如需反悔可执行 git reset --hard ${safety_tag}）"
}

show_status() {
  ensure_upstream_remote
  load_state

  local current_branch head_sha base_sha behind_main
  current_branch="$(git symbolic-ref --short -q HEAD || echo '<detached>')"
  head_sha="$(git rev-parse HEAD)"

  if [[ "$DO_FETCH" -eq 1 ]]; then
    fetch_upstream_main
    update_mirror_main
  fi

  base_sha="$(git merge-base HEAD "${UPSTREAM_REMOTE}/main")"
  behind_main="$(git rev-list --count "${base_sha}..${UPSTREAM_REMOTE}/main")"

  section "Orca 本地魔改同步状态"
  printf "当前分支:       %s%s%s (%s)\n" "$C_BOLD" "$current_branch" "$C_RESET" "${head_sha:0:9}"
  if [[ -n "$(git status --porcelain)" ]]; then
    printf "工作树状态:     %s有未提交改动%s\n" "$C_YELLOW" "$C_RESET"
  else
    printf "工作树状态:     %s干净%s\n" "$C_GREEN" "$C_RESET"
  fi
  printf "当前上游锚点:   %s (%s)\n" "${base_sha:0:9}" "$(git show -s --format='%cs %s' "$base_sha")"
  if [[ -n "$LAST_SYNC_LABEL" ]]; then
    printf "上次记录基准:   %s (mode=%s, synced=%s)\n" "$LAST_SYNC_LABEL" "$LAST_SYNC_MODE" "$LAST_SYNC_AT"
  fi
  printf "本地 upstream/main: %s（当前锚点落后 %s 个提交）\n" "$(git rev-parse --short "${UPSTREAM_REMOTE}/main")" "$behind_main"

  if [[ "$DO_FETCH" -eq 1 ]]; then
    local latest_rel latest_anchor behind_rel
    latest_rel="$(query_latest_published_release)"
    fetch_single_tag "$latest_rel"
    latest_anchor="$(git merge-base "$latest_rel" "${UPSTREAM_REMOTE}/main")"
    if git merge-base --is-ancestor "$latest_anchor" HEAD; then
      printf "最新稳定 Release: %s%s%s（锚点 %s，%s已对齐%s）\n" \
        "$C_BOLD" "$latest_rel" "$C_RESET" "${latest_anchor:0:9}" "$C_GREEN" "$C_RESET"
    else
      behind_rel="$(git rev-list --count "${base_sha}..${latest_anchor}")"
      printf "最新稳定 Release: %s%s%s（锚点 %s，%s可更新 +%s 个提交%s）\n" \
        "$C_BOLD" "$latest_rel" "$C_RESET" "${latest_anchor:0:9}" "$C_YELLOW" "$behind_rel" "$C_RESET"
    fi
  else
    printf "%s提示：加上 --fetch 可联网检查上游最新 Release 与 main 进展。%s\n" "$C_DIM" "$C_RESET"
  fi

  section "你的本地魔改文件（不含 local-mod/）"
  local custom_files
  custom_files="$(git diff --name-only "${base_sha}..HEAD" -- ':!local-mod')"
  if [[ -z "$custom_files" ]]; then
    echo "（尚未修改任何上游业务代码，当前与上游锚点一致）"
  else
    local count
    count="$(printf "%s\n" "$custom_files" | wc -l | tr -d ' ')"
    echo "共修改/新增 ${count} 个文件："
    printf "%s\n" "$custom_files" | head -n 40
    if [[ "$count" -gt 40 ]]; then
      echo "... 其余 $((count - 40)) 个文件省略（可执行 git diff --name-only ${base_sha:0:9}..HEAD -- ':!local-mod' 查看全部）"
    fi
  fi

  list_backups
}

# 分发子命令
case "$ACTION" in
  list-backups)
    list_backups
    exit 0
    ;;
  rollback)
    do_rollback
    exit 0
    ;;
  status)
    show_status
    exit 0
    ;;
esac

# ==============================================================================
# 同步主流程（--dry-run 或正式合并）
# ==============================================================================
ensure_upstream_remote

CURRENT_BRANCH="$(git symbolic-ref --short -q HEAD || true)"
if [[ -z "$CURRENT_BRANCH" ]]; then
  err "当前处于 detached HEAD 状态，请先切换到魔改分支：git checkout ${DEFAULT_MOD_BRANCH}"
  exit 1
fi
if [[ "$CURRENT_BRANCH" == "$MIRROR_BRANCH" ]]; then
  err "当前位于上游镜像分支 '${MIRROR_BRANCH}'。为保护镜像纯净，请先切回魔改分支再同步："
  err "  git checkout ${DEFAULT_MOD_BRANCH}"
  exit 1
fi

if [[ -f "$(git rev-parse --git-path MERGE_HEAD)" ]]; then
  err "检测到上一次合并尚未完成（存在 MERGE_HEAD）。请先解决冲突并 git merge --continue，或执行 git merge --abort。"
  exit 1
fi

DIRTY_STATUS="$(git status --porcelain)"
if [[ -n "$DIRTY_STATUS" ]]; then
  DIRTY_FILES="$(printf "%s\n" "$DIRTY_STATUS" | awk '{print $2}' | head -n 10 | tr '\n' ',' | sed 's/,$//')"
  if [[ "$DRY_RUN" -eq 0 || "$STRICT_CLEAN" -eq 1 ]]; then
    err "DIRTY_FILES:${DIRTY_FILES}"
    err "工作树存在未提交修改，拒绝执行合并。请先 commit 或 git stash 后重试（仅查看影响可加 --dry-run）。"
    exit 1
  else
    warn "工作树当前有未提交修改（${DIRTY_FILES}），仅作预检参考；正式同步前需先 commit 或 stash。"
  fi
fi

section "1/5 拉取上游更新"
fetch_upstream_main
update_mirror_main

TARGET_SHA=""
TARGET_LABEL=""
RESOLVED_TAG=""

case "$TARGET_MODE" in
  release)
    RESOLVED_TAG="$(query_latest_published_release)"
    fetch_single_tag "$RESOLVED_TAG"
    TARGET_SHA="$(git merge-base "$RESOLVED_TAG" "${UPSTREAM_REMOTE}/main")"
    TARGET_LABEL="${RESOLVED_TAG} (main anchor)"
    ;;
  tag)
    RESOLVED_TAG="$TARGET_TAG"
    fetch_single_tag "$RESOLVED_TAG"
    TARGET_SHA="$(git merge-base "$RESOLVED_TAG" "${UPSTREAM_REMOTE}/main")"
    TARGET_LABEL="${RESOLVED_TAG} (main anchor)"
    ;;
  main)
    TARGET_SHA="$(git rev-parse "${UPSTREAM_REMOTE}/main")"
    TARGET_LABEL="upstream/main"
    ;;
  exact-tag)
    RESOLVED_TAG="$TARGET_TAG"
    fetch_single_tag "$RESOLVED_TAG"
    TARGET_SHA="$(git rev-parse "${RESOLVED_TAG}^{commit}")"
    TARGET_LABEL="${RESOLVED_TAG} (exact detached tag)"
    warn "你选择了 --exact-tag 模式：该游离发布提交修改了 package.json 版本号，下次同步新版本时可能触发 package.json 冲突。"
    ;;
esac

OLD_BASE="$(git merge-base HEAD "${UPSTREAM_REMOTE}/main")"
HEAD_SHA="$(git rev-parse HEAD)"

section "2/5 目标摘要与变更范围"
printf "目标本地分支:   %s%s%s (%s)\n" "$C_BOLD" "$CURRENT_BRANCH" "$C_RESET" "${HEAD_SHA:0:9}"
printf "当前上游基线:   %s (%s)\n" "${OLD_BASE:0:9}" "$(git show -s --format='%cs %s' "$OLD_BASE")"
printf "待拉齐目标:     %s%s%s -> %s (%s)\n" \
  "$C_BOLD" "$TARGET_LABEL" "$C_RESET" "${TARGET_SHA:0:9}" "$(git show -s --format='%cs %s' "$TARGET_SHA")"

if [[ "$TARGET_MODE" == "release" || "$TARGET_MODE" == "tag" ]]; then
  OFF_MAIN_COUNT="$(git rev-list --count "${TARGET_SHA}..${RESOLVED_TAG}")"
  BEHIND_MAIN_TIP="$(git rev-list --count "${TARGET_SHA}..${UPSTREAM_REMOTE}/main")"
  info "说明：${RESOLVED_TAG} 在此锚点之外有 ${OFF_MAIN_COUNT} 个发布打包/hotfix 游离提交（其中 hotfix 均已线性合入后续 main）；此锚点距最新 main 差 ${BEHIND_MAIN_TIP} 个提交。"
fi

if git merge-base --is-ancestor "$TARGET_SHA" HEAD; then
  ok "当前分支 ${CURRENT_BRANCH} 已经包含目标 ${TARGET_LABEL}（${TARGET_SHA:0:9}），无需合并！"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    save_state "$TARGET_MODE" "$TARGET_LABEL" "$RESOLVED_TAG" "$TARGET_SHA"
  fi
  exit 0
fi

INCOMING_COUNT="$(git rev-list --count "HEAD..${TARGET_SHA}")"
printf "本次将合入上游提交数: %s%s%s\n" "$C_BOLD" "$INCOMING_COUNT" "$C_RESET"

section "3/5 冲突预检 & 魔改文件重叠检测"
CUSTOM_LIST="$TMP_DIR/custom_files.txt"
UPSTREAM_LIST="$TMP_DIR/upstream_files.txt"
OVERLAP_LIST="$TMP_DIR/overlap_files.txt"
MERGETREE_OUT="$TMP_DIR/mergetree.txt"

git diff --name-only "${OLD_BASE}..HEAD" -- ':!local-mod' | LC_ALL=C sort -u >"$CUSTOM_LIST"
git diff --name-only "${OLD_BASE}..${TARGET_SHA}" | LC_ALL=C sort -u >"$UPSTREAM_LIST"
LC_ALL=C comm -12 "$CUSTOM_LIST" "$UPSTREAM_LIST" >"$OVERLAP_LIST"

CUSTOM_COUNT="$(wc -l <"$CUSTOM_LIST" | tr -d ' ')"
UPSTREAM_FILE_COUNT="$(wc -l <"$UPSTREAM_LIST" | tr -d ' ')"
OVERLAP_COUNT="$(wc -l <"$OVERLAP_LIST" | tr -d ' ')"

info "你的业务魔改文件数：${CUSTOM_COUNT}；上游本次改动文件数：${UPSTREAM_FILE_COUNT}；双方重叠文件数：${OVERLAP_COUNT}"

if [[ "$OVERLAP_COUNT" -gt 0 ]]; then
  warn "以下文件你和上游都改动过（即使 Git 自动合并成功，也建议同步后重点回归测试）："
  sed 's/^/  - /' "$OVERLAP_LIST"
fi

info "正在内存模拟三方合并（git merge-tree --write-tree）..."
MERGE_TREE_RC=0
git merge-tree --write-tree --name-only HEAD "$TARGET_SHA" >"$MERGETREE_OUT" 2>&1 || MERGE_TREE_RC=$?

AUTO_RESOLVABLE_LIST=""
UNRESOLVED_CONFLICT_LIST=""
if [[ "$MERGE_TREE_RC" -eq 0 ]]; then
  ok "预检通过：无 Git 文本冲突，预计可以一次性自动合并！"
else
  RESOLVER_SCRIPT="$SCRIPT_DIR/resolve-mod-conflicts.mjs"
  if [[ -f "$RESOLVER_SCRIPT" ]]; then
    RESOLVER_OUT="$TMP_DIR/resolver.txt"
    RESOLVER_RC=0
    "$SCRIPT_DIR/orca-env.sh" node "$RESOLVER_SCRIPT" --check-merge-tree HEAD "$TARGET_SHA" >"$RESOLVER_OUT" 2>&1 || RESOLVER_RC=$?
    AUTO_RESOLVABLE_LIST="$(grep '^AUTO_RESOLVABLE_FILES:' "$RESOLVER_OUT" | sed 's/^AUTO_RESOLVABLE_FILES://' | head -n 1 || true)"
    UNRESOLVED_CONFLICT_LIST="$(grep '^CONFLICT_FILES:' "$RESOLVER_OUT" | sed 's/^CONFLICT_FILES://' | head -n 1 || true)"
    if [[ "$RESOLVER_RC" -eq 0 ]]; then
      ok "预检通过：仅检测到 <ORCA-LOCAL-MOD> 边界相邻变动，合并阶段将安全自动调解：${AUTO_RESOLVABLE_LIST}"
      MERGE_TREE_RC=0
    else
      warn "预检发现需要人工处理的真实代码冲突："
      printf "%s\n" "$UNRESOLVED_CONFLICT_LIST" | tr ',' '\n' | sed 's/^/  - /'
    fi
  else
    warn "预检发现潜在 Git 合并冲突："
    awk 'NR>1 { if ($0=="") exit; print }' "$MERGETREE_OUT" | sed 's/^/  - /'
    UNRESOLVED_CONFLICT_LIST="$(awk 'NR>1 { if ($0=="") exit; print }' "$MERGETREE_OUT" | head -n 12 | tr '\n' ',' | sed 's/,$//')"
  fi
fi

# 检查依赖/原生模块变更预警
DEPS_CHANGED="$(grep -E '^(pnpm-lock\.yaml|package\.json|mobile/pnpm-lock\.yaml|mobile/package\.json|config/\.bun-version|native/)' "$UPSTREAM_LIST" || true)"
if [[ -n "$DEPS_CHANGED" ]]; then
  info "上游变更涉及依赖或原生构建配置："
  printf "%s\n" "$DEPS_CHANGED" | head -n 15 | sed 's/^/  - /'
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  if [[ "$MERGE_TREE_RC" -ne 0 ]]; then
    CONFLICT_LIST="${UNRESOLVED_CONFLICT_LIST:-$(awk 'NR>1 { if ($0=="") exit; print }' "$MERGETREE_OUT" | head -n 12 | tr '\n' ',' | sed 's/,$//')}"
    err "CONFLICT_FILES:${CONFLICT_LIST}"
    section "预检未通过（发现文本冲突，未修改任何本地分支或工作树）"
    exit 2
  fi
  section "预检结束（--dry-run 未修改任何本地分支或工作树）"
  echo "确认无误后，去掉 --dry-run 即可正式执行拉齐。"
  exit 0
fi

section "4/5 创建备份并执行合并"
BACKUP_TAG="backup/pre-sync-$(date '+%Y%m%d-%H%M%S')"
git tag "$BACKUP_TAG" HEAD
ok "已创建同步前安全备份标签：${BACKUP_TAG}（随时可用 ./local-mod/sync-upstream.sh --rollback 回滚）"

MERGE_MSG="chore(sync): align ${CURRENT_BRANCH} with upstream ${TARGET_LABEL} (${TARGET_SHA:0:9})"
set +e
git merge --no-ff -m "$MERGE_MSG" "$TARGET_SHA"
MERGE_RC=$?
set -e

if [[ "$MERGE_RC" -ne 0 ]]; then
  RESOLVER_SCRIPT="$SCRIPT_DIR/resolve-mod-conflicts.mjs"
  AUTO_APPLY_RC=1
  AUTO_APPLIED_FILES=""
  if [[ -f "$RESOLVER_SCRIPT" ]]; then
    APPLY_OUT="$TMP_DIR/apply-resolver.txt"
    set +e
    "$SCRIPT_DIR/orca-env.sh" node "$RESOLVER_SCRIPT" --apply >"$APPLY_OUT" 2>&1
    AUTO_APPLY_RC=$?
    set -e
    AUTO_APPLIED_FILES="$(grep '^AUTO_RESOLVED_FILES:' "$APPLY_OUT" | sed 's/^AUTO_RESOLVED_FILES://' | head -n 1 || true)"
  fi

  if [[ "$AUTO_APPLY_RC" -eq 0 && -n "$AUTO_APPLIED_FILES" ]]; then
    info "已自动调解 <ORCA-LOCAL-MOD> 边界冲突文件：${AUTO_APPLIED_FILES}"
    IFS=',' read -r -a _RESOLVED_ARR <<<"$AUTO_APPLIED_FILES"
    git add -- "${_RESOLVED_ARR[@]}"
    if [[ -z "$(git diff --name-only --diff-filter=U)" ]]; then
      git commit --no-edit --no-verify
      MERGE_RC=0
      ok "边界冲突自动调解并提交合并成功！"
    fi
  fi
fi

if [[ "$MERGE_RC" -ne 0 ]]; then
  section "合并遇到冲突，已暂停等待人工处理"
  warn "冲突文件列表："
  CONFLICT_U="$(git diff --name-only --diff-filter=U)"
  printf "%s\n" "$CONFLICT_U" | sed 's/^/  - /'
  err "CONFLICT_FILES:$(printf "%s" "$CONFLICT_U" | tr '\n' ',' | sed 's/,$//')"
  if [[ "$ABORT_ON_CONFLICT" -eq 1 ]]; then
    git merge --abort >/dev/null 2>&1 || true
    warn "已自动执行 git merge --abort 还原干净工作区，避免残留未完成合并状态。"
    exit 2
  fi
  echo ""
  echo "已启用 merge.conflictstyle=zdiff3（冲突块会同时显示：你的改法 / 原始基线 / 上游改法）"
  echo "且已启用 git rerere（解决过一次的冲突会被自动记住）。"
  echo ""
  echo "处理步骤："
  echo "  1. 手动编辑冲突文件，解决冲突后标记完成："
  echo "       git add <已解决的文件>"
  echo "       git merge --continue"
  echo "  2. 如暂时不想合并，可立即无损中止："
  echo "       git merge --abort"
  echo "  3. 或在合并后发现问题，随时回滚到备份点："
  echo "       ./local-mod/sync-upstream.sh --rollback ${BACKUP_TAG}"
  exit 1
fi

save_state "$TARGET_MODE" "$TARGET_LABEL" "$RESOLVED_TAG" "$TARGET_SHA"
ok "合并成功！新提交：$(git rev-parse --short HEAD)  ${MERGE_MSG}"

section "5/5 后续检查与收尾"
if [[ -n "$DEPS_CHANGED" ]]; then
  PNPM_CMD=("pnpm")
  if [[ -x "$REPO_ROOT/local-mod/orca-env.sh" ]]; then
    PNPM_CMD=("$REPO_ROOT/local-mod/orca-env.sh" "pnpm")
  fi
  if [[ "$AUTO_INSTALL" -eq 1 ]]; then
    info "检测到依赖变动且指定了 --install，正在执行 pnpm install..."
    "${PNPM_CMD[@]}" install
    if grep -qE '^mobile/(pnpm-lock\.yaml|package\.json)$' "$UPSTREAM_LIST"; then
      info "检测到 mobile/ 依赖变动，正在同步 mobile 依赖..."
      "${PNPM_CMD[@]}" -C mobile install --frozen-lockfile || "${PNPM_CMD[@]}" -C mobile install
    fi
  else
    warn "本次上游更新涉及 package.json / lockfile / native，建议按需执行："
    echo "  ./local-mod/orca-env.sh pnpm install"
    if grep -q '^mobile/pnpm-lock\.yaml$' "$UPSTREAM_LIST"; then
      echo "  ./local-mod/orca-env.sh pnpm -C mobile install --frozen-lockfile"
    fi
  fi
fi

if [[ "$OVERLAP_COUNT" -gt 0 ]]; then
  warn "请重点验证 ${OVERLAP_COUNT} 个双方重叠文件的功能与类型检查：pnpm tc"
fi

if git remote get-url origin >/dev/null 2>&1; then
  if [[ "$AUTO_PUSH" -eq 1 ]]; then
    info "正在推送 ${MIRROR_BRANCH} 和 ${CURRENT_BRANCH} 到 origin..."
    git push origin "$MIRROR_BRANCH" "$CURRENT_BRANCH"
    ok "已推送至 origin。"
  else
    info "检测到已配置 origin 远程，如需备份到远端可执行："
    echo "  git push origin ${MIRROR_BRANCH} ${CURRENT_BRANCH}"
  fi
fi

ok "同步拉齐完成！如需回滚可执行：./local-mod/sync-upstream.sh --rollback ${BACKUP_TAG}"
