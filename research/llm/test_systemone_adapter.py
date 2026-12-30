import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import systemone_adapter as adapter


class SystemOneAdapterTests(unittest.TestCase):
    def test_upstream_revision_and_origin_are_pinned(self):
        self.assertEqual(len(adapter.UPSTREAM_COMMIT), 40)
        verified = adapter.verify_upstream_identity(adapter.UPSTREAM_COMMIT, adapter.UPSTREAM_URL)
        self.assertEqual(verified["revision"], adapter.UPSTREAM_COMMIT)
        with self.assertRaisesRegex(ValueError, "revision mismatch"):
            adapter.verify_upstream_identity("0" * 40, adapter.UPSTREAM_URL)
        with self.assertRaisesRegex(ValueError, "unexpected upstream origin"):
            adapter.verify_upstream_identity(adapter.UPSTREAM_COMMIT, "https://example.invalid/other.git")

    def test_calibration_staging_changes_only_upstream_split_marker(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "calibration.jsonl"
            target = root / "staged.jsonl"
            source.write_text(json.dumps({
                "id": "x", "source": "fixture", "lang": "th", "state": "test",
                "questions": {"q": {"type": "choice", "instructions": "เลือก", "criteria": {"YES": None, "NO": None}}},
                "labels": {"q": "YES"}, "split": "calibration",
                "meta": {"group_id": "a" * 64},
            }) + "\n", encoding="utf-8")
            digest = adapter.stage_calibration_records(source, target)
            staged = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(staged["split"], "train")
            self.assertEqual(len(digest), 64)
            self.assertEqual(staged["meta"]["group_id"], "a" * 64)

    def test_base_model_manifest_requires_pinned_revision_and_file_hashes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            model = root / "model"
            model.mkdir()
            (model / "config.json").write_text("{}", encoding="utf-8")
            (model / "model.safetensors").write_bytes(b"weights")
            provenance = root / "provenance.json"
            provenance.write_text(json.dumps({
                "repo_id": adapter.BASE_REPO_ID, "revision": "a" * 40,
                "license": "Apache-2.0",
                "files": {
                    "config.json": adapter.sha256_file(model / "config.json"),
                    "model.safetensors": adapter.sha256_file(model / "model.safetensors"),
                },
            }), encoding="utf-8")
            verified = adapter.verify_base_model(model, provenance)
            self.assertEqual(verified["revision"], "a" * 40)
            data = json.loads(provenance.read_text(encoding="utf-8"))
            data["revision"] = "main"
            provenance.write_text(json.dumps(data), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "full 40-character"):
                adapter.verify_base_model(model, provenance)

    def test_outputs_must_not_overlap_data_or_model_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "dataset"
            model = root / "model"
            output = data / "runs"
            data.mkdir()
            model.mkdir()
            with self.assertRaisesRegex(ValueError, "overlaps dataset"):
                adapter.ensure_disjoint_paths(output, data, "dataset")
            with self.assertRaisesRegex(ValueError, "overlaps model"):
                adapter.ensure_disjoint_paths(model / "runs", model, "model")

    def test_outputs_cannot_be_written_inside_either_repository(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            repo = root / "nino"
            upstream = root / "upstream"
            repo.mkdir()
            upstream.mkdir()
            with self.assertRaisesRegex(ValueError, "outside both repositories"):
                adapter.require_outside_repository(repo / "dataset", repo, upstream)
            with self.assertRaisesRegex(ValueError, "outside both repositories"):
                adapter.require_outside_repository(upstream / "runs", repo, upstream)


if __name__ == "__main__":
    unittest.main()
