#!/usr/bin/env python3
"""Safe adapter for the pinned OpenThai-SystemOne decision training pipeline.

This module never clones repositories, installs packages, downloads weights, or
starts a training run unless an explicit run subcommand is invoked.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

UPSTREAM_URL = "https://github.com/iapp-technology/openthai-systemone.git"
UPSTREAM_COMMIT = "e059961394bbb7979da932be29923b2b9fb3c615"
UPSTREAM_FILES = (
    "scripts/04_decision_train.py",
    "scripts/06_eval.py",
    "openthai_systemone/data/records.py",
    "openthai_systemone/train_utils.py",
)
BASE_REPO_ID = "iapp/OpenThai-SystemOne"
HEX40 = re.compile(r"^[0-9a-f]{40}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha256_tree(root: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(p for p in root.rglob("*") if p.is_file() and not p.is_symlink()):
        digest.update(path.relative_to(root).as_posix().encode("utf-8"))
        digest.update(bytes.fromhex(sha256_file(path)))
    return digest.hexdigest()


def _inside(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def require_outside_repository(path: Path, repository_root: Path, upstream_root: Path) -> Path:
    resolved = path.expanduser().resolve()
    if _inside(resolved, repository_root) or _inside(resolved, upstream_root):
        raise ValueError(f"data and run outputs must stay outside both repositories: {resolved}")
    return resolved


def ensure_disjoint_paths(path: Path, other: Path, label: str) -> None:
    if _inside(path, other) or _inside(other, path):
        raise ValueError(f"output path overlaps {label}: {path} <-> {other}")


def ensure_disjoint_paths(path: Path, other: Path, label: str) -> None:
    if _inside(path, other) or _inside(other, path):
        raise ValueError(f"output path overlaps {label}: {path} <-> {other}")


def verify_upstream_identity(revision: str, origin: str) -> dict:
    identity = verify_upstream_identity(revision, origin)
    return {"repository": UPSTREAM_URL, "revision": revision, "origin": origin}


def verify_upstream_checkout(checkout: Path) -> dict:
    checkout = checkout.expanduser().resolve()
    if not checkout.is_dir():
        raise ValueError(f"upstream checkout does not exist: {checkout}")

    def git(*args: str) -> str:
        result = subprocess.run(
            ["git", "-C", str(checkout), *args],
            check=True, capture_output=True, text=True,
        )
        return result.stdout.strip()

    revision = git("rev-parse", "HEAD")
    origin = git("remote", "get-url", "origin")
    dirty = git("status", "--porcelain")
    normalized_origin = origin.removesuffix("/")
    if normalized_origin.endswith(".git"):
        normalized_origin = normalized_origin[:-4]
    expected_origin = UPSTREAM_URL.removesuffix(".git")
    if revision != UPSTREAM_COMMIT:
        raise ValueError(f"upstream revision mismatch: expected {UPSTREAM_COMMIT}, got {revision}")
    if normalized_origin not in {expected_origin, "git@github.com:iapp-technology/openthai-systemone"}:
        raise ValueError(f"unexpected upstream origin: {origin}")
    if dirty:
        raise ValueError("upstream checkout must be clean before adapter execution")
    missing = [name for name in UPSTREAM_FILES if not (checkout / name).is_file()]
    if missing:
        raise ValueError(f"pinned upstream checkout is missing required files: {missing}")
    return {**identity, "working_tree": "clean"}


def _normalize_state(value: Any) -> Any:
    if isinstance(value, str):
        return " ".join(value.split()).casefold()
    if isinstance(value, list):
        return [_normalize_state(item) for item in value]
    if isinstance(value, dict):
        return {str(key): _normalize_state(item) for key, item in value.items()}
    return value


def load_dataset(dataset_dir: Path) -> tuple[dict, dict[str, Path]]:
    dataset_dir = dataset_dir.expanduser().resolve()
    manifest_path = dataset_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("training_status") != "prepared_only_not_trained":
        raise ValueError("dataset manifest must explicitly identify prepared-only, not-trained data")
    outputs = manifest.get("outputs", {})
    paths: dict[str, Path] = {}
    for split in ("train", "calibration", "eval"):
        item = outputs.get(split)
        if not isinstance(item, dict) or not isinstance(item.get("path"), str):
            raise ValueError(f"dataset manifest is missing the {split} split")
        name = Path(item["path"])
        if name.is_absolute() or ".." in name.parts:
            raise ValueError(f"unsafe {split} dataset path")
        path = dataset_dir / name
        if not path.is_file() or sha256_file(path) != item.get("sha256"):
            raise ValueError(f"{split} dataset file is missing or its SHA-256 does not match the manifest")
        count = 0
        for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip():
                continue
            row = json.loads(line)
            expected_split = split
            if row.get("split") != expected_split:
                raise ValueError(f"{split} split mismatch at line {line_no}")
            if not isinstance(row.get("meta"), dict) or not row["meta"].get("group_id"):
                raise ValueError(f"{split} row is missing group provenance at line {line_no}")
            count += 1
        if count != item.get("records"):
            raise ValueError(f"{split} record count does not match the manifest")
        if count == 0:
            raise ValueError(f"{split} dataset is empty")
        paths[split] = path

    groups: dict[str, set[str]] = {}
    states: dict[str, set[str]] = {}
    for split, path in paths.items():
        rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        groups[split] = {f"{r['source']}::{r['meta']['group_id']}" for r in rows}
        states[split] = {
            hashlib.sha256(json.dumps(_normalize_state(r["state"]), ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
            for r in rows
        }
    for left, right in (("train", "calibration"), ("train", "eval"), ("calibration", "eval")):
        if groups[left] & groups[right] or states[left] & states[right]:
            raise ValueError(f"data leakage detected between {left} and {right}")
    return manifest, paths


def verify_base_model(model_dir: Path, provenance_path: Path) -> dict:
    model_dir = model_dir.expanduser().resolve()
    provenance_path = provenance_path.expanduser().resolve()
    provenance = json.loads(provenance_path.read_text(encoding="utf-8"))
    if provenance.get("repo_id") != BASE_REPO_ID or provenance.get("license") != "Apache-2.0":
        raise ValueError("base model provenance must identify the official Apache-2.0 SystemOne checkpoint")
    revision = provenance.get("revision")
    if not isinstance(revision, str) or not HEX40.fullmatch(revision):
        raise ValueError("base model provenance must pin a full 40-character model revision")
    files = provenance.get("files")
    if not isinstance(files, dict) or "config.json" not in files:
        raise ValueError("base model provenance must hash config.json and model weight files")
    for name, expected in files.items():
        relative = Path(name)
        if relative.is_absolute() or ".." in relative.parts or not isinstance(expected, str) or not HEX64.fullmatch(expected):
            raise ValueError(f"invalid base model file entry: {name}")
        target = model_dir / relative
        if not target.is_file() or sha256_file(target) != expected:
            raise ValueError(f"base model file hash mismatch: {name}")
    if not any(name.endswith((".safetensors", ".bin")) for name in files):
        raise ValueError("base model provenance must include at least one model weight file")
    return {
        "repo_id": BASE_REPO_ID,
        "revision": revision,
        "license": "Apache-2.0",
        "manifest_sha256": sha256_file(provenance_path),
        "model_tree_sha256": sha256_tree(model_dir),
    }


def _write_config(path: Path, *, output_dir: Path, model_path: Path,
                  dataset_path: Path, steps: int, calibration: bool,
                  micro_batch: int, grad_accum: int, seq_len: int) -> None:
    config = {
        "output_dir": str(output_dir),
        "model_path": str(model_path),
        "data": {"train_globs": [str(dataset_path)], "weights": {"__default__": 1.0}},
        "seq_len": seq_len,
        "micro_batch": micro_batch,
        "grad_accum": grad_accum,
        "lr": 1.0e-3 if calibration else 3.0e-5,
        "min_lr_ratio": 0.1 if calibration else 0.05,
        "weight_decay": 0.0 if calibration else 0.05,
        "warmup_ratio": 0.05 if calibration else 0.03,
        "max_steps": steps,
        "epochs": 1.0,
        "grad_clip": 1.0,
        "bf16": True,
        "gradient_checkpointing": not calibration,
        "save_every": steps,
        "log_every": 1,
        "seed": 1 if calibration else 0,
        "extra": {
            "abstain_rate": 0.03,
            "label_smoothing": 0.0 if calibration else 0.03,
            "brier_weight": 1.0 if calibration else 0.0,
            "train_temperature": calibration,
            "freeze_backbone": calibration,
            "num_workers": 2,
        },
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    # JSON is a valid YAML 1.2 document and avoids introducing a config generator dependency.
    path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def stage_calibration_records(source: Path, destination: Path) -> str:
    """Upstream loader expects split='train'; stage a separate calibration-only file."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with destination.open("w", encoding="utf-8", newline="\n") as output:
        for line in source.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            row = json.loads(line)
            if row.get("split") != "calibration":
                raise ValueError("calibration staging received a non-calibration record")
            row["split"] = "train"
            output.write(json.dumps(row, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n")
            count += 1
    if count == 0:
        raise ValueError("calibration dataset is empty")
    return sha256_file(destination)


def _finish_run(output_dir: Path, *, stage: str, upstream: dict, dataset_manifest: Path,
                base_model: dict, command: list[str], expected_steps: int,
                training_input_sha256: str) -> Path:
    log_path = output_dir / "train_log.jsonl"
    latest = output_dir / "latest"
    if not log_path.is_file() or not latest.exists():
        raise RuntimeError("upstream trainer did not produce train_log.jsonl and latest checkpoint")
    records = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    done = next((item for item in reversed(records) if item.get("event") == "done"), None)
    if not done or done.get("steps") != expected_steps:
        raise RuntimeError("trainer completion event does not prove the requested optimizer-step count")
    checkpoint = latest.resolve()
    state = checkpoint / "trainer_state.pt"
    if not state.is_file() or not (checkpoint / "config.json").is_file():
        raise RuntimeError("checkpoint is missing trainer state or model config")
    weight_files = sorted(
        p for p in checkpoint.rglob("*")
        if p.is_file() and p.name.endswith((".safetensors", ".bin"))
    )
    if not weight_files:
        raise RuntimeError("checkpoint contains no model weight file")
    evidence = {
        "schema": "nino-systemone-training-run-v1",
        "stage": stage,
        "status": "completed",
        "upstream": upstream,
        "dataset_manifest_sha256": sha256_file(dataset_manifest),
        "training_input_sha256": training_input_sha256,
        "base_model": base_model,
        "optimizer_steps": done["steps"],
        "checkpoint": str(checkpoint),
        "checkpoint_tree_sha256": sha256_tree(checkpoint),
        "trainer_state_sha256": sha256_file(state),
        "train_log_sha256": sha256_file(log_path),
        "weight_files": {p.name: sha256_file(p) for p in weight_files},
        "command": command,
    }
    (output_dir / "nino-run-evidence.json").write_text(
        json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return checkpoint


def _run(args: argparse.Namespace) -> int:
    repo_root = Path(__file__).resolve().parents[2]
    checkout = args.checkout.expanduser().resolve()
    upstream = verify_upstream_checkout(checkout)
    dataset_dir = require_outside_repository(args.dataset_dir, repo_root, checkout)
    manifest, splits = load_dataset(dataset_dir)
    output_dir = require_outside_repository(args.output_dir, repo_root, checkout)
    ensure_disjoint_paths(output_dir, dataset_dir, "dataset directory")
    if args.steps < 1 or args.micro_batch < 1 or args.grad_accum < 1 or args.seq_len < 128:
        raise ValueError("steps, batch sizes and sequence length must be positive (seq_len >= 128)")
    base_model = None
    if args.stage == "sft":
        model_dir = require_outside_repository(args.base_model, repo_root, checkout)
        provenance_file = require_outside_repository(args.base_manifest, repo_root, checkout)
        base_model = verify_base_model(model_dir, provenance_file)
    adapter_dir = output_dir / ".nino-systemone-adapter"
    if args.stage == "sft":
        training_data = splits["train"]
        init_model = model_dir
        training_input_sha256 = sha256_file(training_data)
        stage_name = "sft"
    else:
        init_model = args.init.expanduser().absolute()
        resolved_init = require_outside_repository(init_model, repo_root, checkout)
        ensure_disjoint_paths(output_dir, resolved_init, "SFT checkpoint")
        previous = init_model.parent / "nino-run-evidence.json"
        if not previous.is_file():
            raise ValueError("calibration requires an SFT checkpoint with adjacent nino-run-evidence.json")
        prior_evidence = json.loads(previous.read_text(encoding="utf-8"))
        if prior_evidence.get("stage") != "sft" or prior_evidence.get("status") != "completed":
            raise ValueError("calibration init is not a verified completed SFT run")
        base_model = prior_evidence["base_model"]
        staged = adapter_dir / "calibration" / "decision.calibration.train.jsonl"
        training_input_sha256 = stage_calibration_records(splits["calibration"], staged)
        training_data = staged
        stage_name = "calibration"
    output_dir.mkdir(parents=True, exist_ok=True)
    config_path = adapter_dir / f"{stage_name}.yaml"
    _write_config(
        config_path, output_dir=output_dir, model_path=init_model,
        dataset_path=training_data, steps=args.steps, calibration=args.stage == "calibration",
        micro_batch=args.micro_batch, grad_accum=args.grad_accum, seq_len=args.seq_len,
    )
    script = checkout / "scripts" / "04_decision_train.py"
    command = [
        args.python, str(script), "--config", str(config_path), "--init", str(init_model),
        "--max-steps", str(args.steps), "--output-dir", str(output_dir),
    ]
    if args.limit_per_source:
        command.extend(["--limit-per-source", str(args.limit_per_source)])
    completed = subprocess.run(command, cwd=checkout, check=False)
    if completed.returncode:
        raise subprocess.CalledProcessError(completed.returncode, command)
    checkpoint = _finish_run(
        output_dir, stage=stage_name, upstream=upstream,
        dataset_manifest=dataset_dir / "manifest.json", base_model=base_model,
        command=command, expected_steps=args.steps, training_input_sha256=training_input_sha256,
    )
    print(json.dumps({"stage": stage_name, "checkpoint": str(checkpoint), "status": "completed"}, indent=2))
    return 0


def _predict(args: argparse.Namespace) -> int:
    repo_root = Path(__file__).resolve().parents[2]
    checkout = args.checkout.expanduser().resolve()
    upstream = verify_upstream_checkout(checkout)
    dataset_dir = require_outside_repository(args.dataset_dir, repo_root, checkout)
    manifest, splits = load_dataset(dataset_dir)
    checkpoint = require_outside_repository(args.checkpoint, repo_root, checkout)
    if not checkpoint.exists():
        raise ValueError(f"checkpoint does not exist: {checkpoint}")
    output_path = require_outside_repository(args.output, repo_root, checkout)
    ensure_disjoint_paths(output_path, dataset_dir, "dataset directory")
    ensure_disjoint_paths(output_path, checkpoint, "checkpoint directory")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(checkout))
    try:
        from openthai_systemone.client import SystemOneClient
        from openthai_systemone.types import parse_question
        client = SystemOneClient(str(checkpoint))
        count = 0
        with output_path.open("w", encoding="utf-8", newline="\n") as stream:
            for line_no, line in enumerate(splits[args.split].read_text(encoding="utf-8").splitlines(), 1):
                if not line.strip():
                    continue
                row = json.loads(line)
                questions = {
                    qid: parse_question(question)
                    for qid, question in row["questions"].items()
                }
                response = client.system_one(row["state"], questions, permutations=1)
                for qid, question in row["questions"].items():
                    if question.get("type") != "noul":
                        continue
                    answer = response.answers.get(qid)
                    gold = row["labels"].get(qid)
                    if answer is None or answer.type != "noul" or not isinstance(gold, bool):
                        raise ValueError(f"expected a labeled noul answer at record {row['id']} question {qid}")
                    probability = float(answer.noul)
                    if not 0.0 <= probability <= 1.0:
                        raise ValueError(f"invalid YES probability at record {row['id']} question {qid}")
                    prediction = {
                        "id": row["id"], "source": row["source"], "lang": row["lang"],
                        "qid": qid, "split": args.split, "gold": gold, "p_yes": probability,
                    }
                    stream.write(json.dumps(prediction, ensure_ascii=False, sort_keys=True) + "\n")
                    count += 1
        if count == 0:
            raise ValueError("no labeled noul questions were found in the requested split")
    finally:
        if str(checkout) in sys.path:
            sys.path.remove(str(checkout))
    evidence = {
        "schema": "nino-systemone-prediction-evidence-v1",
        "status": "completed",
        "split": args.split,
        "upstream": upstream,
        "dataset_manifest_sha256": sha256_file(dataset_dir / "manifest.json"),
        "input_split_sha256": sha256_file(splits[args.split]),
        "checkpoint_tree_sha256": sha256_tree(checkpoint.resolve()),
        "predictions_sha256": sha256_file(output_path),
        "prediction_count": count,
        "output_path": str(output_path),
    }
    evidence_path = output_path.with_suffix(output_path.suffix + ".evidence.json")
    evidence_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": "completed", "predictions": count, "output": str(output_path), "evidence": str(evidence_path)}, indent=2))
    return 0


def _predict(args: argparse.Namespace) -> int:
    repo_root = Path(__file__).resolve().parents[2]
    checkout = args.checkout.expanduser().resolve()
    upstream = verify_upstream_checkout(checkout)
    dataset_dir = require_outside_repository(args.dataset_dir, repo_root, checkout)
    manifest, splits = load_dataset(dataset_dir)
    checkpoint = require_outside_repository(args.checkpoint, repo_root, checkout)
    if not checkpoint.exists():
        raise ValueError(f"checkpoint does not exist: {checkpoint}")
    output_path = require_outside_repository(args.output, repo_root, checkout)
    ensure_disjoint_paths(output_path, dataset_dir, "dataset directory")
    ensure_disjoint_paths(output_path, checkpoint, "checkpoint directory")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(checkout))
    try:
        from openthai_systemone.client import SystemOneClient
        from openthai_systemone.types import parse_question
        client = SystemOneClient(str(checkpoint))
        count = 0
        with output_path.open("w", encoding="utf-8", newline="\n") as stream:
            for line in splits[args.split].read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                row = json.loads(line)
                questions = {qid: parse_question(question) for qid, question in row["questions"].items()}
                response = client.system_one(row["state"], questions, permutations=1)
                for qid, question in row["questions"].items():
                    if question.get("type") != "noul":
                        continue
                    answer = response.answers.get(qid)
                    gold = row["labels"].get(qid)
                    if answer is None or answer.type != "noul" or not isinstance(gold, bool):
                        raise ValueError(f"expected a labeled noul answer at record {row['id']} question {qid}")
                    probability = float(answer.noul)
                    if not 0.0 <= probability <= 1.0:
                        raise ValueError(f"invalid YES probability at record {row['id']} question {qid}")
                    prediction = {
                        "id": row["id"], "source": row["source"], "lang": row["lang"],
                        "qid": qid, "split": args.split, "gold": gold, "p_yes": probability,
                    }
                    stream.write(json.dumps(prediction, ensure_ascii=False, sort_keys=True) + "\n")
                    count += 1
        if count == 0:
            raise ValueError("no labeled noul questions were found in the requested split")
    finally:
        if str(checkout) in sys.path:
            sys.path.remove(str(checkout))
    evidence = {
        "schema": "nino-systemone-prediction-evidence-v1",
        "status": "completed",
        "split": args.split,
        "upstream": upstream,
        "dataset_manifest_sha256": sha256_file(dataset_dir / "manifest.json"),
        "input_split_sha256": sha256_file(splits[args.split]),
        "checkpoint_tree_sha256": sha256_tree(checkpoint.resolve()),
        "predictions_sha256": sha256_file(output_path),
        "prediction_count": count,
        "output_path": str(output_path),
    }
    evidence_path = output_path.with_suffix(output_path.suffix + ".evidence.json")
    evidence_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": "completed", "predictions": count, "output": str(output_path), "evidence": str(evidence_path)}, indent=2))
    return 0


def _evaluate(args: argparse.Namespace) -> int:
    repo_root = Path(__file__).resolve().parents[2]
    checkout = args.checkout.expanduser().resolve()
    upstream = verify_upstream_checkout(checkout)
    dataset_dir = require_outside_repository(args.dataset_dir, repo_root, checkout)
    manifest, splits = load_dataset(dataset_dir)
    checkpoint = require_outside_repository(args.checkpoint, repo_root, checkout)
    if not checkpoint.exists():
        raise ValueError(f"checkpoint does not exist: {checkpoint}")
    output_path = require_outside_repository(args.output, repo_root, checkout)
    ensure_disjoint_paths(output_path, dataset_dir, "dataset directory")
    ensure_disjoint_paths(output_path, checkpoint, "checkpoint directory")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        args.python, str(checkout / "scripts" / "06_eval.py"),
        "--model", str(checkpoint), "--data", str(dataset_dir), "--out", str(output_path),
    ]
    completed = subprocess.run(command, cwd=checkout, check=False)
    if completed.returncode:
        raise subprocess.CalledProcessError(completed.returncode, command)
    if not output_path.is_file():
        raise RuntimeError("upstream evaluator did not write the requested result file")
    metrics = json.loads(output_path.read_text(encoding="utf-8"))
    evidence = {
        "schema": "nino-systemone-evaluation-v1",
        "status": "completed",
        "upstream": upstream,
        "dataset_manifest_sha256": sha256_file(dataset_dir / "manifest.json"),
        "eval_input_sha256": sha256_file(splits["eval"]),
        "checkpoint_tree_sha256": sha256_tree(checkpoint.resolve()),
        "result_sha256": sha256_file(output_path),
        "result_path": str(output_path),
        "metrics": metrics,
        "command": command,
    }
    evidence_path = output_path.with_suffix(output_path.suffix + ".evidence.json")
    evidence_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": "completed", "results": str(output_path), "evidence": str(evidence_path)}, indent=2))
    return 0


