#!/usr/bin/env bash
# NINO Terminal Agent workspace and candidate admission entrypoint.
# Candidate worktrees are separate working directories, NOT OS security sandboxes.
set -euo pipefail
readonly REPO_URL="https://github.com/NINO-MARIO/NINO.git"
readonly DEFAULT_BRANCH="main"
readonly DEFAULT_DEPTH="100"
readonly PR205_MERGE_SHA="f562900cbbc67c802f9220d23c72e933d97a62ba"
readonly WORKSPACE="${NINO_WORKSPACE:-${HOME}/.cache/nino-terminal-agent}"
readonly CANDIDATES="${NINO_CANDIDATES_DIR:-${WORKSPACE}-candidates}"
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
note() { printf '[NINO Terminal Agent] %s\n' "$*"; }
need_git() { command -v git >/dev/null 2>&1 || die "Git is required"; }
need_node() { command -v node >/dev/null 2>&1 || die "Node.js is required for trusted admission checks"; }
valid_sha() { [[ "${1:-}" =~ ^[0-9a-fA-F]{40}$ ]]; }
valid_name() { [[ "${1:-}" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$ ]]; }
verify_repo() {
  local actual
  actual="$(git -C "$WORKSPACE" remote get-url origin 2>/dev/null)" || die "No origin in $WORKSPACE"
  [[ "$actual" == "$REPO_URL" ]] || die "origin does not match NINO-MARIO/NINO; refusing"
}
candidate_path() { valid_name "${1:-}" || die "Candidate name must be 1-64 safe characters"; printf '%s/%s' "$CANDIDATES" "$1"; }
init_workspace() {
  need_git
  if [[ -d "$WORKSPACE/.git" ]]; then verify_repo; note "workspace exists; no reset or overwrite"; status_workspace; return; fi
  [[ ! -e "$WORKSPACE" ]] || die "workspace path exists but is not a Git checkout"
  mkdir -p "$(dirname "$WORKSPACE")"
  git clone --depth="$DEFAULT_DEPTH" --single-branch --branch "$DEFAULT_BRANCH" "$REPO_URL" "$WORKSPACE"
  note "created depth-$DEFAULT_DEPTH local workspace; remote history untouched"; status_workspace
}
refresh_workspace() {
  need_git; verify_repo
  git -C "$WORKSPACE" fetch --depth="$DEFAULT_DEPTH" origin "refs/heads/$DEFAULT_BRANCH:refs/remotes/origin/$DEFAULT_BRANCH"
  note "updated origin/main tracking ref; working tree not reset"; status_workspace
}
fetch_commit() {
  need_git; valid_sha "${1:-}" || die "provide a full 40-character commit SHA"; verify_repo
  if ! git -C "$WORKSPACE" cat-file -e "$1^{commit}" 2>/dev/null; then git -C "$WORKSPACE" fetch --depth=1 --no-tags origin "$1" || die "requested commit fetch failed"; fi
  git -C "$WORKSPACE" cat-file -e "$1^{commit}" || die "requested commit object unavailable"
  note "verified requested commit object $1"
}
fetch_pr205() {
  need_git; verify_repo
  if ! git -C "$WORKSPACE" cat-file -e "$PR205_MERGE_SHA^{commit}" 2>/dev/null; then git -C "$WORKSPACE" fetch --depth=1 --no-tags origin "$PR205_MERGE_SHA" || die "could not fetch immutable PR #205 merge object"; fi
  git -C "$WORKSPACE" cat-file -e "$PR205_MERGE_SHA^{commit}" || die "PR #205 merge object unavailable"
  git -C "$WORKSPACE" fetch --depth=1 --no-tags origin "refs/heads/archive/pr205-ancestor:refs/remotes/origin/archive/pr205-ancestor" || die "archive/pr205-ancestor unavailable; Water Treatment remains quarantined"
  local archive
  archive="$(git -C "$WORKSPACE" rev-parse refs/remotes/origin/archive/pr205-ancestor)"
  [[ "$archive" == "$PR205_MERGE_SHA" ]] || die "archive/pr205-ancestor does not match immutable PR #205 SHA"
  note "verified PR #205 merge object and exact archive ref"
}
status_workspace() {
  verify_repo
  printf 'workspace: %s\nbranch: %s\nHEAD: %s\nvisible_commits: %s\nshallow: %s\n' "$WORKSPACE" "$(git -C "$WORKSPACE" branch --show-current)" "$(git -C "$WORKSPACE" rev-parse HEAD)" "$(git -C "$WORKSPACE" rev-list --count HEAD)" "$(git -C "$WORKSPACE" rev-parse --is-shallow-repository)"
}
candidate_create() {
  need_git; verify_repo
  local name="$1" path base branch
  path="$(candidate_path "$name")"; branch="candidate/terminal-agent/$name"
  [[ ! -e "$path" ]] || die "candidate path already exists; refusing overwrite: $path"
  git -C "$WORKSPACE" show-ref --verify --quiet "refs/heads/$branch" && die "candidate branch already exists: $branch"
  base="$(git -C "$WORKSPACE" rev-parse "refs/remotes/origin/$DEFAULT_BRANCH^{commit}" 2>/dev/null)" || die "origin/main missing; run refresh"
  mkdir -p "$CANDIDATES"
  git -C "$WORKSPACE" worktree add -b "$branch" "$path" "$base"
  git -C "$path" config nino.candidateBaseSha "$base"
  printf 'candidate: %s\nbranch: %s\nbase_sha: %s\n' "$path" "$branch" "$base"
  note "created candidate worktree from exact origin/main SHA; no candidate code executed"
}
candidate_status() {
  need_git; verify_repo
  local path; path="$(candidate_path "$1")"
  [[ -e "$path/.git" ]] || die "candidate worktree not found: $path"
  printf 'candidate: %s\nbranch: %s\nHEAD: %s\n' "$path" "$(git -C "$path" branch --show-current)" "$(git -C "$path" rev-parse HEAD)"
  git -C "$path" status --short
}
candidate_check() {
  need_git; need_node; verify_repo
  local path trusted_root trusted_filter base head merge_base trusted_head expected_blob actual_blob
  path="$(candidate_path "$1")"
  [[ -e "$path/.git" ]] || die "candidate worktree not found: $path"
  base="${2:-$(git -C "$path" config --get nino.candidateBaseSha 2>/dev/null || true)}"
  valid_sha "$base" || die "candidate base SHA is missing or invalid; candidate remains QUARANTINED"
  head="$(git -C "$path" rev-parse HEAD)"
  merge_base="$(git -C "$path" merge-base "$base" "$head")" || die "candidate/base history is unavailable"
  [[ "$merge_base" == "$base" ]] || die "candidate is not a fast-forward descendant of its recorded base; rebuild and recheck"
  git -C "$WORKSPACE" cat-file -e "$base^{commit}" || die "base SHA unavailable in workspace"
  git -C "$WORKSPACE" cat-file -e "$head^{commit}" || die "candidate HEAD unavailable in workspace"
  trusted_root="$CANDIDATES/.trusted-main-$base"
  if [[ ! -e "$trusted_root/.git" ]]; then
    git -C "$WORKSPACE" worktree add --detach "$trusted_root" "$base"
  fi
  trusted_head="$(git -C "$trusted_root" rev-parse HEAD)" || die "trusted base worktree unavailable"
  [[ "$trusted_head" == "$base" ]] || die "trusted worktree does not match exact candidate base"
  [[ -z "$(git -C "$trusted_root" status --porcelain)" ]] || die "trusted base worktree is modified; refusing to execute its filter"
  trusted_filter="$trusted_root/tools/script-filter.js"
  [[ -f "$trusted_filter" ]] || die "trusted Script Water Treatment is not installed at candidate base; candidate remains QUARANTINED"
  expected_blob="$(git -C "$trusted_root" rev-parse "$base:tools/script-filter.js")" || die "trusted filter blob is not recorded at candidate base"
  actual_blob="$(git -C "$trusted_root" hash-object "$trusted_filter")"
  [[ "$actual_blob" == "$expected_blob" ]] || die "trusted filter differs from exact base commit; candidate remains QUARANTINED"
  note "running exact-base trusted filter against candidate data only; candidate scripts are not executed"
  node "$trusted_filter" --root="$path" --trusted-workflow-root="$trusted_root" --base="$base"
}
case "${1:-}" in
  init) init_workspace ;;
  refresh) refresh_workspace ;;
  status) need_git; verify_repo; status_workspace ;;
  fetch-commit) fetch_commit "${2:-}" ;;
  fetch-pr205) fetch_pr205 ;;
  candidate-create) candidate_create "${2:-}" ;;
  candidate-status) candidate_status "${2:-}" ;;
  candidate-check) candidate_check "${2:-}" "${3:-}" ;;
  *) printf 'Usage: %s {init|refresh|status|fetch-pr205|fetch-commit <sha>|candidate-create <name>|candidate-status <name>|candidate-check <name> [base-sha]}\n' "$0"; exit 2 ;;
esac
