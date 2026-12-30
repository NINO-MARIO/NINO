import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from research.llm.systemone_adapter import (
    MODEL_ID,
    _write_json_yaml,
    digest_tree,
    validate_run_id,
    verify_base_manifest,
)


class SystemOneAdapterTests(unittest.TestCase):
    def test_run_id_rejects_path_traversal(self):
        with self.assertRaises(ValueError):
            validate_run_id("../escape")
        self.assertEqual(validate_run_id("mim-run-01"), "mim-run-01")

    def test_weight_tree_hash_is_deterministic_and_scoped(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "a.safetensors").write_bytes(b"weights-a")
            (root / "notes.txt").write_text("ignored", encoding="utf-8")
            first = digest_tree(root, {".safetensors"})
            second = digest_tree(root, {".safetensors"})
            self.assertEqual(first, second)
            (root / "a.safetensors").write_bytes(b"weights-b")
            self.assertNotEqual(first, digest_tree(root, {".safetensors"}))

    def test_base_manifest_pins_model_revision_and_weight_hash(self):
        revision = "a" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "model.safetensors").write_bytes(b"pinned weights")
            digest = digest_tree(root, {".safetensors"})
            manifest = {"model_id": MODEL_ID, "revision": revision, "weights_sha256": digest}
            (root / "mim-base-manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            self.assertEqual(verify_base_manifest(root, revision)["weights_sha256"], digest)
            with self.assertRaises(ValueError):
                verify_base_manifest(root, "b" * 40)

    def test_base_manifest_detects_changed_weights(self):
        revision = "c" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "model.safetensors").write_bytes(b"before")
            digest = digest_tree(root, {".safetensors"})
            (root / "mim-base-manifest.json").write_text(json.dumps({
                "model_id": MODEL_ID, "revision": revision, "weights_sha256": digest
            }), encoding="utf-8")
            (root / "model.safetensors").write_bytes(b"after")
            with self.assertRaisesRegex(ValueError, "weights changed"):
                verify_base_manifest(root, revision)

    def test_json_config_is_valid_yaml_subset(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "config.yaml"
            _write_json_yaml(path, {"max_steps": 5, "data": {"train_globs": ["data/a.train.jsonl"]}})
            parsed = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(parsed["max_steps"], 5)


if __name__ == "__main__":
    unittest.main()
