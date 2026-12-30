#!/usr/bin/env python3
"""Calibrate a symmetric YES/NO/UNKNOWN abstention band from separate predictions.

The calibration command emits a curve only; it never selects a threshold.
The score command requires an explicit threshold and accepts eval predictions only.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_prediction_evidence(prediction_path: Path, expected_split: str) -> tuple[dict, Path]:
    evidence_path = prediction_path.with_suffix(prediction_path.suffix + ".evidence.json")
    if not evidence_path.is_file():
        raise ValueError(f"prediction evidence sidecar is missing: {evidence_path}")
    evidence = json.loads(evidence_path.read_text(encoding="utf-8"))
    if evidence.get("schema") != "nino-systemone-prediction-evidence-v1" or evidence.get("status") != "completed":
        raise ValueError("prediction evidence schema or status is invalid")
    if evidence.get("split") != expected_split:
        raise ValueError(f"prediction evidence must be for the {expected_split} split")
    if evidence.get("predictions_sha256") != sha256_file(prediction_path):
        raise ValueError("prediction evidence hash does not match the prediction file")
    checkpoint_hash = evidence.get("checkpoint_tree_sha256")
    if not isinstance(checkpoint_hash, str) or len(checkpoint_hash) != 64:
        raise ValueError("prediction evidence is missing the checkpoint tree hash")
    return evidence, evidence_path


def validate_same_checkpoint(calibration_report: dict, eval_evidence: dict) -> None:
    if calibration_report.get("checkpoint_tree_sha256") != eval_evidence.get("checkpoint_tree_sha256"):
        raise ValueError("calibration and eval predictions must come from the same checkpoint")


def load_predictions(path: Path) -> list[dict]:
    rows, seen = [], set()
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"line {line_no}: invalid JSON") from exc
        if not isinstance(row, dict):
            raise ValueError(f"line {line_no}: prediction must be an object")
        record_id, qid = row.get("id"), row.get("qid")
        if not isinstance(record_id, str) or not record_id or not isinstance(qid, str) or not qid:
            raise ValueError(f"line {line_no}: id and qid are required")
        key = (record_id, qid)
        if key in seen:
            raise ValueError(f"line {line_no}: duplicate prediction id/qid")
        seen.add(key)
        if not isinstance(row.get("gold"), bool):
            raise ValueError(f"line {line_no}: gold must be boolean")
        probability = row.get("p_yes")
        if isinstance(probability, bool) or not isinstance(probability, (int, float)):
            raise ValueError(f"line {line_no}: p_yes must be numeric")
        probability = float(probability)
        if not math.isfinite(probability) or not 0.0 <= probability <= 1.0:
            raise ValueError(f"line {line_no}: p_yes must be finite and within [0, 1]")
        split = row.get("split")
        if split not in {"calibration", "eval"}:
            raise ValueError(f"line {line_no}: split must be calibration or eval")
        rows.append({"id": record_id, "qid": qid, "gold": row["gold"], "p_yes": probability, "split": split})
    if not rows:
        raise ValueError("prediction file is empty")
    return rows


def threshold_metrics(rows: list[dict], threshold: float) -> dict:
    if isinstance(threshold, bool) or not isinstance(threshold, (int, float)) or not math.isfinite(float(threshold)):
        raise ValueError("threshold must be a finite number")
    threshold = float(threshold)
    if not 0.5 <= threshold <= 1.0:
        raise ValueError("threshold must be within [0.5, 1.0]")
    tp = tn = false_yes = false_no = unknown = 0
    gold_yes = sum(1 for row in rows if row["gold"])
    gold_no = len(rows) - gold_yes
    for row in rows:
        p = row["p_yes"]
        if p >= threshold:
            if row["gold"]:
                tp += 1
            else:
                false_yes += 1
        elif p <= 1.0 - threshold:
            if row["gold"]:
                false_no += 1
            else:
                tn += 1
        else:
            unknown += 1
    total = len(rows)
    decided = tp + tn + false_yes + false_no
    correct = tp + tn
    return {
        "threshold": threshold, "n": total, "gold_yes": gold_yes, "gold_no": gold_no,
        "predicted_yes": tp + false_yes, "predicted_no": tn + false_no,
        "predicted_unknown": unknown, "coverage": decided / total,
        "unknown_rate": unknown / total,
        "selective_accuracy": correct / decided if decided else None,
        "false_yes_count": false_yes, "false_no_count": false_no,
        "false_yes_rate": false_yes / gold_no if gold_no else None,
        "false_no_rate": false_no / gold_yes if gold_yes else None,
    }


def calibration_curve(rows: list[dict]) -> dict:
    if any(row["split"] != "calibration" for row in rows):
        raise ValueError("threshold calibration accepts calibration predictions only")
    curve = [threshold_metrics(rows, round(0.5 + step * 0.01, 2)) for step in range(51)]
    return {
        "schema": "nino-systemone-abstention-calibration-v1", "split": "calibration",
        "n": len(rows), "selected_threshold": None,
        "selection_policy": "no threshold selected automatically; review false-YES, false-NO and coverage trade-offs",
        "curve": curve,
    }


def validate_threshold_in_calibration(report: dict, threshold: float) -> None:
    if report.get("schema") != "nino-systemone-abstention-calibration-v1" or report.get("split") != "calibration":
        raise ValueError("calibration report schema or split is invalid")
    if report.get("selected_threshold") is not None or not isinstance(report.get("curve"), list):
        raise ValueError("calibration report must contain an unselected threshold curve")
    if not any(item.get("threshold") == float(threshold) for item in report["curve"] if isinstance(item, dict)):
        raise ValueError("selected threshold must be one of the measured calibration candidates")


def score_eval(rows: list[dict], threshold: float) -> dict:
    if any(row["split"] != "eval" for row in rows):
        raise ValueError("held-out scoring accepts eval predictions only")
    return {
        "schema": "nino-systemone-abstention-evaluation-v1", "split": "eval",
        "selected_threshold": float(threshold), "metrics": threshold_metrics(rows, threshold),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="prediction JSONL from systemone_adapter.py predict")
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--threshold", type=float, help="explicit threshold selected from calibration curve; omit to emit curve")
    parser.add_argument("--calibration-report", type=Path, help="the calibration curve from which the explicit threshold was selected")
    args = parser.parse_args()
    repo_root = Path(__file__).resolve().parents[2]
    input_path, output_path = args.input.expanduser().resolve(), args.out.expanduser().resolve()
    if input_path == repo_root or repo_root in input_path.parents:
        parser.error("prediction data must stay outside the NINO Git repository")
    if output_path == repo_root or repo_root in output_path.parents:
        parser.error("reports must stay outside the NINO Git repository")
    rows = load_predictions(input_path)
    if args.threshold is None:
        if args.calibration_report is not None:
            parser.error("--calibration-report is only valid when --threshold is supplied")
        prediction_evidence, evidence_path = load_prediction_evidence(input_path, "calibration")
        report = calibration_curve(rows)
        report["checkpoint_tree_sha256"] = prediction_evidence["checkpoint_tree_sha256"]
        report["predictions_sha256"] = sha256_file(input_path)
        report["prediction_evidence_sha256"] = sha256_file(evidence_path)
    else:
        if args.calibration_report is None:
            parser.error("--threshold requires --calibration-report from the calibration split")
        calibration_path = args.calibration_report.expanduser().resolve()
        if calibration_path == repo_root or repo_root in calibration_path.parents:
            parser.error("calibration report must stay outside the NINO Git repository")
        calibration = json.loads(calibration_path.read_text(encoding="utf-8"))
        validate_threshold_in_calibration(calibration, args.threshold)
        prediction_evidence, evidence_path = load_prediction_evidence(input_path, "eval")
        validate_same_checkpoint(calibration, prediction_evidence)
        report = score_eval(rows, args.threshold)
        report["calibration_report_sha256"] = sha256_file(calibration_path)
        report["checkpoint_tree_sha256"] = prediction_evidence["checkpoint_tree_sha256"]
        report["predictions_sha256"] = sha256_file(input_path)
        report["prediction_evidence_sha256"] = sha256_file(evidence_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": "written", "mode": report["schema"], "out": str(output_path)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
