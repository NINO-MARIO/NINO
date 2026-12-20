#!/usr/bin/env bash
# NINO Terminal Agent workspace: keep a fast shallow checkout without rewriting remote history.
set -euo pipefail

readonly REPO_URL="https://github.com/NINO-MARIO/NINO.git"
readonly DEFAULT_BRANCH="main"
readonly DEFAULT_DEPTH="100"
readonly PR205_MERGE_SHA="f562900cbbc67c802f9220d23c72e933d97a62ba"
readonly WORKSPACE="${NINO_WORKSPACE:-${HOME}/.cache/nino-terminal-agent}"

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
note() { printf '[NINO workspace] %s\n' "$*"; }
need_git() { command -v git >/dev/null 2>&1 || die "ต้องติดตั้ง Git ก่อน"; }
valid_sha() { [[ "${1:-}" =~ ^[0-9a-fA-F]{40}$ ]]; }
verify_repo() {
  local actual
  actual="$(git -C "$WORKSPACE" remote get-url origin 2>/dev/null)" || die "ไม่พบ origin ใน $WORKSPACE"
  [[ "$actual" == "$REPO_URL" ]] || die "origin ไม่ตรงกับ NINO-MARIO/NINO; ปฏิเสธการทำงาน"
}

init_workspace() {
  need_git
  if [[ -d "$WORKSPACE/.git" ]]; then
    verify_repo
    note "มี workspace อยู่แล้ว; ไม่เขียนทับไฟล์หรือรีเซ็ต working tree"
    status_workspace
    return
  fi
  if [[ -e "$WORKSPACE" ]]; then
    die "ปลายทางมีอยู่แล้วแต่ไม่ใช่ Git workspace; ไม่ลบหรือเขียนทับ"
  fi
  mkdir -p "$(dirname "$WORKSPACE")"
  git clone --depth="$DEFAULT_DEPTH" --single-branch --branch "$DEFAULT_BRANCH" "$REPO_URL" "$WORKSPACE"
  note "สร้าง shallow workspace ที่ depth=$DEFAULT_DEPTH (remote history ยังคงเต็ม)"
  status_workspace
}

refresh_workspace() {
  need_git
  verify_repo
  git -C "$WORKSPACE" fetch --depth="$DEFAULT_DEPTH" origin "refs/heads/$DEFAULT_BRANCH:refs/remotes/origin/$DEFAULT_BRANCH"
  note "อัปเดต remote-tracking ref ด้วย depth=$DEFAULT_DEPTH; ไม่ reset working tree"
  status_workspace
}

fetch_commit() {
  need_git
  local sha="${1:-}"
  valid_sha "$sha" || die "ระบุ commit SHA แบบ 40 ตัวอักษร"
  verify_repo
  if git -C "$WORKSPACE" cat-file -e "$sha^{commit}" 2>/dev/null; then
    note "มี commit นี้ใน object database อยู่แล้ว: $sha"
    return
  fi
  git -C "$WORKSPACE" fetch --no-tags origin "$sha" ||
    die "ดึง SHA ไม่สำเร็จ; ไม่มีการ unshallow อัตโนมัติ ให้ตรวจสิทธิ์/การเข้าถึง commit ก่อน"
  git -C "$WORKSPACE" cat-file -e "$sha^{commit}" ||
    die "Git fetch ไม่ได้ทำให้ commit ที่ร้องขอพร้อมใช้งาน"
  note "ดึง commit เก่าตามคำขอแล้ว: $sha"
}

fetch_pr205() {
  need_git
  verify_repo
  if ! git -C "$WORKSPACE" cat-file -e "$PR205_MERGE_SHA^{commit}" 2>/dev/null; then
    git -C "$WORKSPACE" fetch --no-tags origin "$PR205_MERGE_SHA" ||
      die "ดึง merge commit ของ PR #205 ไม่สำเร็จ; remote และประวัติ PR #205 ไม่ถูกแก้ไข"
  fi
  git -C "$WORKSPACE" cat-file -e "$PR205_MERGE_SHA^{commit}" ||
    die "ไม่พบ merge commit ที่กำหนดของ PR #205"
  note "ยืนยัน object ของ PR #205 แล้ว: $PR205_MERGE_SHA"
}

status_workspace() {
  verify_repo
  local shallow count head
  shallow="$(git -C "$WORKSPACE" rev-parse --is-shallow-repository)"
  count="$(git -C "$WORKSPACE" rev-list --count HEAD)"
  head="$(git -C "$WORKSPACE" rev-parse HEAD)"
  printf 'workspace: %s\nbranch: %s\nHEAD: %s\nvisible_commits: %s\nshallow: %s\n' \
    "$WORKSPACE" "$(git -C "$WORKSPACE" branch --show-current)" "$head" "$count" "$shallow"
}

case "${1:-}" in
  init) init_workspace ;;
  refresh) refresh_workspace ;;
  fetch-commit) fetch_commit "${2:-}" ;;
  fetch-pr205) fetch_pr205 ;;
  status) need_git; verify_repo; status_workspace ;;
  *) printf 'Usage: %s {init|refresh|status|fetch-pr205|fetch-commit <40-char-sha>}\n' "$0"; exit 2 ;;
esac
