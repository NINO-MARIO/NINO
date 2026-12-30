import json
import tempfile
import unittest
from pathlib import Path
import decision_thresholds as dt


def rows(split="calibration"):
    return [
        {"id": "a", "qid": "q", "gold": True, "p_yes": 0.95, "split": split},
        {"id": "b", "qid": "q", "gold": False, "p_yes": 0.05, "split": split},
        {"id": "c", "qid": "q", "gold": True, "p_yes": 0.55, "split": split},
        {"id": "d", "qid": "q", "gold": False, "p_yes": 0.45, "split": split},
    ]


class DecisionThresholdTests(unittest.TestCase):
    def test_threshold_band_abstains_on_uncertain_predictions(self):
        metrics = dt.threshold_metrics(rows(), 0.8)
        self.assertEqual(metrics["predicted_yes"], 1)
        self.assertEqual(metrics["predicted_no"], 1)
        self.assertEqual(metrics["predicted_unknown"], 2)
        self.assertEqual(metrics["coverage"], 0.5)
        self.assertEqual(metrics["false_yes_count"], 0)
        self.assertEqual(metrics["false_no_count"], 0)

    def test_false_yes_and_false_no_are_reported_separately(self):
        sample = [
            {"id": "a", "qid": "q", "gold": False, "p_yes": 0.9, "split": "eval"},
            {"id": "b", "qid": "q", "gold": True, "p_yes": 0.1, "split": "eval"},
        ]
        metrics = dt.threshold_metrics(sample, 0.8)
        self.assertEqual(metrics["false_yes_rate"], 1.0)
        self.assertEqual(metrics["false_no_rate"], 1.0)

    def test_calibration_curve_never_selects_a_threshold(self):
        report = dt.calibration_curve(rows())
        self.assertIsNone(report["selected_threshold"])
        self.assertEqual(len(report["curve"]), 51)
        self.assertEqual(report["curve"][0]["threshold"], 0.5)
        self.assertEqual(report["curve"][-1]["threshold"], 1.0)

    def test_calibration_and_eval_splits_cannot_be_mixed(self):
        with self.assertRaisesRegex(ValueError, "calibration predictions only"):
            dt.calibration_curve(rows("eval"))
        with self.assertRaisesRegex(ValueError, "eval predictions only"):
            dt.score_eval(rows(), 0.8)

    def test_rejects_duplicate_predictions_and_invalid_probabilities(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "predictions.jsonl"
            path.write_text("\n".join(json.dumps(r) for r in rows() + [rows()[0]]), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate prediction"):
                dt.load_predictions(path)
            path.write_text(json.dumps({**rows()[0], "p_yes": 1.5}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "within"):
                dt.load_predictions(path)

    def test_eval_threshold_must_exist_in_calibration_curve(self):
        report = dt.calibration_curve(rows())
        dt.validate_threshold_in_calibration(report, 0.8)
        with self.assertRaisesRegex(ValueError, "measured calibration candidates"):
            dt.validate_threshold_in_calibration(report, 0.805)

    def test_prediction_evidence_is_hash_bound_and_split_bound(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "predictions.jsonl"
            path.write_text(json.dumps(rows()[0]) + "\n", encoding="utf-8")
            evidence_path = path.with_suffix(path.suffix + ".evidence.json")
            evidence_path.write_text(json.dumps({
                "schema": "nino-systemone-prediction-evidence-v1",
                "status": "completed",
                "split": "calibration",
                "predictions_sha256": dt.sha256_file(path),
                "checkpoint_tree_sha256": "a" * 64,
            }), encoding="utf-8")
            evidence, _ = dt.load_prediction_evidence(path, "calibration")
            self.assertEqual(evidence["checkpoint_tree_sha256"], "a" * 64)
            with self.assertRaisesRegex(ValueError, "eval split"):
                dt.load_prediction_evidence(path, "eval")

    def test_calibration_and_eval_must_use_same_checkpoint(self):
        with self.assertRaisesRegex(ValueError, "same checkpoint"):
            dt.validate_same_checkpoint(
                {"checkpoint_tree_sha256": "a" * 64},
                {"checkpoint_tree_sha256": "b" * 64},
            )

    def test_threshold_must_be_explicitly_bounded(self):
        with self.assertRaisesRegex(ValueError, "within"):
            dt.threshold_metrics(rows(), 0.4)


if __name__ == "__main__":
    unittest.main()
