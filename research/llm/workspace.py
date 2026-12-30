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



def read_dialogue_split(path, expected_sha):
    raw = path.read_bytes()
    if digest(raw) != expected_sha:
        raise ValueError("dialogue split checksum mismatch; refusing to train")
    rows = []
    for line_no, line in enumerate(raw.decode("utf-8").splitlines(), 1):
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError("invalid JSONL at line %d" % line_no) from exc
        rows.append(row)
    return rows


def prepare_dialogue(args):
    name = checked_name(args.name, "dialogue dataset name")
    license_name = str(args.license).strip()
    provenance = str(args.provenance).strip()
    if not license_name or len(license_name) > 120 or not provenance or len(provenance) > 500:
        raise ValueError("license and provenance are required and must stay within their length limits")
    if not args.exclude_private_data:
        raise ValueError("explicitly confirm that private memory, chat transcripts, credentials, and personal files are excluded")
    source = Path(args.input).expanduser().resolve(strict=True)
    if not source.is_file():
        raise ValueError("dialogue input must be a regular file")
    try:
        source_text = source.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("dialogue dataset must be UTF-8 JSONL") from exc
    rows = []
    seen = {}
    for line_no, line in enumerate(source_text.splitlines(), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError("invalid JSONL at line %d" % line_no) from exc
        messages = row.get("messages") if isinstance(row, dict) else None
        if not isinstance(messages, list) or len(messages) < 2 or len(messages) > 32:
            raise ValueError("line %d must contain 2 to 32 messages" % line_no)
        metadata = row.get("metadata", {})
        if not isinstance(metadata, dict):
            raise ValueError("line %d metadata must be an object" % line_no)
        forbidden_metadata = {"chain_of_thought", "private_cot", "internal_reasoning", "hidden_thoughts"}
        if forbidden_metadata.intersection(metadata):
            raise ValueError("line %d must not include private or hidden chain-of-thought fields" % line_no)
        allowed_metadata = {
            "source_type", "teacher_provider", "teacher_model", "prompt_template_version",
            "generated_at", "rubric_version", "validation_status", "validation_method",
            "trace_kind", "source_reference"
        }
        if set(metadata) - allowed_metadata:
            raise ValueError("line %d contains unsupported provenance metadata fields" % line_no)
        source_type = metadata.get("source_type")
        if source_type not in ("teacher_synthetic", "creator_authored", "licensed_public", "verified_task"):
            raise ValueError("line %d has an unsupported source_type" % line_no)
        safe_metadata = {"source_type": source_type}
        for field in ("teacher_provider", "teacher_model", "prompt_template_version", "rubric_version", "source_reference"):
            value = metadata.get(field)
            if value is not None:
                if not isinstance(value, str) or not value.strip() or len(value) > 200:
                    raise ValueError("line %d has invalid %s provenance" % (line_no, field))
                safe_metadata[field] = value.strip()
        trace_kind = metadata.get("trace_kind", "none")
        if trace_kind not in ("none", "public_work_trace"):
            raise ValueError("line %d trace_kind must be none or public_work_trace" % line_no)
        safe_metadata["trace_kind"] = trace_kind
        if source_type == "teacher_synthetic":
            required_teacher_fields = ("teacher_provider", "teacher_model", "prompt_template_version", "generated_at", "rubric_version")
            if any(not safe_metadata.get(field) for field in required_teacher_fields if field != "generated_at") or not metadata.get("generated_at"):
                raise ValueError("line %d teacher examples require provider, model, prompt version, generation time, and rubric version" % line_no)
            generated_at = metadata.get("generated_at")
            if not isinstance(generated_at, str) or len(generated_at) > 64:
                raise ValueError("line %d has invalid teacher generation timestamp" % line_no)
            try:
                parsed_at = datetime.fromisoformat(generated_at.replace("Z", "+00:00"))
            except ValueError as exc:
                raise ValueError("line %d has invalid teacher generation timestamp" % line_no) from exc
            if parsed_at.tzinfo is None:
                raise ValueError("line %d teacher generation timestamp must include a timezone" % line_no)
            if metadata.get("validation_status") != "approved":
                raise ValueError("line %d teacher examples must be independently approved before training" % line_no)
            validation_method = metadata.get("validation_method")
            if validation_method not in ("human_review", "deterministic_check", "independent_model_review"):
                raise ValueError("line %d teacher examples require an approved validation method" % line_no)
            safe_metadata.update({
                "generated_at": parsed_at.isoformat(),
                "validation_status": "approved",
                "validation_method": validation_method
            })
        elif metadata.get("validation_status") or metadata.get("validation_method"):
            if metadata.get("validation_status") != "approved" or metadata.get("validation_method") not in ("human_review", "deterministic_check", "independent_model_review"):
                raise ValueError("line %d supplied validation metadata is not approved" % line_no)
            safe_metadata["validation_status"] = "approved"
            safe_metadata["validation_method"] = metadata["validation_method"]
        normalized = []
        expected_role = "user"
        for index, message in enumerate(messages):
            if not isinstance(message, dict) or message.get("role") not in ("system", "user", "assistant"):
                raise ValueError("line %d contains an unsupported message role" % line_no)
            role = message["role"]
            text_value = message.get("content")
            if not isinstance(text_value, str) or not text_value.strip() or len(text_value) > 8192:
                raise ValueError("line %d contains empty or oversized message content" % line_no)
            if index == 0 and role == "system":
                normalized.append({"role": role, "content": text_value.strip()})
                continue
            if role != expected_role:
                raise ValueError("line %d must alternate user and assistant turns" % line_no)
            normalized.append({"role": role, "content": text_value.strip()})
            expected_role = "assistant" if role == "user" else "user"
        if normalized[-1]["role"] != "assistant" or not any(x["role"] == "user" for x in normalized):
            raise ValueError("line %d must end with an assistant response" % line_no)
        canonical = json.dumps({"messages": normalized}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        key = digest(canonical.encode("utf-8"))
        if key in seen:
            existing = rows[seen[key]][2]
            existing.setdefault("duplicate_sources", []).append(safe_metadata)
        else:
            safe_metadata["duplicate_sources"] = []
            seen[key] = len(rows)
            rows.append((key, canonical, safe_metadata))
    if len(rows) < 10:
        raise ValueError("at least 10 unique dialogue examples are required for train/validation/test splits")
    rows.sort(key=lambda item: item[0])
    train_end = max(1, int(len(rows) * 0.8))
    validation_end = max(train_end + 1, int(len(rows) * 0.9))
    validation_end = min(validation_end, len(rows) - 1)
    splits = {
        "train": rows[:train_end],
        "validation": rows[train_end:validation_end],
        "test": rows[validation_end:]
    }
    root = Path(args.root).expanduser().resolve()
    target = root / "datasets" / name
    if target.exists():
        raise FileExistsError("dataset versions are immutable; choose a new version name")
    target.mkdir(parents=True, exist_ok=False)
    files = {}
    for split_name, split_rows in splits.items():
        payload = "".join(row + "\n" for _, row, _ in split_rows).encode("utf-8")
        (target / (split_name + ".jsonl")).write_bytes(payload)
        files[split_name] = {"file": split_name + ".jsonl", "sha256": digest(payload), "examples": len(split_rows)}
    provenance_payload = "".join(
        json.dumps({"example_sha256": key, **metadata}, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n"
        for key, _, metadata in rows
    ).encode("utf-8")
    (target / "provenance.jsonl").write_bytes(provenance_payload)
    manifest = {
        "schema": "nino-mim-dialogue-dataset-v1",
        "dataset_id": name,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "format": "chat-messages-jsonl",
        "source_license": license_name,
        "source_provenance": provenance,
        "source_filename_recorded": False,
        "source_sha256": digest(source_text.encode("utf-8")),
        "unique_examples": len(rows),
        "source_types": {
            source_type: sum(
                (1 if meta.get("source_type") == source_type else 0) +
                sum(1 for duplicate in meta.get("duplicate_sources", []) if duplicate.get("source_type") == source_type)
                for _, _, meta in rows
            )
            for source_type in ("teacher_synthetic", "creator_authored", "licensed_public", "verified_task")
        },
        "provenance": {
            "file": "provenance.jsonl",
            "sha256": digest(provenance_payload),
            "records": len(rows)
        },
        "splits": files,
        "split_method": "deterministic SHA-256 order; 80/10/10",
        "private_data_policy": "local-only; private memory, chat transcripts, credentials, device identifiers, and personal files are excluded",
        "training_policy": "only assistant response tokens are optimized; user and system prompt tokens are masked"
    }
    write_json(target / "manifest.json", manifest)
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 0


def validate_dialogue_provenance(dataset_dir, manifest, splits):
    spec = manifest.get("provenance") or {}
    if spec.get("file") != "provenance.jsonl":
        raise ValueError("dialogue provenance sidecar is missing or has an invalid path")
    path = dataset_dir / "provenance.jsonl"
    raw = path.read_bytes()
    if digest(raw) != spec.get("sha256"):
        raise ValueError("dialogue provenance checksum mismatch; refusing to train")
    rows = []
    by_hash = {}
    allowed_sources = ("teacher_synthetic", "creator_authored", "licensed_public", "verified_task")
    allowed_methods = ("human_review", "deterministic_check", "independent_model_review")
    forbidden = {"chain_of_thought", "private_cot", "internal_reasoning", "hidden_thoughts"}
    for line_no, line in enumerate(raw.decode("utf-8").splitlines(), 1):
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError("invalid provenance JSONL at line %d" % line_no) from exc
        if not isinstance(item, dict) or forbidden.intersection(item):
            raise ValueError("provenance line %d is invalid or contains private reasoning fields" % line_no)
        key = item.get("example_sha256")
        source_type = item.get("source_type")
        if not isinstance(key, str) or not re.fullmatch(r"[0-9a-f]{64}", key) or key in by_hash:
            raise ValueError("provenance line %d has a missing, invalid, or duplicate example hash" % line_no)
        if source_type not in allowed_sources:
            raise ValueError("provenance line %d has no explicit supported source type" % line_no)
        if source_type == "teacher_synthetic":
            required = ("teacher_provider", "teacher_model", "prompt_template_version", "generated_at", "rubric_version")
            if any(not isinstance(item.get(field), str) or not item[field].strip() for field in required):
                raise ValueError("teacher provenance line %d is incomplete" % line_no)
            try:
                generated_at = datetime.fromisoformat(item["generated_at"].replace("Z", "+00:00"))
            except ValueError as exc:
                raise ValueError("teacher provenance line %d has an invalid timestamp" % line_no) from exc
            if generated_at.tzinfo is None or item.get("validation_status") != "approved" or item.get("validation_method") not in allowed_methods:
                raise ValueError("teacher provenance line %d is not approved" % line_no)
        duplicate_sources = item.get("duplicate_sources", [])
        if not isinstance(duplicate_sources, list):
            raise ValueError("provenance line %d has invalid duplicate source metadata" % line_no)
        for duplicate in duplicate_sources:
            if not isinstance(duplicate, dict) or forbidden.intersection(duplicate) or duplicate.get("source_type") not in allowed_sources:
                raise ValueError("provenance line %d contains invalid duplicate source metadata" % line_no)
            if duplicate.get("source_type") == "teacher_synthetic" and (
                duplicate.get("validation_status") != "approved" or duplicate.get("validation_method") not in allowed_methods
            ):
                raise ValueError("duplicate teacher provenance line %d is not approved" % line_no)
        by_hash[key] = item
        rows.append(item)
    if len(rows) != spec.get("records"):
        raise ValueError("dialogue provenance record count mismatch")
    split_hashes = set()
    for split_name, examples in splits.items():
        for example in examples:
            if not isinstance(example, dict) or not isinstance(example.get("messages"), list):
                raise ValueError("dialogue %s split contains an invalid example" % split_name)
            canonical = json.dumps({"messages": example["messages"]}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            split_hashes.add(digest(canonical.encode("utf-8")))
    if split_hashes != set(by_hash):
        raise ValueError("dialogue provenance does not match the exact train/validation/test examples")
    return digest(raw)

def trainable_state_digest(model):
    """Fingerprint all trainable parameters to prove that fine-tuning changed adapter weights."""
    hasher = hashlib.sha256()
    parameter_count = 0
    for name, parameter in model.named_parameters():
        if not getattr(parameter, "requires_grad", False):
            continue
        tensor = parameter.detach().cpu().contiguous()
        # PyTorch does not expose bfloat16 tensors through Tensor.numpy().
        # Conversion to float32 is exact for every bfloat16 value.
        array = tensor.float().numpy() if str(tensor.dtype) == "torch.bfloat16" else tensor.numpy()
        metadata = json.dumps({
            "name": name,
            "shape": list(tensor.shape),
            "dtype": str(tensor.dtype)
        }, sort_keys=True, separators=(",", ":")).encode("utf-8")
        hasher.update(len(metadata).to_bytes(4, "big"))
        hasher.update(metadata)
        raw = array.tobytes(order="C")
        hasher.update(len(raw).to_bytes(8, "big"))
        hasher.update(raw)
        parameter_count += int(array.size)
    if parameter_count <= 0:
        raise ValueError("fine-tuning model has no trainable parameters")
    return hasher.hexdigest(), parameter_count


def train_dialogue(args):
    dataset_id = checked_name(args.dataset, "dialogue dataset id")
    run_id = checked_name(args.run_id, "fine-tuning run id")
    if not re.fullmatch(r"[0-9a-f]{40}", args.revision):
        raise ValueError("model revision must be a full 40-character commit SHA")
    root = Path(args.root).expanduser().resolve()
    dataset_dir = root / "datasets" / dataset_id
    manifest = read_json(dataset_dir / "manifest.json")
    if manifest.get("schema") != "nino-mim-dialogue-dataset-v1" or manifest.get("dataset_id") != dataset_id:
        raise ValueError("dataset is not a prepared dialogue dataset")
    if not str(manifest.get("source_license") or "").strip() or not str(manifest.get("source_provenance") or "").strip():
        raise ValueError("dialogue dataset license and provenance are required")
    if manifest.get("private_data_policy") != "local-only; private memory, chat transcripts, credentials, device identifiers, and personal files are excluded":
        raise ValueError("dialogue dataset private-data exclusion policy is missing or altered")
    splits = {}
    for split_name in ("train", "validation", "test"):
        spec = manifest.get("splits", {}).get(split_name) or {}
        if spec.get("file") != split_name + ".jsonl":
            raise ValueError("invalid dialogue split path")
        split_path = dataset_dir / (split_name + ".jsonl")
        splits[split_name] = read_dialogue_split(split_path, spec.get("sha256", ""))
        if len(splits[split_name]) != spec.get("examples") or not splits[split_name]:
            raise ValueError("dialogue split count mismatch or empty split")
    provenance_sha256 = validate_dialogue_provenance(dataset_dir, manifest, splits)
    run_dir = root / "runs" / run_id
    if run_dir.exists():
        raise FileExistsError("fine-tuning runs are immutable; choose a new run id")
    run_dir.mkdir(parents=True, exist_ok=False)
    run_state = {
        "schema": "nino-mim-sft-run-v1",
        "run_id": run_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "running",
        "dataset_id": dataset_id,
        "dataset_manifest_sha256": digest((dataset_dir / "manifest.json").read_bytes()),
        "provenance_sha256": provenance_sha256,
        "base_model": args.model,
        "base_revision": args.revision,
        "method": "LoRA supervised fine-tuning",
        "config": {"max_length": args.max_length, "epochs": args.epochs, "learning_rate": args.lr, "batch_size": args.batch, "gradient_accumulation": args.grad_accum, "seed": args.seed},
        "private_data_policy": manifest.get("private_data_policy"),
        "outputs": []
    }
    run_manifest = run_dir / "run.json"
    write_json(run_manifest, run_state)
    try:
        try:
            import torch
            from peft import LoraConfig, TaskType, get_peft_model
            from transformers import AutoModelForCausalLM, AutoTokenizer, DataCollatorForSeq2Seq, Trainer, TrainingArguments
        except ImportError as exc:
            raise RuntimeError("dialogue fine-tuning requires optional torch, transformers, accelerate, and peft packages") from exc
        if args.max_length < 128 or args.max_length > 8192 or args.epochs <= 0 or args.batch <= 0 or args.grad_accum <= 0 or args.lr <= 0:
            raise ValueError("invalid fine-tuning dimensions or optimizer settings")
        torch.manual_seed(args.seed)
        use_cuda = torch.cuda.is_available()
        dtype = torch.bfloat16 if use_cuda and torch.cuda.is_bf16_supported() else (torch.float16 if use_cuda else torch.float32)
        tokenizer = AutoTokenizer.from_pretrained(args.model, revision=args.revision)
        if not getattr(tokenizer, "chat_template", None):
            raise ValueError("base tokenizer has no chat template; refusing unsafe message serialization")
        if tokenizer.pad_token_id is None:
            tokenizer.pad_token = tokenizer.eos_token
        model = AutoModelForCausalLM.from_pretrained(args.model, revision=args.revision, torch_dtype=dtype, low_cpu_mem_usage=True)
        model.config.use_cache = False
        model.gradient_checkpointing_enable()
        if hasattr(model, "enable_input_require_grads"):
            model.enable_input_require_grads()
        lora = LoraConfig(task_type=TaskType.CAUSAL_LM, r=8, lora_alpha=16, lora_dropout=0.05, target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"], bias="none")
        model = get_peft_model(model, lora)

        class DialogueDataset(torch.utils.data.Dataset):
            def __init__(self, examples):
                self.items = []
                for example in examples:
                    messages = example["messages"]
                    full_ids = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=False)
                    prompt_ids = tokenizer.apply_chat_template(messages[:-1], tokenize=True, add_generation_prompt=True)
                    if full_ids[:len(prompt_ids)] != prompt_ids:
                        raise ValueError("tokenizer chat template does not preserve prompt prefix; refusing to train on user tokens")
                    if len(full_ids) > args.max_length or len(full_ids) <= len(prompt_ids):
                        raise ValueError("dialogue example exceeds max length or has no assistant target")
                    labels = [-100] * len(prompt_ids) + full_ids[len(prompt_ids):]
                    self.items.append({"input_ids": full_ids, "attention_mask": [1] * len(full_ids), "labels": labels})
            def __len__(self):
                return len(self.items)
            def __getitem__(self, index):
                return self.items[index]

        train_data = DialogueDataset(splits["train"])
        validation_data = DialogueDataset(splits["validation"])
        test_data = DialogueDataset(splits["test"])
        collator = DataCollatorForSeq2Seq(tokenizer=tokenizer, model=model, padding=True, label_pad_token_id=-100, pad_to_multiple_of=8 if use_cuda else None)
        training = TrainingArguments(
            output_dir=str(run_dir / "checkpoints"),
            num_train_epochs=args.epochs,
            per_device_train_batch_size=args.batch,
            per_device_eval_batch_size=args.batch,
            gradient_accumulation_steps=args.grad_accum,
            learning_rate=args.lr,
            weight_decay=0.01,
            warmup_ratio=0.03,
            lr_scheduler_type="cosine",
            eval_strategy="epoch",
            save_strategy="epoch",
            load_best_model_at_end=True,
            metric_for_best_model="eval_loss",
            greater_is_better=False,
            save_total_limit=2,
            logging_steps=10,
            report_to="none",
            seed=args.seed,
            data_seed=args.seed,
            fp16=bool(use_cuda and dtype == torch.float16),
            bf16=bool(use_cuda and dtype == torch.bfloat16),
            gradient_checkpointing=True,
            remove_unused_columns=False
        )
        trainer = Trainer(model=model, args=training, train_dataset=train_data, eval_dataset=validation_data, data_collator=collator, processing_class=tokenizer)
        initial_weight_sha256, trainable_parameters = trainable_state_digest(trainer.model)
        # LoRA starts with a zero-initialized B matrix, so this is the untouched base-model
        # baseline on the held-out split. It is measured before any optimizer step.
        baseline_test_metrics = trainer.evaluate(test_data, metric_key_prefix="baseline_test")
        train_result = trainer.train()
        if getattr(train_result, "global_step", 0) <= 0:
            raise RuntimeError("LoRA training completed without an optimizer step")
        trained_weight_sha256, trained_parameter_count = trainable_state_digest(trainer.model)
        if trained_parameter_count != trainable_parameters:
            raise RuntimeError("trainable parameter count changed during fine-tuning")
        if trained_weight_sha256 == initial_weight_sha256:
            raise RuntimeError("LoRA training completed without changing trainable adapter weights")
        validation_metrics = trainer.evaluate(validation_data, metric_key_prefix="validation")
        test_metrics = trainer.evaluate(test_data, metric_key_prefix="test")
        adapter_dir = run_dir / "adapter"
        trainer.model.save_pretrained(str(adapter_dir), safe_serialization=True)
        tokenizer.save_pretrained(str(adapter_dir))
        run_state["status"] = "completed"
        run_state["finished_at"] = datetime.now(timezone.utc).isoformat()
        run_state["metrics"] = {"base_model_held_out_test": baseline_test_metrics, "validation": validation_metrics, "fine_tuned_held_out_test": test_metrics}
        run_state["trainable_parameters"] = trainable_parameters
        run_state["weight_change_evidence"] = {
            "initial_trainable_sha256": initial_weight_sha256,
            "trained_trainable_sha256": trained_weight_sha256,
            "weights_changed": True,
            "optimizer_steps": int(train_result.global_step)
        }
        run_state["outputs"] = sorted(str(path.relative_to(run_dir)) for path in run_dir.rglob("*") if path.is_file())
        write_json(run_manifest, run_state)
        print(json.dumps({"run_id": run_id, "status": run_state["status"], "metrics": run_state["metrics"], "adapter": str(adapter_dir)}, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        run_state["status"] = "failed"
        run_state["error"] = (type(exc).__name__ + ": " + str(exc))[:500]
        run_state["finished_at"] = datetime.now(timezone.utc).isoformat()
        write_json(run_manifest, run_state)
        raise




def tree_digest(directory):
    root = Path(directory)
    records = []
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            raise ValueError("adapter directory contains a symlink")
        if path.is_file():
            relative = path.relative_to(root).as_posix().encode("utf-8")
            records.append(len(relative).to_bytes(4, "big") + relative + bytes.fromhex(digest(path.read_bytes())))
    return digest(b"".join(records))


def validate_llama_cpp_checkout(args):
    llama_input = Path(args.llama_cpp).expanduser()
    if llama_input.is_symlink():
        raise ValueError("llama.cpp checkout must not be a symlink")
    llama_root = llama_input.resolve(strict=True)
    if not llama_root.is_dir():
        raise ValueError("llama.cpp path must be a directory")
    converter = llama_root / "convert_hf_to_gguf.py"
    quantizer_input = Path(args.llama_quantize).expanduser()
    if quantizer_input.is_symlink():
        raise ValueError("llama-quantize must not be a symlink")
    quantizer = quantizer_input.resolve(strict=True)
    if converter.is_symlink() or not converter.is_file():
        raise ValueError("pinned llama.cpp checkout is missing convert_hf_to_gguf.py")
    if not quantizer.is_file() or not os.access(quantizer, os.X_OK):
        raise ValueError("llama-quantize must be a regular executable file")
    try:
        quantizer.relative_to(llama_root)
    except ValueError as exc:
        raise ValueError("llama-quantize must come from the pinned llama.cpp checkout") from exc
    if not re.fullmatch(r"[0-9a-f]{40}", args.llama_cpp_revision):
        raise ValueError("llama.cpp revision must be a full 40-character commit SHA")
    actual_revision = subprocess.run(
        ["git", "-C", str(llama_root), "rev-parse", "HEAD"],
        check=True, capture_output=True, text=True
    ).stdout.strip()
    if actual_revision != args.llama_cpp_revision:
        raise ValueError("llama.cpp checkout does not match the requested immutable revision")
    dirty = subprocess.run(
        ["git", "-C", str(llama_root), "status", "--porcelain", "--untracked-files=all"],
        check=True, capture_output=True, text=True
    ).stdout.strip()
    if dirty:
        raise ValueError("llama.cpp checkout must be clean before exporting a model")
    return llama_root, converter, quantizer


def export_dialogue(args):
    run_id = checked_name(args.run_id, "fine-tuning run id")
    export_id = checked_name(args.export_id, "model export id")
    run_dir = Path(args.root).expanduser().resolve() / "runs" / run_id
    run_manifest = read_json(run_dir / "run.json")
    if run_manifest.get("schema") != "nino-mim-sft-run-v1" or run_manifest.get("status") != "completed":
        raise ValueError("only a completed LoRA training run can be exported")
    base_model_id = run_manifest.get("base_model")
    base_revision = run_manifest.get("base_revision")
    if not isinstance(base_model_id, str) or not base_model_id.strip() or not re.fullmatch(r"[0-9a-f]{40}", str(base_revision or "")):
        raise ValueError("training run does not contain a pinned base model identity")
    adapter_dir = run_dir / "adapter"
    adapter_config_path = adapter_dir / "adapter_config.json"
    if not adapter_dir.is_dir() or not adapter_config_path.is_file():
        raise ValueError("completed training run is missing its saved LoRA adapter")
    adapter_config = read_json(adapter_config_path)
    if adapter_config.get("base_model_name_or_path") != base_model_id:
        raise ValueError("LoRA adapter base model does not match the training run")
    llama_root, converter, quantizer = validate_llama_cpp_checkout(args)
    quant_type = str(args.quant_type).upper()
    allowed_quant_types = {
        "Q2_K", "Q3_K_S", "Q3_K_M", "Q4_0", "Q4_K_S", "Q4_K_M",
        "Q5_K_S", "Q5_K_M", "Q6_K", "Q8_0", "IQ2_XXS", "IQ2_XS",
        "IQ3_XXS", "IQ3_S", "IQ4_NL", "IQ4_XS"
    }
    if quant_type not in allowed_quant_types:
        raise ValueError("unsupported GGUF quantization type")
    export_root = run_dir / "exports"
    export_dir = export_root / export_id
    if export_dir.exists():
        raise FileExistsError("model exports are immutable; choose a new export id")
    export_dir.mkdir(parents=True, exist_ok=False)
    merged_dir = export_dir / "merged-hf"
    fp16_path = export_dir / "model-f16.gguf"
    output_path = export_dir / ("mim-" + export_id + "-" + quant_type.lower() + ".gguf")
    export_manifest_path = export_dir / "export.json"
    state = {
        "schema": "nino-mim-gguf-export-v1",
        "export_id": export_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "running",
        "run_id": run_id,
        "base_model": base_model_id,
        "base_revision": base_revision,
        "adapter_sha256": tree_digest(adapter_dir),
        "llama_cpp_revision": args.llama_cpp_revision,
        "quantization": quant_type,
        "outputs": []
    }
    write_json(export_manifest_path, state)
    try:
        try:
            import torch
            from peft import PeftModel
            from transformers import AutoModelForCausalLM, AutoTokenizer
        except ImportError as exc:
            raise RuntimeError("GGUF export requires optional torch, transformers, and peft packages") from exc
        dtype = torch.float16 if torch.cuda.is_available() else torch.float32
        tokenizer = AutoTokenizer.from_pretrained(base_model_id, revision=base_revision)
        base_model = AutoModelForCausalLM.from_pretrained(
            base_model_id, revision=base_revision, torch_dtype=dtype, low_cpu_mem_usage=True
        )
        peft_model = PeftModel.from_pretrained(base_model, str(adapter_dir), is_trainable=False)
        merged_model = peft_model.merge_and_unload(safe_merge=True)
        merged_model.save_pretrained(str(merged_dir), safe_serialization=True, max_shard_size=args.max_shard_size)
        tokenizer.save_pretrained(str(merged_dir))
        subprocess.run(
            [sys.executable, str(converter), str(merged_dir), "--outfile", str(fp16_path), "--outtype", "f16"],
            check=True, cwd=str(llama_root)
        )
        if not fp16_path.is_file() or fp16_path.stat().st_size <= 0:
            raise RuntimeError("llama.cpp conversion did not produce a valid F16 GGUF")
        subprocess.run(
            [str(quantizer), str(fp16_path), str(output_path), quant_type],
            check=True, cwd=str(llama_root)
        )
        if not output_path.is_file() or output_path.stat().st_size <= 0:
            raise RuntimeError("llama-quantize did not produce a valid GGUF artifact")
        state["status"] = "exported_unverified"
        state["activation_eligible"] = False
        state["runtime_validation"] = "not_performed"
        state["finished_at"] = datetime.now(timezone.utc).isoformat()
        state["artifact"] = output_path.name
        state["artifact_bytes"] = output_path.stat().st_size
        state["artifact_sha256"] = digest(output_path.read_bytes())
        state["outputs"] = [output_path.name]
        write_json(export_manifest_path, state)
        import shutil
        shutil.rmtree(merged_dir, ignore_errors=True)
        fp16_path.unlink(missing_ok=True)
        print(json.dumps(state, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        state["status"] = "failed"
        state["error"] = (type(exc).__name__ + ": " + str(exc))[:500]
        state["finished_at"] = datetime.now(timezone.utc).isoformat()
        write_json(export_manifest_path, state)
        raise


def parser():
    p = argparse.ArgumentParser(description="MiM local research workspace: NumPy experiments and optional Gemma LoRA dialogue fine-tuning")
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
    pd = sub.add_parser("prepare-dialogue", help="freeze licensed chat-message JSONL into deterministic train/validation/test splits")
    pd.add_argument("--input", required=True)
    pd.add_argument("--name", required=True)
    pd.add_argument("--license", required=True)
    pd.add_argument("--provenance", required=True)
    pd.add_argument("--exclude-private-data", action="store_true", help="attest that private memory, chat transcripts, credentials, and personal files are excluded")
    pd.set_defaults(func=prepare_dialogue)
    td = sub.add_parser("train-dialogue", help="LoRA fine-tune a pinned instruction-tuned causal LLM; optional ML packages required")
    td.add_argument("--dataset", required=True)
    td.add_argument("--run-id", required=True)
    td.add_argument("--model", default="google/gemma-3-270m-it")
    td.add_argument("--revision", required=True, help="full 40-character immutable model commit SHA")
    td.add_argument("--max-length", type=int, default=1024)
    td.add_argument("--epochs", type=int, default=3)
    td.add_argument("--batch", type=int, default=1)
    td.add_argument("--grad-accum", type=int, default=8)
    td.add_argument("--lr", type=float, default=2e-4)
    td.add_argument("--seed", type=int, default=42)
    td.set_defaults(func=train_dialogue)
    ex = sub.add_parser("export-dialogue", help="merge a completed LoRA adapter and convert it to a pinned llama.cpp GGUF")
    ex.add_argument("--run-id", required=True)
    ex.add_argument("--export-id", required=True)
    ex.add_argument("--llama-cpp", required=True, help="clean local llama.cpp checkout")
    ex.add_argument("--llama-cpp-revision", required=True, help="full 40-character immutable llama.cpp commit SHA")
    ex.add_argument("--llama-quantize", required=True, help="llama-quantize binary inside that checkout")
    ex.add_argument("--quant-type", default="Q4_K_M")
    ex.add_argument("--max-shard-size", default="2GB")
    ex.set_defaults(func=export_dialogue)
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
