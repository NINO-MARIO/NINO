#!/usr/bin/env python3
"""Validate and split OpenThai-SystemOne decision records without group leakage.

This is a data-preparation gate, not a model trainer. Output JSONL follows the
upstream openthai_systemone.data.records schema and uses split='train'/'eval'.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import tempfile
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

SOURCE_TYPES = {"teacher_synthetic", "creator_authored", "licensed_public", "verified_task"}
VALIDATION_METHODS = {"human_review", "deterministic_check", "independent_model_review"}
FORBIDDEN_KEYS = {
    "chain_of_thought", "private_cot", "internal_reasoning", "hidden_thoughts",
    "private_memory", "chat_transcript", "conversation_history", "personal_files",
    "credentials", "api_key", "password",
}
GAMBLING_TAGS = {"gambling", "betting", "casino", "sports_betting", "พนัน", "การเดิมพัน"}


def _canonical(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _normalized_state(value: Any) -> Any:
    if isinstance(value, str):
        return " ".join(value.split()).casefold()
    if isinstance(value, list):
        return [_normalized_state(item) for item in value]
    if isinstance(value, dict):
        return {str(key): _normalized_state(item) for key, item in value.items()}
    return value


def _walk_keys(value: Any):
    if isinstance(value, dict):
        for key, child in value.items():
            yield str(key).strip().lower()
            yield from _walk_keys(child)
    elif isinstance(value, list):
        for child in value:
            yield from _walk_keys(child)


def _aware_iso(value: Any) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return False
    return parsed.tzinfo is not None and parsed.utcoffset() is not None


def validate_record(row: Any, line_no: int) -> dict:
    prefix = f"line {line_no}"
    if not isinstance(row, dict):
        raise ValueError(f"{prefix}: record must be an object")
    if FORBIDDEN_KEYS.intersection(_walk_keys(row)):
        raise ValueError(f"{prefix}: private data or hidden-reasoning fields are forbidden")

    for field in ("id", "source", "lang"):
        if not isinstance(row.get(field), str) or not row[field].strip():
            raise ValueError(f"{prefix}: {field} must be a non-empty string")
    if not isinstance(row.get("state"), (str, dict, list)) or row.get("state") in ("", {}, []):
        raise ValueError(f"{prefix}: state must be non-empty text, object, or list")

    meta = row.get("meta")
    if not isinstance(meta, dict):
        raise ValueError(f"{prefix}: meta provenance object is required")
    for field in ("license", "provenance", "source_revision", "group_id"):
        if not isinstance(meta.get(field), str) or not meta[field].strip():
            raise ValueError(f"{prefix}: meta.{field} is required")
    if meta.get("source_type") not in SOURCE_TYPES:
        raise ValueError(f"{prefix}: meta.source_type must be one of {sorted(SOURCE_TYPES)}")
    if meta.get("private_data_excluded") is not True:
        raise ValueError(f"{prefix}: meta.private_data_excluded must be true")
    if meta.get("privacy_review") != "approved":
        raise ValueError(f"{prefix}: meta.privacy_review must be approved")
    group_id = meta["group_id"]
    if len(group_id) != 64 or any(ch not in "0123456789abcdefABCDEF" for ch in group_id):
        raise ValueError(f"{prefix}: meta.group_id must be an opaque SHA-256 hex digest")
    tags = {str(meta.get(k, "")).strip().lower() for k in ("topic", "domain", "category")}
    if tags.intersection(GAMBLING_TAGS):
        raise ValueError(f"{prefix}: gambling-related training records are out of scope")

    if meta["source_type"] == "teacher_synthetic":
        required = ("teacher_provider", "teacher_model", "prompt_template_version", "generated_at", "rubric_version")
        for field in required:
            if not isinstance(meta.get(field), str) or not meta[field].strip():
                raise ValueError(f"{prefix}: teacher metadata {field} is required")
        if not _aware_iso(meta["generated_at"]):
            raise ValueError(f"{prefix}: generated_at must include a timezone")
        if meta.get("validation_status") != "approved" or meta.get("validation_method") not in VALIDATION_METHODS:
            raise ValueError(f"{prefix}: teacher record must be approved with a recognized validation method")

    questions, labels = row.get("questions"), row.get("labels")
    if not isinstance(questions, dict) or not questions:
        raise ValueError(f"{prefix}: questions must be a non-empty object")
    if not isinstance(labels, dict):
        raise ValueError(f"{prefix}: labels must be an object")
    if set(labels) - set(questions):
        raise ValueError(f"{prefix}: labels contain unknown question ids")
    for qid, question in questions.items():
        if not isinstance(qid, str) or not qid.strip() or not isinstance(question, dict):
            raise ValueError(f"{prefix}: malformed question")
        kind = question.get("type")
        instructions = question.get("instructions")
        if kind not in {"choice", "score", "noul"} or not isinstance(instructions, str) or not instructions.strip():
            raise ValueError(f"{prefix}: question {qid} has unsupported type or empty instructions")
        if qid not in labels:
            raise ValueError(f"{prefix}: question {qid} has no gold label")
        label = labels[qid]
        criteria = question.get("criteria")
        if kind == "choice":
            if not isinstance(criteria, dict) or not 2 <= len(criteria) <= 255:
                raise ValueError(f"{prefix}: choice {qid} needs 2..255 options")
            if not isinstance(label, str) or label not in criteria:
                raise ValueError(f"{prefix}: choice label for {qid} is not one of its options")
        elif kind == "score":
            if not isinstance(criteria, list) or not 2 <= len(criteria) <= 10:
                raise ValueError(f"{prefix}: score {qid} needs 2..10 ordered levels")
            if isinstance(label, bool) or not isinstance(label, int) or not 0 <= label < len(criteria):
                raise ValueError(f"{prefix}: score label for {qid} is out of range")
        elif not isinstance(label, bool):
            raise ValueError(f"{prefix}: noul label for {qid} must be boolean")

    result = dict(row)
    result["meta"] = dict(meta)
    return result


class _UnionFind:
    def __init__(self):
        self.parent: dict[str, str] = {}

    def find(self, item: str) -> str:
        self.parent.setdefault(item, item)
        if self.parent[item] != item:
            self.parent[item] = self.find(self.parent[item])
        return self.parent[item]

    def union(self, left: str, right: str) -> None:
        a, b = self.find(left), self.find(right)
        if a != b:
            self.parent[max(a, b)] = min(a, b)


def load_jsonl(path: Path) -> tuple[list[dict], str]:
    raw = path.read_bytes()
    rows = []
    for line_no, line in enumerate(raw.decode("utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            value = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"line {line_no}: invalid JSON: {exc.msg}") from exc
        rows.append(validate_record(value, line_no))
    if not rows:
        raise ValueError("dataset is empty")
    ids = [row["id"] for row in rows]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate record ids are not allowed")
    return rows, hashlib.sha256(raw).hexdigest()


def grouped_split(rows: list[dict], seed: int, eval_ratio: float) -> tuple[list[dict], list[dict], dict]:
    if not 0.05 <= eval_ratio <= 0.5:
        raise ValueError("eval_ratio must be between 0.05 and 0.5")
    uf = _UnionFind()
    state_owner: dict[str, str] = {}
    group_keys = []
    for row in rows:
        group = f"{row['source']}::{row['meta']['group_id']}"
        state_hash = _sha(_canonical(_normalized_state(row["state"])))
        if state_hash in state_owner:
            uf.union(group, state_owner[state_hash])
        else:
            state_owner[state_hash] = group
        group_keys.append(group)
    components: dict[str, list[int]] = defaultdict(list)
    for index, group in enumerate(group_keys):
        components[uf.find(group)].append(index)
    if len(components) < 2:
        raise ValueError("at least two independent groups are required for a leakage-safe train/eval split")

    ranked = sorted(components, key=lambda root: hashlib.sha256(f"{seed}:{root}".encode()).hexdigest())
    n_eval = max(1, min(len(ranked) - 1, round(len(ranked) * eval_ratio)))
    eval_roots = set(ranked[:n_eval])
    train_rows, eval_rows = [], []
    for root, indexes in components.items():
        split = "eval" if root in eval_roots else "train"
        for index in indexes:
            row = dict(rows[index])
            row["split"] = split
            (eval_rows if split == "eval" else train_rows).append(row)
    key_to_split = {}
    for row in train_rows + eval_rows:
        key = (row["source"], row["meta"]["group_id"])
        split = row["split"]
        if key in key_to_split and key_to_split[key] != split:
            raise AssertionError("group leakage detected")
        key_to_split[key] = split
    train_rows.sort(key=lambda r: (r["source"], r["id"]))
    eval_rows.sort(key=lambda r: (r["source"], r["id"]))
    stats = {"groups": len(components), "train_groups": len(ranked) - n_eval, "eval_groups": n_eval}
    return train_rows, eval_rows, stats


def _atomic_write(path: Path, rows: list[dict]) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = "".join(_canonical(row) + "\n" for row in rows)
    fd, tmp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except FileNotFoundError:
            pass
        raise
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def prepare(input_path: Path, output_dir: Path, seed: int = 17, eval_ratio: float = 0.1) -> dict:
    rows, input_sha = load_jsonl(input_path)
    train_rows, eval_rows, group_stats = grouped_split(rows, seed, eval_ratio)
    train_path, eval_path = output_dir / "decision.train.jsonl", output_dir / "decision.eval.jsonl"
    train_sha = _atomic_write(train_path, train_rows)
    eval_sha = _atomic_write(eval_path, eval_rows)
    manifest = {
        "schema": "nino-systemone-decision-dataset-v1",
        "input": {"path": input_path.name, "sha256": input_sha, "records": len(rows)},
        "split": {"seed": seed, "eval_ratio": eval_ratio, **group_stats},
        "outputs": {
            "train": {"path": train_path.name, "records": len(train_rows), "sha256": train_sha},
            "eval": {"path": eval_path.name, "records": len(eval_rows), "sha256": eval_sha},
        },
        "source_counts": dict(sorted(Counter(row["source"] for row in rows).items())),
        "source_types": dict(sorted(Counter(row["meta"]["source_type"] for row in rows).items())),
        "question_types": dict(sorted(Counter(q["type"] for row in rows for q in row["questions"].values()).items())),
        "privacy": "requires explicit privacy review; private user memory, chat transcripts, credentials and personal files are excluded",
        "deduplication": "exact normalized-state hashes and source group ids are co-located; semantic near-duplicate detection is not performed",
        "training_status": "prepared_only_not_trained",
    }
    manifest_path = output_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="source JSONL using OpenThai-SystemOne decision record schema")
    parser.add_argument("--out", required=True, type=Path, help="output directory outside the Git repository for private/local data")
    parser.add_argument("--seed", type=int, default=17)
    parser.add_argument("--eval-ratio", type=float, default=0.1)
    args = parser.parse_args()
    manifest = prepare(args.input.expanduser().resolve(), args.out.expanduser().resolve(), args.seed, args.eval_ratio)
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
