#!/usr/bin/env python3
"""Contract tests for the local MiM training workspace."""
import hashlib
import importlib.util
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock

MODULE = Path(__file__).with_name("workspace.py")
SPEC = importlib.util.spec_from_file_location("mim_training_workspace", MODULE)
WORKSPACE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(WORKSPACE)


class WorkspaceTests(unittest.TestCase):
    def test_prepare_freezes_normalized_corpus_without_source_filename(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "input.txt"
            source.write_bytes(("ภาษาไทย\r\n" * 100).encode("utf-8"))
            args = type("Args", (), {"name": "thai-v1", "input": str(source), "root": str(root / "out"), "license": "creator-owned", "provenance": "Creator-provided local corpus"})()
            self.assertEqual(WORKSPACE.prepare(args), 0)
            manifest = json.loads((root / "out/datasets/thai-v1/manifest.json").read_text(encoding="utf-8"))
            corpus = (root / "out/datasets/thai-v1/corpus.txt").read_bytes()
            self.assertEqual(hashlib.sha256(corpus).hexdigest(), manifest["sha256"])
            self.assertNotIn("input.txt", json.dumps(manifest))
            self.assertIn(b"\n", corpus)
            with self.assertRaises(FileExistsError):
                WORKSPACE.prepare(args)

    def test_prepare_rejects_short_or_invalid_utf8(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "short.txt"
            source.write_text("tiny", encoding="utf-8")
            args = type("Args", (), {"name": "dataset-v1", "input": str(source), "root": str(root / "out"), "license": "creator-owned", "provenance": "Test fixture"})()
            with self.assertRaises(ValueError):
                WORKSPACE.prepare(args)
            source.write_bytes(b"\xff")
            with self.assertRaises(ValueError):
                WORKSPACE.prepare(args)

    def test_train_refuses_dataset_checksum_drift(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = root / "datasets/ds-v1"
            dataset.mkdir(parents=True)
            (dataset / "corpus.txt").write_text("original", encoding="utf-8")
            (dataset / "manifest.json").write_text(json.dumps({"sha256": "wrong"}), encoding="utf-8")
            args = type("Args", (), {
                "dataset": "ds-v1", "run_id": "run-v1", "root": str(root),
                "d": 16, "layers": 1, "heads": 2, "ff": 32, "ctx": 8, "steps": 10,
                "batch": 2, "lr": 0.001, "wd": 0.1, "seed": 0, "train_end": 0.8,
                "eval_every": 2, "patience": 2, "ckpt_every": 2, "resume": False
            })()
            with self.assertRaises(ValueError):
                WORKSPACE.train(args)

    def test_train_runs_real_trainer_and_records_exit_state(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = root / "datasets/ds-v1"
            dataset.mkdir(parents=True)
            corpus = b"Thai corpus " * 100
            (dataset / "corpus.txt").write_bytes(corpus)
            (dataset / "manifest.json").write_text(json.dumps({"sha256": hashlib.sha256(corpus).hexdigest()}), encoding="utf-8")
            args = type("Args", (), {
                "dataset": "ds-v1", "run_id": "run-v1", "root": str(root),
                "d": 16, "layers": 1, "heads": 2, "ff": 32, "ctx": 8, "steps": 10,
                "batch": 2, "lr": 0.001, "wd": 0.1, "seed": 0, "train_end": 0.8,
                "eval_every": 2, "patience": 2, "ckpt_every": 2, "resume": False
            })()
            with patch.object(WORKSPACE.subprocess, "run", return_value=Mock(returncode=0)) as run:
                self.assertEqual(WORKSPACE.train(args), 0)
                env = run.call_args.kwargs["env"]
                self.assertEqual(env["NINO_CORPUS_FROZEN"], str(dataset / "corpus.txt"))
            state = json.loads((root / "runs/run-v1/run.json").read_text(encoding="utf-8"))
            self.assertEqual(state["status"], "completed")
            self.assertEqual(state["exit_code"], 0)
            self.assertIn("training.log", state["outputs"])


    def test_prepare_dialogue_creates_deterministic_private_safe_splits(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "dialogues.jsonl"
            rows = []
            for index in range(10):
                rows.append(json.dumps({
                    "messages": [
                        {"role": "user", "content": "คำถามทดสอบ %d" % index},
                        {"role": "assistant", "content": "คำตอบทดสอบ %d" % index}
                    ],
                    "metadata": {"source_type": "creator_authored"}
                }, ensure_ascii=False))
            source.write_text("\n".join(rows) + "\n", encoding="utf-8")
            args = type("Args", (), {
                "name": "dialogue-v1", "input": str(source), "root": str(root / "out"),
                "license": "creator-owned", "provenance": "Synthetic test fixtures",
                "exclude_private_data": True
            })()
            self.assertEqual(WORKSPACE.prepare_dialogue(args), 0)
            dataset = root / "out/datasets/dialogue-v1"
            manifest = json.loads((dataset / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["unique_examples"], 10)
            self.assertEqual(sum(x["examples"] for x in manifest["splits"].values()), 10)
            self.assertNotIn("dialogues.jsonl", json.dumps(manifest))
            first_hashes = {name: spec["sha256"] for name, spec in manifest["splits"].items()}
            with self.assertRaises(FileExistsError):
                WORKSPACE.prepare_dialogue(args)
            self.assertEqual(first_hashes, {name: spec["sha256"] for name, spec in manifest["splits"].items()})

    def test_prepare_dialogue_requires_explicit_source_type(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "dialogues.jsonl"
            rows = []
            for index in range(10):
                rows.append(json.dumps({
                    "messages": [
                        {"role": "user", "content": "Question %d" % index},
                        {"role": "assistant", "content": "Answer %d" % index}
                    ]
                }))
            source.write_text("\n".join(rows) + "\n", encoding="utf-8")
            args = type("Args", (), {
                "name": "unattributed-v1", "input": str(source), "root": str(root / "out"),
                "license": "creator-owned", "provenance": "Unattributed examples",
                "exclude_private_data": True
            })()
            with self.assertRaisesRegex(ValueError, "unsupported source_type"):
                WORKSPACE.prepare_dialogue(args)
            self.assertFalse((root / "out/datasets/unattributed-v1").exists())

    def test_prepare_dialogue_requires_approved_teacher_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "teacher-dialogues.jsonl"
            rows = []
            for index in range(10):
                rows.append(json.dumps({
                    "messages": [
                        {"role": "user", "content": "Teacher prompt %d" % index},
                        {"role": "assistant", "content": "Verified answer %d" % index}
                    ],
                    "metadata": {
                        "source_type": "teacher_synthetic",
                        "teacher_provider": "OpenAI",
                        "teacher_model": "GPT-6",
                        "prompt_template_version": "mim-teacher-v1",
                        "generated_at": "2026-12-30T00:00:00Z",
                        "rubric_version": "mim-constitution-v1",
                        "validation_status": "approved",
                        "validation_method": "human_review",
                        "trace_kind": "public_work_trace"
                    }
                }, ensure_ascii=False))
            source.write_text("\n".join(rows) + "\n", encoding="utf-8")
            args = type("Args", (), {
                "name": "teacher-v1", "input": str(source), "root": str(root / "out"),
                "license": "creator-owned", "provenance": "Creator-reviewed teacher demonstrations",
                "exclude_private_data": True
            })()
            self.assertEqual(WORKSPACE.prepare_dialogue(args), 0)
            manifest = json.loads((root / "out/datasets/teacher-v1/manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["source_types"]["teacher_synthetic"], 10)
            provenance_path = root / "out/datasets/teacher-v1/provenance.jsonl"
            provenance_raw = provenance_path.read_bytes()
            self.assertEqual(hashlib.sha256(provenance_raw).hexdigest(), manifest["provenance"]["sha256"])
            provenance = [json.loads(line) for line in provenance_raw.decode("utf-8").splitlines()]
            self.assertEqual(len(provenance), 10)
            self.assertEqual(provenance[0]["teacher_model"], "GPT-6")
            self.assertEqual(provenance[0]["validation_status"], "approved")
            self.assertNotIn("Teacher prompt", json.dumps(manifest) + json.dumps(provenance))

    def test_prepare_dialogue_rejects_unapproved_teacher_and_private_reasoning_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "teacher-dialogues.jsonl"
            rows = []
            for index in range(10):
                rows.append(json.dumps({
                    "messages": [
                        {"role": "user", "content": "Question %d" % index},
                        {"role": "assistant", "content": "Answer %d" % index}
                    ],
                    "metadata": {
                        "source_type": "teacher_synthetic",
                        "teacher_provider": "OpenAI",
                        "teacher_model": "GPT-6",
                        "prompt_template_version": "mim-teacher-v1",
                        "generated_at": "2026-12-30T00:00:00Z",
                        "rubric_version": "mim-constitution-v1",
                        "validation_status": "needs_review",
                        "validation_method": "human_review",
                        "private_cot": "must never be stored"
                    }
                }, ensure_ascii=False))
            source.write_text("\n".join(rows) + "\n", encoding="utf-8")
            args = type("Args", (), {
                "name": "teacher-v1", "input": str(source), "root": str(root / "out"),
                "license": "creator-owned", "provenance": "Unreviewed teacher data",
                "exclude_private_data": True
            })()
            with self.assertRaisesRegex(ValueError, "private or hidden chain-of-thought"):
                WORKSPACE.prepare_dialogue(args)
            self.assertFalse((root / "out/datasets/teacher-v1").exists())

    def test_prepare_dialogue_requires_private_data_exclusion_attestation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "dialogues.jsonl"
            source.write_text("", encoding="utf-8")
            args = type("Args", (), {
                "name": "dialogue-v1", "input": str(source), "root": str(root / "out"),
                "license": "creator-owned", "provenance": "Test fixture",
                "exclude_private_data": False
            })()
            with self.assertRaisesRegex(ValueError, "private memory"):
                WORKSPACE.prepare_dialogue(args)

    def test_train_dialogue_verifies_provenance_sidecar_and_split_binding(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "dialogues.jsonl"
            rows = []
            for index in range(10):
                rows.append(json.dumps({
                    "messages": [
                        {"role": "user", "content": "Question %d" % index},
                        {"role": "assistant", "content": "Answer %d" % index}
                    ],
                    "metadata": {"source_type": "creator_authored"}
                }))
            source.write_text("\n".join(rows) + "\n", encoding="utf-8")
            prepare_args = type("Args", (), {
                "name": "dialogue-v1", "input": str(source), "root": str(root / "out"),
                "license": "creator-owned", "provenance": "Test fixture",
                "exclude_private_data": True
            })()
            self.assertEqual(WORKSPACE.prepare_dialogue(prepare_args), 0)
            dataset = root / "out/datasets/dialogue-v1"
            provenance_path = dataset / "provenance.jsonl"
            original = provenance_path.read_bytes()
            provenance_path.write_bytes(original + b"tampered\n")
            train_args = type("Args", (), {
                "dataset": "dialogue-v1", "run_id": "sft-v1", "root": str(root / "out"),
                "revision": "a" * 40, "model": "google/gemma-3-270m-it",
                "max_length": 1024, "epochs": 1, "batch": 1, "grad_accum": 1,
                "lr": 0.0002, "seed": 42
            })()
            with self.assertRaisesRegex(ValueError, "provenance checksum mismatch"):
                WORKSPACE.train_dialogue(train_args)
            self.assertFalse((root / "out/runs/sft-v1").exists())

            provenance_path.write_bytes(original)
            manifest_path = dataset / "manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            provenance_rows = [json.loads(line) for line in original.decode("utf-8").splitlines()]
            provenance_rows[0]["example_sha256"] = "f" * 64
            rebound = "".join(json.dumps(row, sort_keys=True, separators=(",", ":")) + "\n" for row in provenance_rows).encode("utf-8")
            provenance_path.write_bytes(rebound)
            manifest["provenance"]["sha256"] = hashlib.sha256(rebound).hexdigest()
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "does not match the exact"):
                WORKSPACE.train_dialogue(train_args)
            self.assertFalse((root / "out/runs/sft-v1").exists())

    def test_train_dialogue_refuses_split_checksum_drift_before_loading_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = root / "datasets/dialogue-v1"
            dataset.mkdir(parents=True)
            (dataset / "train.jsonl").write_text("{}\n", encoding="utf-8")
            (dataset / "manifest.json").write_text(json.dumps({
                "schema": "nino-mim-dialogue-dataset-v1",
                "dataset_id": "dialogue-v1",
                "source_license": "creator-owned",
                "source_provenance": "Synthetic checksum regression fixture",
                "private_data_policy": "local-only; private memory, chat transcripts, credentials, device identifiers, and personal files are excluded",
                "splits": {"train": {"file": "train.jsonl", "sha256": "wrong", "examples": 1}}
            }), encoding="utf-8")
            args = type("Args", (), {
                "dataset": "dialogue-v1", "run_id": "sft-v1", "root": str(root),
                "revision": "a" * 40, "model": "google/gemma-3-270m-it",
                "max_length": 1024, "epochs": 1, "batch": 1, "grad_accum": 1,
                "lr": 0.0002, "seed": 42
            })()
            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                WORKSPACE.train_dialogue(args)


    def test_train_dialogue_rejects_tampered_private_data_policy(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = root / "datasets/dialogue-v1"
            dataset.mkdir(parents=True)
            (dataset / "manifest.json").write_text(json.dumps({
                "schema": "nino-mim-dialogue-dataset-v1",
                "dataset_id": "dialogue-v1",
                "source_license": "creator-owned",
                "source_provenance": "Synthetic test fixture",
                "private_data_policy": "not-attested",
                "splits": {}
            }), encoding="utf-8")
            args = type("Args", (), {
                "dataset": "dialogue-v1", "run_id": "sft-v1", "root": str(root),
                "revision": "a" * 40, "model": "google/gemma-3-270m-it",
                "max_length": 1024, "epochs": 1, "batch": 1, "grad_accum": 1,
                "lr": 0.0002, "seed": 42
            })()
            with self.assertRaisesRegex(ValueError, "private-data exclusion policy"):
                WORKSPACE.train_dialogue(args)
            self.assertFalse((root / "runs/sft-v1").exists())

    def test_export_dialogue_refuses_incomplete_run_before_toolchain_access(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            run_dir = root / "runs/sft-v1"
            run_dir.mkdir(parents=True)
            (run_dir / "run.json").write_text(json.dumps({
                "schema": "nino-mim-sft-run-v1", "status": "running"
            }), encoding="utf-8")
            args = type("Args", (), {
                "root": str(root), "run_id": "sft-v1", "export_id": "gguf-v1",
                "llama_cpp": str(root / "missing"), "llama_cpp_revision": "bad",
                "llama_quantize": str(root / "missing-quantizer"), "quant_type": "Q4_K_M",
                "max_shard_size": "2GB"
            })()
            with self.assertRaisesRegex(ValueError, "completed LoRA"):
                WORKSPACE.export_dialogue(args)

    def test_llama_cpp_export_requires_exact_clean_pinned_checkout(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "llama.cpp"
            root.mkdir()
            (root / "convert_hf_to_gguf.py").write_text("# pinned converter fixture\n", encoding="utf-8")
            quantizer = root / "build" / "bin" / "llama-quantize"
            quantizer.parent.mkdir(parents=True)
            quantizer.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            quantizer.chmod(0o755)
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            subprocess.run(["git", "-C", str(root), "config", "user.email", "test@example.invalid"], check=True)
            subprocess.run(["git", "-C", str(root), "config", "user.name", "MiM test"], check=True)
            subprocess.run(["git", "-C", str(root), "add", "."], check=True)
            subprocess.run(["git", "-C", str(root), "commit", "-qm", "fixture"], check=True)
            revision = subprocess.run(
                ["git", "-C", str(root), "rev-parse", "HEAD"],
                check=True, capture_output=True, text=True
            ).stdout.strip()
            args = type("Args", (), {
                "llama_cpp": str(root), "llama_cpp_revision": revision,
                "llama_quantize": str(quantizer)
            })()
            resolved, converter, binary = WORKSPACE.validate_llama_cpp_checkout(args)
            self.assertEqual(resolved, root.resolve())
            self.assertEqual(converter, root / "convert_hf_to_gguf.py")
            self.assertEqual(binary, quantizer.resolve())
            (root / "untracked.txt").write_text("dirty", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "clean"):
                WORKSPACE.validate_llama_cpp_checkout(args)


    def test_trainable_state_digest_proves_parameter_changes(self):
        class FakeArray:
            def __init__(self, raw):
                self.raw = raw
                self.size = len(raw)
            def tobytes(self, order="C"):
                return self.raw

        class FakeTensor:
            shape = (4,)
            dtype = "uint8"
            requires_grad = True
            def __init__(self, raw):
                self.raw = raw
            def detach(self):
                return self
            def cpu(self):
                return self
            def contiguous(self):
                return self
            def numpy(self):
                return FakeArray(self.raw)

        class FakeModel:
            def __init__(self, raw):
                self.parameter = FakeTensor(raw)
            def named_parameters(self):
                return [("adapter.lora_B", self.parameter)]

        before, count_before = WORKSPACE.trainable_state_digest(FakeModel(b"zero"))
        after, count_after = WORKSPACE.trainable_state_digest(FakeModel(b"tuned"))
        self.assertEqual(count_before, 4)
        self.assertEqual(count_after, count_before)
        self.assertNotEqual(before, after)

    def test_trainable_state_digest_rejects_models_without_trainable_parameters(self):
        class FrozenParameter:
            requires_grad = False
        class FrozenModel:
            def named_parameters(self):
                return [("base.weight", FrozenParameter())]
        with self.assertRaisesRegex(ValueError, "no trainable parameters"):
            WORKSPACE.trainable_state_digest(FrozenModel())


if __name__ == "__main__":
    unittest.main()
