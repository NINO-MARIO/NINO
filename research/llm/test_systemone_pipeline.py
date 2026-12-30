#!/usr/bin/env python3
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from research.llm.decision_dataset import prepare, tri_state_question, verify_manifest, validate_record


def record(rid, group, state, split="train", meta_extra=None):
    meta = {
        "license": "CC-BY-4.0",
        "provenance": "public benchmark source and revision recorded by dataset owner",
        "source_revision": "dataset-revision-2026-01",
        "source_type": "public_dataset",
        "group_id": hashlib.sha256(group.encode()).hexdigest(),
        "private_data_excluded": True,
        "contains_personal_data": False,
        "privacy_review": "approved",
    }
    meta.update(meta_extra or {})
    return {
        "id": rid,
        "source": "fixture",
        "lang": "th",
        "state": state,
        "questions": {"decision": tri_state_question("หลักฐานนี้สนับสนุนคำตอบใด")},
        "labels": {"decision": "UNKNOWN"},
        "split": split,
        "meta": meta,
    }


class DecisionDatasetTests(unittest.TestCase):
    def test_prepare_writes_hash_verified_train_and_eval(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "source.jsonl"
            rows = [
                record("r1", "g1", {"text": "ข้อความหนึ่ง"}),
                record("r2", "g2", {"text": "ข้อความสอง"}),
                record("r3", "g3", {"text": "ข้อความสาม"}),
                record("r4", "g4", {"text": "ข้อความสี่"}),
            ]
            source.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in rows), encoding="utf-8")
            out = root / "prepared"
            manifest = prepare([source], out, "seed", 0.2)
            checked = verify_manifest(out)
            self.assertEqual(checked["training_status"], "prepared_only_not_trained")
            self.assertEqual(manifest["record_count"], 4)
            self.assertTrue((out / "decision.train.jsonl").is_file())
            self.assertTrue((out / "decision.eval.jsonl").is_file())
            train_rows = [json.loads(x) for x in (out / "decision.train.jsonl").read_text(encoding="utf-8").splitlines()]
            eval_rows = [json.loads(x) for x in (out / "decision.eval.jsonl").read_text(encoding="utf-8").splitlines()]
            self.assertTrue(all(x["split"] == "train" for x in train_rows))
            self.assertTrue(all(x["split"] == "eval" for x in eval_rows))

    def test_exact_duplicate_states_are_kept_in_one_split(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "source.jsonl"
            rows = [
                record("same-a", "g-a", {"ticket": "same state"}),
                record("same-b", "g-b", {"ticket": "same state"}),
                record("other-a", "g-c", {"ticket": "other one"}),
                record("other-b", "g-d", {"ticket": "other two"}),
            ]
            source.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in rows), encoding="utf-8")
            out = root / "prepared"
            prepare([source], out, "fixed", 0.2)
            train = (out / "decision.train.jsonl").read_text(encoding="utf-8")
            evaluation = (out / "decision.eval.jsonl").read_text(encoding="utf-8")
            self.assertFalse(("same-a" in train) != ("same-b" in train))
            self.assertFalse(("same-a" in evaluation) != ("same-b" in evaluation))

    def test_conflicting_explicit_split_in_linked_group_is_rejected(self):
        a = record("a", "same-group", "same", split="train")
        b = record("b", "same-group", "different", split="eval")
        with self.assertRaisesRegex(ValueError, "conflicting explicit"):
            from research.llm.decision_dataset import split_records
            split_records([a, b], "seed", 0.2)

    def test_all_explicit_eval_records_are_not_reassigned_to_train(self):
        from research.llm.decision_dataset import split_records
        rows = [record("eval-a", "eval-a", "one", split="eval"), record("eval-b", "eval-b", "two", split="eval")]
        with self.assertRaisesRegex(ValueError, "explicitly held out"):
            split_records(rows, "seed", 0.2)

    def test_all_train_records_still_get_a_group_safe_eval_holdout(self):
        from research.llm.decision_dataset import split_records
        rows = [record("train-a", "train-a", "one"), record("train-b", "train-b", "two")]
        train, evaluation, _ = split_records(rows, "fixed-seed", 0.2)
        self.assertTrue(train)
        self.assertTrue(evaluation)
        self.assertTrue(all(x["split"] == "train" for x in train))
        self.assertTrue(all(x["split"] == "eval" for x in evaluation))

    def test_sensitive_field_is_rejected(self):
        row = record("a", "g1", "state")
        row["meta"]["api_key_value"] = "must-not-enter-training"
        with self.assertRaisesRegex(ValueError, "sensitive"):
            validate_record(row)

    def test_unknown_license_is_rejected(self):
        row = record("no-license", "g1", "state")
        row["meta"]["license"] = "unknown"
        with self.assertRaisesRegex(ValueError, "identifiable license"):
            validate_record(row)

    def test_teacher_synthetic_requires_independent_validation(self):
        row = record("teacher-1", "g1", "state", meta_extra={"source_type": "teacher_synthetic"})
        with self.assertRaisesRegex(ValueError, "teacher_provider"):
            validate_record(row)

    def test_noul_is_binary_and_tri_state_uses_choice(self):
        row = record("noul-1", "g1", "state")
        row["questions"] = {"q": {"type": "noul", "instructions": "ใช่หรือไม่"}}
        row["labels"] = {"q": "UNKNOWN"}
        with self.assertRaisesRegex(ValueError, "noul label must be boolean"):
            validate_record(row)
        tri = tri_state_question("มีหลักฐานเพียงพอหรือไม่")
        self.assertEqual(set(tri["criteria"]), {"YES", "NO", "UNKNOWN"})

    def test_choice_label_must_be_offered(self):
        row = record("bad-label", "g1", "state")
        row["labels"]["decision"] = "MAYBE"
        with self.assertRaisesRegex(ValueError, "choice label"):
            validate_record(row)

    def test_manifest_never_claims_training(self):
        row = record("a", "g1", "one")
        row2 = record("b", "g2", "two")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "data.jsonl"
            source.write_text(json.dumps(row) + "\n" + json.dumps(row2) + "\n", encoding="utf-8")
            manifest = prepare([source], root / "out", "seed", 0.2)
            self.assertEqual(manifest["training_status"], "prepared_only_not_trained")


if __name__ == "__main__":
    unittest.main()
