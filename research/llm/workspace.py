#!/usr/bin/env python3
"""Local, reproducible workspace for the repository's NumPy language-model experiments.

This is a research trainer entry point, not a production conversational-LLM trainer.
Artifacts and source corpora stay outside the repository by default.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from datetime import datetime, timezone

HERE = Path(__file__).resolve().parent
DEFAULT_ROOT = Path(os.environ.get("NINO_RESEARCH_OUT") or Path.home() / ".cache" / "nino-research" / "llm")
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{1,63}$")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    with path.open("r", encoding="utf-8") as stream:
        return json.load(stream)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def checked_name(value, label):
    if not isinstance(value, str) or not NAME_RE.fullmatch(value):
        raise ValueError("%s must match %s" % (label, NAME_RE.pattern))
    return value


def prepare(args):
    name = checked_name(args.name, "dataset name")
    license_name = str(args.license).strip()
    provenance = str(args.provenance).strip()
    if not license_name or len(license_name) > 120 or not provenance or len(provenance) > 500:
        raise ValueError("license and provenance are required and must stay within their length limits")
    source = Path(args.input).expanduser().resolve(strict=True)
    if not source.is_file():
        raise ValueError("input must be a regular file")
    raw = source.read_bytes()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("dataset input must be UTF-8") from exc
    text = text.replace("\r\n", "\n").replace("\r", "\n").strip() + "\n"
    if len(text) < 256:
        raise ValueError("dataset is too small; at least 256 characters are required")
    encoded = text.encode("utf-8")
    root = Path(args.root).expanduser().resolve()
    target = root / "datasets" / name
    if target.exists():
        raise FileExistsError("dataset versions are immutable; choose a new version name")
    target.mkdir(parents=True, exist_ok=False)
    corpus = target / "corpus.txt"
    corpus.write_bytes(encoded)
    manifest = {
        "schema": "nino-mim-dataset-v1",
        "dataset_id": name,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "encoding": "utf-8",
        "normalization": "newline-normalized; outer whitespace trimmed",
        "corpus_file": "corpus.txt",
        "sha256": digest(encoded),
        "characters": len(text),
        "bytes": len(encoded),
        "source_filename_recorded": False,
        "source_license": license_name,
        "source_provenance": provenance,
        "private_data_policy": "local-only; never copy private memory, chat transcripts, credentials, device identifiers, or personal files into repository datasets",
        "split_policy": {"train": "configurable fraction from 0.5 to below 0.9", "validation": "remaining source-order segment up to 90 percent", "test": "final 10 percent held out"},
        "limitations": ["character-level research corpus", "not a conversational dialogue benchmark"]
    }
    write_json(target / "manifest.json", manifest)
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 0


def train(args):
    dataset_id = checked_name(args.dataset, "dataset id")
    run_id = checked_name(args.run_id, "run id")
    root = Path(args.root).expanduser().resolve()
    dataset_dir = root / "datasets" / dataset_id
    manifest_path = dataset_dir / "manifest.json"
    corpus_path = dataset_dir / "corpus.txt"
    manifest = read_json(manifest_path)
    corpus = corpus_path.read_bytes()
    if digest(corpus) != manifest.get("sha256"):
        raise ValueError("dataset checksum mismatch; refusing to train")
    run_dir = root / "runs" / run_id
    run_manifest_path = run_dir / "run.json"
    tag = "d%d_l%d_h%d_f%d_c%d_tr%d%s" % (args.d, args.layers, args.heads, args.ff, args.ctx, round(args.train_end * 100), ("_s%d" % args.seed) if args.seed else "")
    checkpoint = run_dir / ("ckpt_%s.npz" % tag)
    config = {
        "dataset_id": dataset_id,
        "dataset_sha256": manifest["sha256"],
        "trainer": "research/llm/bigtf.py",
        "architecture": {"d": args.d, "layers": args.layers, "heads": args.heads, "ff": args.ff, "ctx": args.ctx},
        "steps": args.steps,
        "batch": args.batch,
        "learning_rate": args.lr,
        "weight_decay": args.wd,
        "seed": args.seed,
        "train_end": args.train_end,
        "eval_every": args.eval_every,
        "patience": args.patience,
        "checkpoint_every": args.ckpt_every
    }
    if run_dir.exists():
        if not args.resume:
            raise FileExistsError("run already exists; use a new run id or --resume")
        previous = read_json(run_manifest_path)
        previous_config = dict(previous.get("config") or {})
        requested_config = dict(config)
        previous_steps = previous_config.pop("steps", None)
        requested_steps = requested_config.pop("steps", None)
        if previous_config != requested_config or not isinstance(previous_steps, int) or not isinstance(requested_steps, int) or requested_steps < previous_steps:
            raise ValueError("resume config or dataset fingerprint differs, or requested steps move backwards")
        if not checkpoint.is_file():
            raise FileNotFoundError("no resumable checkpoint exists for this run")
    else:
        if args.resume:
            raise FileNotFoundError("cannot resume a run that does not exist")
        run_dir.mkdir(parents=True, exist_ok=False)
        write_json(run_manifest_path, {
            "schema": "nino-mim-training-run-v1",
            "run_id": run_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "running",
            "config": config,
            "dataset_manifest": str(manifest_path),
            "checkpoint": str(checkpoint),
            "outputs": []
        })
    env = os.environ.copy()
    env["NINO_CORPUS_FROZEN"] = str(corpus_path)
    env["NINO_RESEARCH_OUT"] = str(run_dir)
    command = [
        sys.executable, "-I", str(HERE / "bigtf.py"), "experiment",
        "--d", str(args.d), "--layers", str(args.layers), "--heads", str(args.heads),
        "--ff", str(args.ff), "--ctx", str(args.ctx), "--steps", str(args.steps),
        "--batch", str(args.batch), "--lr", str(args.lr), "--wd", str(args.wd),
        "--seed", str(args.seed), "--train-end", str(args.train_end),
        "--eval-every", str(args.eval_every), "--patience", str(args.patience),
        "--ckpt-every", str(args.ckpt_every)
    ]
    log_path = run_dir / "training.log"
    with log_path.open("a" if args.resume else "w", encoding="utf-8") as log:
        result = subprocess.run(command, cwd=str(HERE), env=env, stdout=log, stderr=subprocess.STDOUT, check=False)
    outputs = sorted(p.name for p in run_dir.iterdir() if p.is_file())
    state = read_json(run_manifest_path)
    state["updated_at"] = datetime.now(timezone.utc).isoformat()
    state["config"]["steps"] = args.steps
    state["status"] = "completed" if result.returncode == 0 else "failed"
    state["exit_code"] = result.returncode
    state["outputs"] = outputs
    write_json(run_manifest_path, state)
    print("run=%s status=%s exit=%d log=%s" % (run_id, state["status"], result.returncode, log_path))
    return result.returncode


def parser():
    p = argparse.ArgumentParser(description="MiM local research training workspace (NumPy character Transformer)")
    p.add_argument("--root", default=str(DEFAULT_ROOT), help="artifact root outside the repository")
    sub = p.add_subparsers(dest="command", required=True)
    d = sub.add_parser("prepare", help="freeze a UTF-8 corpus as an immutable dataset version")
    d.add_argument("--input", required=True)
    d.add_argument("--name", required=True)
    d.add_argument("--license", required=True, help="license or creator-owned rights declaration")
    d.add_argument("--provenance", required=True, help="non-sensitive source description; do not include private identifiers")
    d.set_defaults(func=prepare)
    t = sub.add_parser("train", help="run the real NumPy Transformer trainer")
    t.add_argument("--dataset", required=True)
    t.add_argument("--run-id", required=True)
    t.add_argument("--resume", action="store_true")
    t.add_argument("--d", type=int, default=96)
    t.add_argument("--layers", type=int, default=3)
    t.add_argument("--heads", type=int, default=4)
    t.add_argument("--ff", type=int, default=192)
    t.add_argument("--ctx", type=int, default=96)
    t.add_argument("--steps", type=int, default=4000)
    t.add_argument("--batch", type=int, default=32)
    t.add_argument("--lr", type=float, default=2e-3)
    t.add_argument("--wd", type=float, default=0.1)
    t.add_argument("--seed", type=int, default=0)
    t.add_argument("--train-end", type=float, default=0.8)
    t.add_argument("--eval-every", type=int, default=500)
    t.add_argument("--patience", type=int, default=4)
    t.add_argument("--ckpt-every", type=int, default=500)
    t.set_defaults(func=train)
    return p


def main(argv=None):
    args = parser().parse_args(argv)
    if args.command == "train":
        if not (0.5 <= args.train_end < 0.9):
            raise ValueError("train-end must be >= 0.5 and < 0.9 to preserve held-out validation and test splits")
        if min(args.d, args.layers, args.heads, args.ff, args.ctx, args.steps, args.batch, args.eval_every, args.patience, args.ckpt_every) <= 0:
            raise ValueError("model and training dimensions must be positive")
        if args.d % args.heads:
            raise ValueError("d must be divisible by heads")
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
