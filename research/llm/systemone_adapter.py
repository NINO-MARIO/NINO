#!/usr/bin/env python3
"""Pinned OpenThai-SystemOne training adapter for MiM.

Preparation is non-training. Training/calibration/evaluation/export require an explicit --execute flag.
No checkpoint is marked production-ready until a separate held-out acceptance and runtime reload review.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

try:
    from .decision_dataset import UPSTREAM_COMMIT, verify_manifest
except ImportError:  # direct script execution
    from decision_dataset import UPSTREAM_COMMIT, verify_manifest

UPSTREAM_REPO = "https://github.com/iapp-technology/openthai-systemone"
MODEL_ID = "iapp/OpenThai-SystemOne"
WEIGHT_SUFFIXES = {".safetensors", ".bin", ".pt"}
RUN_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
REQUIRED_UPSTREAM_FILES = (
    "scripts/04_decision_train.py",
    "scripts/06_eval.py",
    "scripts/07_export_release.py",
    "configs/sft.yaml",
    "configs/calib.yaml",
    "openthai_systemone/modeling.py",
)


def digest_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def digest_tree(root: Path, suffixes=None) -> str:
    paths = sorted(p for p in root.rglob("*") if p.is_file() and (suffixes is None or p.suffix in suffixes))
    if not paths:
        raise ValueError(f"no model files found under {root}")
    h = hashlib.sha256()
    for path in paths:
        rel = path.relative_to(root).as_posix()
        h.update(rel.encode("utf-8") + b"\0")
        h.update(bytes.fromhex(digest_file(path)))
    return h.hexdigest()


def validate_run_id(value: str) -> str:
    if not RUN_ID_RE.fullmatch(value):
        raise ValueError("run_id must be 1..64 safe ASCII letters, digits, dot, underscore or hyphen")
    return value


def validate_upstream(root: Path) -> str:
    if not (root / ".git").exists():
        raise ValueError("upstream-root must be a git checkout of OpenThai-SystemOne")
    result = subprocess.run(["git", "-C", str(root), "rev-parse", "HEAD"], check=True, capture_output=True, text=True)
    commit = result.stdout.strip()
    remote = subprocess.run(["git", "-C", str(root), "remote", "get-url", "origin"], check=True, capture_output=True, text=True).stdout.strip().lower()
    if "github.com/iapp-technology/openthai-systemone" not in remote:
        raise ValueError(f"unexpected upstream origin: {remote}")
    if commit != UPSTREAM_COMMIT:
        raise ValueError(f"upstream checkout must be pinned to {UPSTREAM_COMMIT}, got {commit}")
    missing = [name for name in REQUIRED_UPSTREAM_FILES if not (root / name).is_file()]
    if missing:
        raise ValueError("pinned upstream checkout is missing: " + ", ".join(missing))
    return commit


def verify_base_manifest(base_dir: Path, revision: str) -> Dict[str, Any]:
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("base revision must be a full immutable 40-character commit SHA")
    path = base_dir / "mim-base-manifest.json"
    if not path.is_file():
        raise ValueError("base checkpoint needs mim-base-manifest.json; use download-base to create a pinned snapshot")
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest.get("model_id") != MODEL_ID or manifest.get("revision") != revision:
        raise ValueError("base checkpoint manifest model/revision does not match the requested pinned base")
    current = digest_tree(base_dir, WEIGHT_SUFFIXES)
    if current != manifest.get("weights_sha256"):
        raise ValueError("base checkpoint weights changed after the pinned snapshot was recorded")
    return manifest


def download_base(args) -> int:
    if not re.fullmatch(r"[a-f0-9]{40}", args.revision):
        raise ValueError("--revision must be a full immutable 40-character commit SHA")
    out = Path(args.out).resolve()
    if out.exists() and any(out.iterdir()):
        raise FileExistsError(f"output directory is not empty: {out}")
    try:
        from huggingface_hub import snapshot_download
    except ImportError as exc:
        raise RuntimeError("download-base requires huggingface_hub; install the pinned training requirements first") from exc
    out.mkdir(parents=True, exist_ok=True)
    snapshot_download(repo_id=MODEL_ID, revision=args.revision, local_dir=str(out), local_dir_use_symlinks=False)
    weights_hash = digest_tree(out, WEIGHT_SUFFIXES)
    files = sorted(p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file() and p.suffix in WEIGHT_SUFFIXES)
    manifest = {
        "schema_version": 1, "model_id": MODEL_ID, "revision": args.revision,
        "weights_sha256": weights_hash, "weight_files": files,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "pinned_base_snapshot_not_trained",
    }
    (out / "mim-base-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, indent=2))
    return 0


def _write_json_yaml(path: Path, value: Dict[str, Any]) -> None:
    # JSON is valid YAML 1.2 and avoids adding a second config writer dependency.
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def prepare(args) -> int:
    run_id = validate_run_id(args.run_id)
    upstream = Path(args.upstream_root).resolve()
    dataset_dir = Path(args.dataset_dir).resolve()
    base_dir = Path(args.base_dir).resolve()
    commit = validate_upstream(upstream)
    dataset = verify_manifest(dataset_dir)
    base = verify_base_manifest(base_dir, args.base_revision)
    if args.max_steps < 1 or args.max_steps > 12000:
        raise ValueError("max_steps must be 1..12000")
    if args.seq_len < 512 or args.seq_len > 8192:
        raise ValueError("seq_len must be 512..8192")
    if args.calib_steps < 1 or args.calib_steps > 400:
        raise ValueError("calib_steps must be 1..400")
    if args.micro_batch < 1 or args.grad_accum < 1:
        raise ValueError("micro_batch and grad_accum must be positive")

    run_root = upstream / "runs" / "mim" / run_id
    if run_root.exists():
        raise FileExistsError(f"run_id already exists: {run_root}")
    data_dir = upstream / "data" / "decision"
    data_dir.mkdir(parents=True, exist_ok=True)
    train_file = data_dir / f"mim-{run_id}.train.jsonl"
    eval_file = data_dir / f"mim-{run_id}.eval.jsonl"
    if train_file.exists() or eval_file.exists():
        raise FileExistsError("this run_id already has data files in the upstream checkout")
    run_root.mkdir(parents=True, exist_ok=False)
    try:
        shutil.copy2(dataset_dir / "decision.train.jsonl", train_file)
        shutil.copy2(dataset_dir / "decision.eval.jsonl", eval_file)
    except Exception:
        train_file.unlink(missing_ok=True)
        eval_file.unlink(missing_ok=True)
        shutil.rmtree(run_root, ignore_errors=True)
        raise
    sft_dir, calib_dir = run_root / "sft", run_root / "calib"
    common_data = {"train_globs": [train_file.relative_to(upstream).as_posix()], "weights": {"__default__": 1.0}}
    sft = {
        "output_dir": str(sft_dir), "model_path": str(base_dir), "data": common_data,
        "seq_len": args.seq_len, "micro_batch": args.micro_batch, "grad_accum": args.grad_accum,
        "lr": 3.0e-5, "min_lr_ratio": 0.05, "weight_decay": 0.05, "warmup_ratio": 0.03,
        "epochs": 1.0, "max_steps": args.max_steps, "grad_clip": 1.0, "bf16": bool(args.bf16),
        "gradient_checkpointing": True, "save_every": max(1, min(500, args.max_steps)),
        "eval_every": max(1, min(250, args.max_steps)), "log_every": 10, "seed": 42,
        "extra": {"abstain_rate": 0.03, "label_smoothing": 0.03, "brier_weight": 0.0, "train_temperature": False},
    }
    calib_steps = args.calib_steps
    calib = {
        "output_dir": str(calib_dir), "model_path": str(sft_dir / "latest"), "data": common_data,
        "seq_len": args.seq_len, "micro_batch": args.micro_batch, "grad_accum": args.grad_accum,
        "lr": 1.0e-3, "min_lr_ratio": 0.1, "weight_decay": 0.0, "warmup_ratio": 0.05,
        "epochs": 1.0, "max_steps": calib_steps, "grad_clip": 1.0, "bf16": bool(args.bf16),
        "gradient_checkpointing": False, "save_every": max(1, min(200, calib_steps)),
        "eval_every": max(1, min(100, calib_steps)), "log_every": 10, "seed": 43,
        "extra": {"freeze_backbone": True, "abstain_rate": 0.03, "label_smoothing": 0.0, "brier_weight": 1.0, "train_temperature": True},
    }
    sft_config, calib_config = run_root / "sft.yaml", run_root / "calib.yaml"
    _write_json_yaml(sft_config, sft)
    _write_json_yaml(calib_config, calib)
    eval_path = run_root / "evaluation.json"
    request = {
        "schema_version": 1, "project": "MiM", "run_id": run_id,
        "upstream_repo": UPSTREAM_REPO, "upstream_commit": commit,
        "model_id": MODEL_ID, "base_revision": args.base_revision,
        "base_dir": str(base_dir), "base_weights_sha256": base["weights_sha256"],
        "dataset_dir": str(dataset_dir), "dataset_manifest_sha256": dataset["dataset_sha256"],
        "train_file": str(train_file), "eval_file": str(eval_file),
        "sft_config": str(sft_config), "calib_config": str(calib_config),
        "sft_output_dir": str(sft_dir), "calib_output_dir": str(calib_dir),
        "evaluation_output": str(eval_path), "max_steps": args.max_steps, "calib_steps": calib_steps,
        "commands": {
            "train": [sys.executable, "scripts/04_decision_train.py", "--config", str(sft_config), "--init", str(base_dir), "--max-steps", str(args.max_steps), "--output-dir", str(sft_dir)],
            "calibrate": [sys.executable, "scripts/04_decision_train.py", "--config", str(calib_config), "--init", str(sft_dir / "latest"), "--max-steps", str(calib_steps), "--output-dir", str(calib_dir)],
            "evaluate": [sys.executable, "scripts/06_eval.py", "--model", str(calib_dir / "latest"), "--data", str(data_dir), "--out", str(eval_path)],
        },
        "training_status": "prepared_only_not_trained",
        "evaluation_status": "not_run",
        "export_sha256": None,
        "runtime_reload": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    request_path = run_root / "run-request.json"
    request_path.write_text(json.dumps(request, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"request": str(request_path), "training_status": request["training_status"], "commands": request["commands"]}, ensure_ascii=False, indent=2))
    return 0


def _device_name(allow_cpu: bool) -> str:
    try:
        torch = importlib.import_module("torch")
    except ImportError as exc:
        raise RuntimeError("training requires PyTorch; install the pinned OpenThai-SystemOne train requirements") from exc
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    if allow_cpu:
        return "cpu"
    raise RuntimeError("no CUDA/MPS device found; 0.8B training on CPU is disabled unless --allow-cpu is explicit")


def _run_command(request_path: Path, stage: str, execute: bool, allow_cpu: bool = False) -> int:
    request = json.loads(request_path.read_text(encoding="utf-8"))
    # The pinned checkout root is stored relative to the request's run directory.
    run_root = request_path.parent
    upstream_root = run_root.parents[2]
    if validate_upstream(upstream_root) != request["upstream_commit"]:
        raise ValueError("upstream checkout changed since the run request was prepared")
    verify_manifest(Path(request["dataset_dir"]))
    verify_base_manifest(Path(request["base_dir"]), request["base_revision"])
    command = request["commands"][stage]
    if not execute:
        print(json.dumps({"execute": False, "stage": stage, "command": command}, indent=2))
        return 0
    device = _device_name(allow_cpu) if stage in {"train", "calibrate"} else "evaluation"
    log_path = run_root / f"{stage}.stdout.log"
    error_path = run_root / f"{stage}.stderr.log"
    with log_path.open("w", encoding="utf-8") as stdout, error_path.open("w", encoding="utf-8") as stderr:
        result = subprocess.run(command, cwd=upstream_root, stdout=stdout, stderr=stderr, check=False)
    manifest_path = run_root / "run-manifest.json"
    existing = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else dict(request)
    existing["last_stage"] = stage
    existing["last_exit_code"] = result.returncode
    existing["device"] = device
    existing["updated_at"] = datetime.now(timezone.utc).isoformat()
    if result.returncode != 0:
        existing["training_status"] = "failed"
        existing["error_log"] = str(error_path)
    elif stage == "train":
        sft_dir = Path(request["sft_output_dir"])
        checkpoint = sft_dir / "latest"
        if not checkpoint.exists():
            existing["training_status"] = "executed_without_checkpoint"
        else:
            actual = checkpoint.resolve()
            log_file = sft_dir / "train_log.jsonl"
            steps = 0
            if log_file.is_file():
                for line in log_file.read_text(encoding="utf-8").splitlines():
                    try:
                        event = json.loads(line)
                        steps = max(steps, int(event.get("step", event.get("steps", 0)) or 0))
                    except (ValueError, TypeError):
                        continue
            before = request["base_weights_sha256"]
            after = digest_tree(actual, WEIGHT_SUFFIXES)
            existing.update({
                "training_status": "executed_unverified" if steps > 0 and before != after else "execution_evidence_incomplete",
                "optimizer_steps": steps,
                "weights_before_sha256": before,
                "weights_after_sha256": after,
                "weights_changed": before != after,
                "checkpoint_sha256": digest_tree(actual),
                "evaluation_status": "not_run",
                "export_sha256": None,
                "runtime_reload": False,
                "checkpoint_dir": str(actual),
            })
    elif stage == "calibrate":
        existing["calibration_status"] = "executed_unverified"
        latest = Path(request["calib_output_dir"]) / "latest"
        if latest.exists():
            existing["calibration_checkpoint_sha256"] = digest_tree(latest.resolve())
    elif stage == "evaluate":
        eval_path = Path(request["evaluation_output"])
        if eval_path.is_file():
            existing["evaluation_status"] = "completed_pending_threshold_review"
            existing["evaluation_metrics_sha256"] = digest_file(eval_path)
            existing["evaluation_metrics_path"] = str(eval_path)
    manifest_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"stage": stage, "exit_code": result.returncode, "run_manifest": str(manifest_path), "status": existing.get("training_status")}, ensure_ascii=False, indent=2))
    return result.returncode


def export_local(args) -> int:
    request_path = Path(args.request).resolve()
    request = json.loads(request_path.read_text(encoding="utf-8"))
    upstream_root = request_path.parent.parents[2]
    validate_upstream(upstream_root)
    calib_dir = Path(request["calib_output_dir"]) / "latest"
    if not calib_dir.exists():
        raise ValueError("calibrated checkpoint is missing; run calibration first")
    out = Path(args.out).resolve()
    command = [sys.executable, "scripts/07_export_release.py", "--ckpt", str(calib_dir.resolve()), "--out", str(out)]
    if Path(request["evaluation_output"]).is_file():
        command += ["--eval-heldout", request["evaluation_output"]]
    if not args.execute:
        print(json.dumps({"execute": False, "command": command}, indent=2))
        return 0
    result = subprocess.run(command, cwd=upstream_root, check=False)
    if result.returncode != 0:
        return result.returncode
    manifest_path = request_path.parent / "run-manifest.json"
    run_manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else dict(request)
    run_manifest["export_dir"] = str(out)
    run_manifest["export_sha256"] = digest_tree(out)
    run_manifest["runtime_reload"] = False
    run_manifest["training_status"] = "exported_pending_runtime_reload"
    run_manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
    manifest_path.write_text(json.dumps(run_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="MiM adapter for the pinned OpenThai-SystemOne decision trainer.")
    sub = parser.add_subparsers(dest="command", required=True)
    d = sub.add_parser("download-base", help="download an immutable OpenThai-SystemOne checkpoint snapshot")
    d.add_argument("--revision", required=True)
    d.add_argument("--out", required=True)
    d.set_defaults(func=download_base)
    p = sub.add_parser("prepare", help="validate dataset/base/upstream and create exact SFT/calibration run requests")
    p.add_argument("--upstream-root", required=True)
    p.add_argument("--dataset-dir", required=True)
    p.add_argument("--base-dir", required=True)
    p.add_argument("--base-revision", required=True)
    p.add_argument("--run-id", required=True)
    p.add_argument("--max-steps", type=int, required=True)
    p.add_argument("--calib-steps", type=int, default=200)
    p.add_argument("--seq-len", type=int, default=4096)
    p.add_argument("--micro-batch", type=int, default=1)
    p.add_argument("--grad-accum", type=int, default=8)
    p.add_argument("--bf16", action="store_true")
    p.set_defaults(func=prepare)
    for stage in ("train", "calibrate", "evaluate"):
        item = sub.add_parser(stage, help=f"{stage} only when --execute is supplied")
        item.add_argument("--request", required=True)
        item.add_argument("--execute", action="store_true")
        item.add_argument("--allow-cpu", action="store_true")
        item.set_defaults(func=lambda a, selected=stage: _run_command(Path(a.request).resolve(), selected, a.execute, a.allow_cpu))
    ex = sub.add_parser("export", help="export a local checkpoint; never pushes to a model hub")
    ex.add_argument("--request", required=True)
    ex.add_argument("--out", required=True)
    ex.add_argument("--execute", action="store_true")
    ex.set_defaults(func=export_local)
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
