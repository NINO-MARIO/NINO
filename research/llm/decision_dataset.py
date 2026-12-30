#!/usr/bin/env python3
"""Privacy/provenance gate and deterministic grouped split for MiM's SystemOne decision data.

The output JSONL follows the pinned OpenThai-SystemOne Record schema. This module prepares data only;
it never trains a model and always marks its manifest prepared_only_not_trained.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Tuple

UPSTREAM_REPO = "https://github.com/iapp-technology/openthai-systemone"
UPSTREAM_COMMIT = "e059961394bbb7979da932be29923b2b9fb3c615"
SCHEMA_VERSION = 1
GROUP_RE = re.compile(r"^[a-f0-9]{64}$")
FORBIDDEN_KEY_PARTS = (
    "password", "api_key", "access_token", "refresh_token", "private_key",
    "credential", "private_memory", "personal_memory", "chat_history",
    "chat_transcript", "personal_file", "secret_value",
)
SOURCE_TYPES = {"public_dataset", "licensed_corpus", "human_authored", "teacher_synthetic"}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _canonical(value: Any) -> str:
    if isinstance(value, str):
        return re.sub(r"\s+", " ", value).strip().casefold()
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _scan_keys(value: Any, path: str = "$") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            normalized = str(key).casefold().replace("-", "_")
            if any(part in normalized for part in FORBIDDEN_KEY_PARTS):
                raise ValueError(f"forbidden sensitive field at {path}.{key}")
            _scan_keys(child, f"{path}.{key}")
    elif isinstance(value, list):
        for i, child in enumerate(value):
            _scan_keys(child, f"{path}[{i}]")


def _require_text(meta: Dict[str, Any], key: str, record_id: str) -> str:
    value = meta.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{record_id}: meta.{key} is required")
    return value.strip()


def tri_state_question(instructions: str) -> Dict[str, Any]:
    """Use explicit YES/NO/UNKNOWN choices; slot 255 remains the separate model abstention."""
    return {
        "type": "choice",
        "instructions": instructions,
        "criteria": {
            "YES": "หลักฐานสนับสนุนว่าจริง",
            "NO": "หลักฐานสนับสนุนว่าไม่จริง",
            "UNKNOWN": "ข้อมูลไม่พอจะตัดสิน",
        },
    }


def validate_record(record: Any, line_no: int = 0) -> Dict[str, Any]:
    prefix = f"line {line_no}" if line_no else "record"
    if not isinstance(record, dict):
        raise ValueError(f"{prefix}: expected a JSON object")
    _scan_keys(record)
    rid = record.get("id")
    if not isinstance(rid, str) or not rid.strip():
        raise ValueError(f"{prefix}: id is required")
    source = record.get("source")
    if not isinstance(source, str) or not source.strip():
        raise ValueError(f"{rid}: source is required")
    if record.get("lang") not in {"th", "en", "mixed"}:
        raise ValueError(f"{rid}: lang must be th, en, or mixed")
    state = record.get("state")
    if not ((isinstance(state, str) and state.strip()) or (isinstance(state, (dict, list)) and state)):
        raise ValueError(f"{rid}: state must be non-empty text, object, or list")
    if record.get("images"):
        raise ValueError(f"{rid}: this MiM decision pipeline is text-only; images are not accepted")
    if record.get("split", "train") not in {"train", "eval"}:
        raise ValueError(f"{rid}: split must be train or eval")

    questions, labels = record.get("questions"), record.get("labels")
    if not isinstance(questions, dict) or not questions:
        raise ValueError(f"{rid}: questions must be a non-empty object")
    if not isinstance(labels, dict) or set(labels) != set(questions):
        raise ValueError(f"{rid}: every question must have exactly one label")
    for qid, question in questions.items():
        if not isinstance(qid, str) or not qid.strip() or not isinstance(question, dict):
            raise ValueError(f"{rid}: invalid question entry")
        qtype = question.get("type")
        instructions = question.get("instructions")
        if not isinstance(instructions, str) or not instructions.strip():
            raise ValueError(f"{rid}/{qid}: instructions are required")
        label = labels[qid]
        if qtype == "choice":
            criteria = question.get("criteria")
            if not isinstance(criteria, dict) or not (2 <= len(criteria) <= 255):
                raise ValueError(f"{rid}/{qid}: choice needs 2..255 options")
            if any(not isinstance(k, str) or not k.strip() for k in criteria):
                raise ValueError(f"{rid}/{qid}: option names must be non-empty strings")
            if label not in criteria:
                raise ValueError(f"{rid}/{qid}: choice label must match an option")
        elif qtype == "score":
            criteria = question.get("criteria")
            if not isinstance(criteria, list) or not (2 <= len(criteria) <= 10) or any(not isinstance(x, str) or not x.strip() for x in criteria):
                raise ValueError(f"{rid}/{qid}: score needs 2..10 non-empty ordered levels")
            if isinstance(label, bool) or not isinstance(label, int) or not (0 <= label < len(criteria)):
                raise ValueError(f"{rid}/{qid}: score label must be a valid zero-based level index")
        elif qtype == "noul":
            if not isinstance(label, bool):
                raise ValueError(f"{rid}/{qid}: noul label must be boolean; noul represents p(yes), not tri-state")
        else:
            raise ValueError(f"{rid}/{qid}: unsupported question type {qtype!r}")

    meta = record.get("meta")
    if not isinstance(meta, dict):
        raise ValueError(f"{rid}: meta provenance object is required")
    license_name = _require_text(meta, "license", rid)
    if license_name.casefold() in {"unknown", "none", "unlicensed", "no license"}:
        raise ValueError(f"{rid}: an identifiable license is required")
    _require_text(meta, "provenance", rid)
    _require_text(meta, "source_revision", rid)
    source_type = _require_text(meta, "source_type", rid)
    if source_type not in SOURCE_TYPES:
        raise ValueError(f"{rid}: unsupported source_type {source_type!r}")
    group_id = _require_text(meta, "group_id", rid)
    if not GROUP_RE.fullmatch(group_id):
        raise ValueError(f"{rid}: meta.group_id must be an opaque SHA-256 hex digest")
    if meta.get("private_data_excluded") is not True:
        raise ValueError(f"{rid}: private_data_excluded must be true")
    if meta.get("contains_personal_data") is not False:
        raise ValueError(f"{rid}: contains_personal_data must be explicitly false")
    if meta.get("privacy_review") != "approved":
        raise ValueError(f"{rid}: privacy_review must be approved")
    if source_type == "teacher_synthetic":
        for key in ("teacher_provider", "teacher_model", "teacher_prompt_version", "teacher_rubric", "generated_at", "validation_method"):
            _require_text(meta, key, rid)
        try:
            generated = datetime.fromisoformat(meta["generated_at"].replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValueError(f"{rid}: generated_at must be ISO-8601 with timezone") from exc
        if generated.tzinfo is None:
            raise ValueError(f"{rid}: generated_at must include a timezone")
        if meta.get("validated") is not True:
            raise ValueError(f"{rid}: teacher output must be independently validated")
    normalized = dict(record)
    normalized["split"] = record.get("split", "train")
    normalized["meta"] = dict(meta)
    return normalized


class UnionFind:
    def __init__(self):
        self.parent: Dict[str, str] = {}

    def find(self, x: str) -> str:
        self.parent.setdefault(x, x)
        if self.parent[x] != x:
            self.parent[x] = self.find(self.parent[x])
        return self.parent[x]

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[max(ra, rb)] = min(ra, rb)


def load_records(paths: Iterable[Path]) -> List[Dict[str, Any]]:
    records, ids = [], set()
    for path in paths:
        with path.open(encoding="utf-8") as stream:
            for line_no, line in enumerate(stream, 1):
                if not line.strip():
                    continue
                try:
                    item = validate_record(json.loads(line), line_no)
                except (json.JSONDecodeError, ValueError) as exc:
                    raise ValueError(f"{path}:{line_no}: {exc}") from exc
                if item["id"] in ids:
                    raise ValueError(f"duplicate record id: {item['id']}")
                ids.add(item["id"])
                records.append(item)
    if len(records) < 2:
        raise ValueError("at least two records are required")
    return records


def split_records(records: List[Dict[str, Any]], seed: str, eval_ratio: float) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], int]:
    if not (0.05 <= eval_ratio <= 0.4):
        raise ValueError("eval_ratio must be between 0.05 and 0.4")
    uf = UnionFind()
    state_hashes = []
    for record in records:
        group = "group:" + record["meta"]["group_id"]
        state_hash = sha256(_canonical(record["state"]).encode("utf-8"))
        state_hashes.append(state_hash)
        uf.union(group, "state:" + state_hash)
    components: Dict[str, List[int]] = defaultdict(list)
    for i, record in enumerate(records):
        root = uf.find("group:" + record["meta"]["group_id"])
        components[root].append(i)
    if len(components) < 2:
        raise ValueError("need at least two independent groups/states for a held-out split")
    train, evaluation, duplicate_groups = [], [], 0
    explicit_eval_roots = set()
    for root, indices in components.items():
        declared = {records[i]["split"] for i in indices}
        if len(declared) > 1:
            raise ValueError("a linked group/state has conflicting explicit train/eval labels")
        if len({state_hashes[i] for i in indices}) < len(indices):
            duplicate_groups += 1
        if declared == {"eval"}:
            explicit_eval_roots.add(root)
            target = "eval"
        else:
            value = int(sha256((seed + "|" + root).encode()).hexdigest()[:12], 16) / float(16**12)
            target = "eval" if value < eval_ratio else "train"
        destination = evaluation if target == "eval" else train
        destination.extend({**records[i], "split": target} for i in indices)
    if not train and evaluation:
        candidates = [root for root in components if root not in explicit_eval_roots]
        if not candidates:
            raise ValueError("all records are explicitly held out; no training records remain")
        forced_train = sorted(candidates)[-1]
        remaining_eval = []
        for record in evaluation:
            if uf.find("group:" + record["meta"]["group_id"]) == forced_train:
                train.append({**record, "split": "train"})
            else:
                remaining_eval.append(record)
        evaluation = remaining_eval
    if not evaluation and train:
        all_records = list(train)
        ordered = sorted(components, key=lambda root: sha256((seed + "|" + root).encode()).hexdigest())
        if len(ordered) < 2:
            raise ValueError("cannot create independent train/eval sets")
        forced_eval = ordered[0]
        evaluation = [{**r, "split": "eval"} for r in all_records if uf.find("group:" + r["meta"]["group_id"]) == forced_eval]
        train = [{**r, "split": "train"} for r in all_records if uf.find("group:" + r["meta"]["group_id"]) != forced_eval]
    if not train or not evaluation:
        raise ValueError("split produced an empty train or eval set")
    return train, evaluation, duplicate_groups


def verify_manifest(dataset_dir: Path) -> Dict[str, Any]:
    manifest_path = dataset_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("training_status") != "prepared_only_not_trained":
        raise ValueError("dataset manifest must remain prepared_only_not_trained")
    if manifest.get("upstream_commit") != UPSTREAM_COMMIT:
        raise ValueError("dataset manifest targets a different upstream schema revision")
    hashes = []
    for name in ("decision.train.jsonl", "decision.eval.jsonl"):
        file_path = dataset_dir / name
        if not file_path.is_file():
            raise ValueError(f"missing {name}")
        digest = sha256(file_path.read_bytes())
        if digest != manifest.get("files", {}).get(name, {}).get("sha256"):
            raise ValueError(f"checksum mismatch: {name}")
        hashes.append(digest)
    if sha256("".join(hashes).encode()) != manifest.get("dataset_sha256"):
        raise ValueError("dataset aggregate checksum mismatch")
    return manifest


def prepare(inputs: List[Path], output: Path, seed: str, eval_ratio: float) -> Dict[str, Any]:
    if output.exists() and any(output.iterdir()):
        raise FileExistsError(f"output directory is not empty: {output}")
    records = load_records(inputs)
    train, evaluation, duplicate_groups = split_records(records, seed, eval_ratio)
    output.mkdir(parents=True, exist_ok=True)
    train_path, eval_path = output / "decision.train.jsonl", output / "decision.eval.jsonl"
    train_text = "".join(json.dumps(r, ensure_ascii=False, sort_keys=True) + "\n" for r in train)
    eval_text = "".join(json.dumps(r, ensure_ascii=False, sort_keys=True) + "\n" for r in evaluation)
    train_path.write_text(train_text, encoding="utf-8")
    eval_path.write_text(eval_text, encoding="utf-8")
    sources = Counter(r["source"] for r in records)
    manifest = {
        "schema_version": SCHEMA_VERSION,
        "project": "MiM",
        "upstream_repo": UPSTREAM_REPO,
        "upstream_commit": UPSTREAM_COMMIT,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "split_seed": seed,
        "eval_ratio": eval_ratio,
        "record_count": len(records),
        "group_count": len({r["meta"]["group_id"] for r in records}),
        "exact_duplicate_state_groups": duplicate_groups,
        "source_counts": dict(sorted(sources.items())),
        "split_counts": {"train": len(train), "eval": len(evaluation)},
        "files": {
            train_path.name: {"sha256": sha256(train_path.read_bytes()), "records": len(train)},
            eval_path.name: {"sha256": sha256(eval_path.read_bytes()), "records": len(evaluation)},
        },
        "semantic_near_duplicate_detection": False,
        "privacy_review": "approved_records_only",
        "training_status": "prepared_only_not_trained",
    }
    manifest["dataset_sha256"] = sha256((manifest["files"][train_path.name]["sha256"] + manifest["files"][eval_path.name]["sha256"]).encode())
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Prepare licensed and privacy-reviewed MiM decision data for OpenThai-SystemOne.")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("prepare")
    p.add_argument("--input", action="append", required=True, help="input JSONL; repeat for multiple sources")
    p.add_argument("--out", required=True)
    p.add_argument("--seed", default="mim-decision-v1")
    p.add_argument("--eval-ratio", type=float, default=0.2)
    args = parser.parse_args(argv)
    manifest = prepare([Path(x) for x in args.input], Path(args.out), args.seed, args.eval_ratio)
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
