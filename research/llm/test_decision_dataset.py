import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import decision_dataset as dd


def row(record_id, group, state=None, label="yes", source="sample"):
    return {
        "id": record_id,
        "source": source,
        "lang": "th",
        "state": state or {"claim": "ฝนตก"},
        "questions": {"truth": {"type": "noul", "instructions": "ข้อความนี้เป็นจริงหรือไม่", "criteria": {"false": None, "true": None}}},
        "labels": {"truth": label == "yes"},
        "meta": {
            "license": "CC-BY-4.0",
            "provenance": "test fixture authored for unit tests",
            "source_revision": "fixture-v1",
            "source_type": "creator_authored",
            "group_id": hashlib.sha256(group.encode("utf-8")).hexdigest(),
            "private_data_excluded": True,
            "privacy_review": "approved",
        },
    }


class DecisionDatasetTests(unittest.TestCase):
    def test_validates_and_splits_whole_groups(self):
        rows = [row(f"r{i}", f"g{i}", {"claim": f"claim {i}"}) for i in range(20)]
        train, ev, stats = dd.grouped_split(rows, 17, 0.2)
        self.assertTrue(train and ev)
        train_groups = {r["meta"]["group_id"] for r in train}
        eval_groups = {r["meta"]["group_id"] for r in ev}
        self.assertFalse(train_groups & eval_groups)
        self.assertEqual(stats["groups"], 20)

    def test_group_id_must_be_opaque_hash(self):
        item = row("raw-id", "not-private")
        item["meta"]["group_id"] = "person@example.com"
        with self.assertRaisesRegex(ValueError, "opaque SHA-256"):
            dd.validate_record(item, 1)

    def test_unapproved_privacy_review_is_rejected(self):
        item = row("no-review", "g1")
        item["meta"]["privacy_review"] = "pending"
        with self.assertRaisesRegex(ValueError, "privacy_review must be approved"):
            dd.validate_record(item, 1)

    def test_same_state_cannot_cross_splits(self):
        rows = [row("a", "group-a", {"claim": "same"}), row("b", "group-b", {"claim": " same  "})]
        with self.assertRaisesRegex(ValueError, "at least two independent groups"):
            dd.grouped_split(rows, 1, 0.1)

    def test_rejects_unapproved_teacher_data(self):
        item = row("teacher", "g1")
        item["meta"].update({"source_type": "teacher_synthetic", "teacher_provider": "example", "teacher_model": "teacher-v1", "prompt_template_version": "p1", "generated_at": "2026-12-30T12:00:00+00:00", "rubric_version": "r1", "validation_status": "pending", "validation_method": "human_review"})
        with self.assertRaisesRegex(ValueError, "teacher record must be approved"):
            dd.validate_record(item, 1)

    def test_rejects_private_or_hidden_reasoning_fields(self):
        item = row("private", "g1")
        item["meta"]["private_memory"] = "do not train"
        with self.assertRaisesRegex(ValueError, "private data or hidden-reasoning"):
            dd.validate_record(item, 1)

    def test_rejects_invalid_choice_label(self):
        item = row("bad", "g1")
        item["questions"] = {"q": {"type": "choice", "instructions": "choose", "criteria": {"a": None, "b": None}}}
        item["labels"] = {"q": "c"}
        with self.assertRaisesRegex(ValueError, "not one of its options"):
            dd.validate_record(item, 1)

    def test_manifest_marks_data_as_prepared_not_trained(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "source.jsonl"
            source.write_text("\n".join(json.dumps(row(f"r{i}", f"g{i}", {"claim": f"c{i}"}), ensure_ascii=False) for i in range(10)), encoding="utf-8")
            manifest = dd.prepare(source, root / "out", seed=2, eval_ratio=0.2)
            self.assertEqual(manifest["training_status"], "prepared_only_not_trained")
            self.assertTrue((root / "out" / "decision.train.jsonl").is_file())
            self.assertTrue((root / "out" / "decision.eval.jsonl").is_file())


if __name__ == "__main__":
    unittest.main()