def _verify(args: argparse.Namespace) -> int:
    repo_root = Path(__file__).resolve().parents[2]
    checkout = args.checkout.expanduser().resolve()
    upstream = verify_upstream_checkout(checkout)
    dataset_dir = require_outside_repository(args.dataset_dir, repo_root, checkout)
    manifest, splits = load_dataset(dataset_dir)
    model_dir = require_outside_repository(args.base_model, repo_root, checkout)
    provenance_file = require_outside_repository(args.base_manifest, repo_root, checkout)
    base = verify_base_model(model_dir, provenance_file)
    print(json.dumps({
        "status": "verified_ready_for_explicit_training_command",
        "upstream": upstream,
        "dataset": {
            "manifest_sha256": sha256_file(dataset_dir / "manifest.json"),
            "training_status": manifest["training_status"],
            "records": {key: value["records"] for key, value in manifest["outputs"].items()},
        },
        "base_model": base,
        "training_run": "not_started",
    }, ensure_ascii=False, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    verify = sub.add_parser("verify", help="verify pinned upstream, dataset splits and base checkpoint provenance")
    run = sub.add_parser("run", help="explicitly run the official upstream SFT or calibration stage")
    evaluate = sub.add_parser("evaluate", help="run the official evaluator on the untouched eval split")
    predict = sub.add_parser("predict", help="write per-example YES probabilities for noul questions")
    for command in (verify, run, evaluate, predict):
        command.add_argument("--checkout", required=True, type=Path)
        command.add_argument("--dataset-dir", required=True, type=Path)
    verify.add_argument("--base-model", required=True, type=Path)
    verify.add_argument("--base-manifest", required=True, type=Path)
    evaluate.add_argument("--checkpoint", required=True, type=Path)
    evaluate.add_argument("--output", required=True, type=Path)
    evaluate.add_argument("--python", default=sys.executable)
    predict.add_argument("--split", choices=("calibration", "eval"), required=True)
    predict.add_argument("--checkpoint", required=True, type=Path)
    predict.add_argument("--output", required=True, type=Path)
    predict.add_argument("--split", choices=("calibration", "eval"), required=True)
    predict.add_argument("--checkpoint", required=True, type=Path)
    predict.add_argument("--output", required=True, type=Path)
    run.add_argument("--stage", choices=("sft", "calibration"), required=True)
    run.add_argument("--output-dir", required=True, type=Path)
    run.add_argument("--steps", type=int, default=2)
    run.add_argument("--micro-batch", type=int, default=1)
    run.add_argument("--grad-accum", type=int, default=1)
    run.add_argument("--seq-len", type=int, default=1024)
    run.add_argument("--python", default=sys.executable)
    run.add_argument("--limit-per-source", type=int, default=0)
    run.add_argument("--base-model", type=Path)
    run.add_argument("--base-manifest", type=Path)
    run.add_argument("--init", type=Path)
    args = parser.parse_args()
    if args.command == "verify":
        return _verify(args)
    if args.command == "evaluate":
        return _evaluate(args)
    if args.command == "predict":
        return _predict(args)
    if args.stage == "sft" and (not args.base_model or not args.base_manifest):
        parser.error("SFT requires --base-model and --base-manifest")
    if args.stage == "calibration" and not args.init:
        parser.error("calibration requires --init pointing to a verified SFT checkpoint")
    return _run(args)


if __name__ == "__main__":
    raise SystemExit(main())
