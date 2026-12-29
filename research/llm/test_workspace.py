#!/usr/bin/env python3
"""Contract tests for the local MiM training workspace."""
import hashlib
import importlib.util
import json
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


if __name__ == "__main__":
    unittest.main()
