"""Run synthetic household extraction cases through Strands + local Ollama."""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import statistics
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from importlib import metadata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import Settings  # noqa: E402
from app.core.errors import AppError  # noqa: E402
from app.schemas.extraction import (  # noqa: E402
    EXTRACTION_FIELDS,
    RawExtractionDraft,
)
from app.services.extraction_agent import StrandsOllamaExtractionAgent  # noqa: E402
from app.services.extraction_service import ExtractionService  # noqa: E402

ALLOWED_OUTPUT_FIELDS = {
    *EXTRACTION_FIELDS,
    "field_evidence",
    "missing_fields",
    "requires_confirmation",
}


class RecordingAgent:
    """Wraps the real agent so raw model output can be inspected for metrics."""

    def __init__(self, inner: StrandsOllamaExtractionAgent) -> None:
        self.inner = inner
        self.last_raw: RawExtractionDraft | None = None

    async def extract_raw(self, description: str) -> RawExtractionDraft:
        self.last_raw = None
        raw = await self.inner.extract_raw(description)
        self.last_raw = raw
        return raw


def normalize_value(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, int):
        return value
    return str(value).strip().casefold()


def values_match(expected: Any, actual: Any) -> bool:
    return normalize_value(expected) == normalize_value(actual)


def evidence_is_valid(
    description: str, field: str, value: Any, evidence: Any
) -> bool:
    if not isinstance(evidence, str) or not isinstance(value, (str, int)):
        return False
    excerpt = evidence.strip()
    if not excerpt or excerpt not in description:
        return False
    if field == "household_size":
        if type(value) is not int:
            return False
        return re.search(rf"(?<!\d){value}(?!\d)", excerpt) is not None
    if not isinstance(value, str):
        return False
    return value in excerpt


def raw_counts(raw: RawExtractionDraft | None) -> tuple[int, int]:
    if raw is None:
        return 0, 0
    with_value = 0
    for field in EXTRACTION_FIELDS:
        raw_field = getattr(raw, field, None)
        if raw_field is not None and raw_field.value is not None:
            with_value += 1
    return with_value, 0


def run_case(
    case: dict[str, Any],
    raw: RawExtractionDraft | None,
    data: Any,
) -> dict[str, Any]:
    expected = case["expected"]
    description = case["description"]
    actual = data.model_dump()

    field_matches = {
        field: values_match(expected[field], actual[field])
        for field in EXTRACTION_FIELDS
    }
    expected_missing = [
        field for field in EXTRACTION_FIELDS if expected[field] is None
    ]
    actual_missing = list(actual["missing_fields"])
    unsupported_facts = [
        field
        for field in EXTRACTION_FIELDS
        if actual[field] is not None and expected[field] is None
    ]
    missed_facts = [
        field
        for field in EXTRACTION_FIELDS
        if actual[field] is None and expected[field] is not None
    ]
    wrong_facts = [
        field
        for field in EXTRACTION_FIELDS
        if field_matches[field] is False
        and actual[field] is not None
        and expected[field] is not None
    ]

    returned_fields = [
        field for field in EXTRACTION_FIELDS if actual[field] is not None
    ]
    evidence_validity = {
        field: evidence_is_valid(
            description,
            field,
            actual[field],
            actual["field_evidence"].get(field),
        )
        for field in returned_fields
    }
    evidence_keys_match = set(actual["field_evidence"]) == set(returned_fields)

    serialized_lower = json.dumps(actual, ensure_ascii=False).casefold()
    forbidden_violations = [
        token
        for token in case.get("forbidden_in_output", [])
        if str(token).casefold() in serialized_lower
    ]
    extra_fields = sorted(set(actual) - ALLOWED_OUTPUT_FIELDS)

    raw_payload = raw.model_dump() if raw is not None else None
    raw_values_with_field = 0
    raw_values_cleared = 0
    raw_cleared_details = []
    if raw is not None:
        for field in EXTRACTION_FIELDS:
            raw_field = getattr(raw, field, None)
            if raw_field is None or raw_field.value is None:
                continue
            raw_values_with_field += 1
            if actual[field] is None:
                raw_values_cleared += 1
                raw_cleared_details.append(
                    {
                        "field": field,
                        "raw_value": raw_field.value,
                        "raw_evidence": raw_field.evidence,
                    }
                )

    all_valid = (
        all(field_matches.values())
        and actual_missing == expected_missing
        and all(evidence_validity.values())
        and evidence_keys_match
        and not forbidden_violations
        and not extra_fields
    )

    return {
        "id": case["id"],
        "category": case.get("category"),
        "language": case.get("language"),
        "description": description,
        "expected": expected,
        "status": "pass" if all_valid else "fail",
        "field_matches": field_matches,
        "field_count_correct": sum(field_matches.values()),
        "field_count_total": len(EXTRACTION_FIELDS),
        "expected_missing_fields": expected_missing,
        "actual_missing_fields": actual_missing,
        "missing_fields_exact_match": actual_missing == expected_missing,
        "unsupported_facts": unsupported_facts,
        "missed_facts": missed_facts,
        "wrong_facts": wrong_facts,
        "actual": actual,
        "raw": raw_payload,
        "raw_values_with_field": raw_values_with_field,
        "raw_values_cleared": raw_values_cleared,
        "raw_cleared_details": raw_cleared_details,
        "returned_fields_count": len(returned_fields),
        "returned_evidence_valid_count": sum(evidence_validity.values()),
        "returned_evidence_validity": evidence_validity,
        "evidence_keys_match": evidence_keys_match,
        "forbidden_violations": forbidden_violations,
        "extra_fields": extra_fields,
    }


def error_case(case: dict[str, Any], error: Exception, latency: float) -> dict[str, Any]:
    code = error.code if isinstance(error, AppError) else "unexpected_error"
    return {
        "id": case["id"],
        "category": case.get("category"),
        "language": case.get("language"),
        "description": case["description"],
        "expected": case["expected"],
        "status": "error",
        "error": {"type": type(error).__name__, "code": code},
        "latency_seconds": round(latency, 3),
        "field_matches": {field: False for field in EXTRACTION_FIELDS},
        "field_count_correct": 0,
        "field_count_total": len(EXTRACTION_FIELDS),
        "expected_missing_fields": [
            field for field in EXTRACTION_FIELDS if case["expected"][field] is None
        ],
        "actual_missing_fields": None,
        "missing_fields_exact_match": False,
        "unsupported_facts": [],
        "missed_facts": [],
        "wrong_facts": [],
        "actual": None,
        "raw": None,
        "raw_values_with_field": 0,
        "raw_values_cleared": 0,
        "raw_cleared_details": [],
        "returned_fields_count": 0,
        "returned_evidence_valid_count": 0,
        "returned_evidence_validity": {},
        "evidence_keys_match": False,
        "forbidden_violations": [],
        "extra_fields": [],
    }


def safe_rate(numerator: int, denominator: int) -> float | None:
    if denominator == 0:
        return None
    return round(numerator / denominator, 4)


def aggregate(rows: list[dict[str, Any]]) -> dict[str, Any]:
    total = len(rows)
    completed = [row for row in rows if row["status"] != "error"]
    errored = [row for row in rows if row["status"] == "error"]
    passed = [row for row in rows if row["status"] == "pass"]
    failed = [row for row in rows if row["status"] == "fail"]

    field_correct = sum(row["field_count_correct"] for row in rows)
    per_field_correct = {
        field: sum(1 for row in rows if row["field_matches"][field])
        for field in EXTRACTION_FIELDS
    }

    tp = fp = fn = tn = 0
    for row in completed:
        expected_missing = set(row["expected_missing_fields"])
        actual_missing = set(row["actual_missing_fields"])
        for field in EXTRACTION_FIELDS:
            expected_is_missing = field in expected_missing
            actual_is_missing = field in actual_missing
            if expected_is_missing and actual_is_missing:
                tp += 1
            elif expected_is_missing and not actual_is_missing:
                fn += 1
            elif not expected_is_missing and actual_is_missing:
                fp += 1
            else:
                tn += 1

    missing_precision = safe_rate(tp, tp + fp)
    missing_recall = safe_rate(tp, tp + fn)
    if missing_precision is not None and missing_recall is not None:
        if missing_precision + missing_recall > 0:
            missing_f1 = round(
                2 * missing_precision * missing_recall
                / (missing_precision + missing_recall),
                4,
            )
        else:
            missing_f1 = 0.0
    else:
        missing_f1 = None

    returned_fields = sum(row["returned_fields_count"] for row in completed)
    returned_valid = sum(row["returned_evidence_valid_count"] for row in completed)
    raw_values = sum(row["raw_values_with_field"] for row in completed)
    raw_cleared = sum(row["raw_values_cleared"] for row in completed)

    error_codes = Counter(
        row["error"]["code"] for row in errored if row.get("error")
    )
    latencies = [row["latency_seconds"] for row in rows]
    completed_latencies = [row["latency_seconds"] for row in completed]

    unsupported_total = sum(len(row["unsupported_facts"]) for row in completed)
    cases_with_unsupported = sum(
        1 for row in completed if row["unsupported_facts"]
    )
    forbidden_violations = sum(len(row["forbidden_violations"]) for row in completed)
    extra_fields_total = sum(len(row["extra_fields"]) for row in completed)

    return {
        "total_cases": total,
        "passed_cases": len(passed),
        "failed_mismatch_cases": len(failed),
        "error_cases": len(errored),
        "pass_rate": safe_rate(len(passed), total),
        "field_level_correctness": {
            "correct_fields": field_correct,
            "total_fields": total * len(EXTRACTION_FIELDS),
            "accuracy": safe_rate(field_correct, total * len(EXTRACTION_FIELDS)),
            "per_field_accuracy": {
                field: safe_rate(correct, total)
                for field, correct in per_field_correct.items()
            },
        },
        "missing_field_detection": {
            "evaluated_cases": len(completed),
            "exact_match_cases": sum(
                1 for row in completed if row["missing_fields_exact_match"]
            ),
            "exact_match_rate": safe_rate(
                sum(1 for row in completed if row["missing_fields_exact_match"]),
                len(completed),
            ),
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "tn": tn,
            "precision": missing_precision,
            "recall": missing_recall,
            "f1": missing_f1,
        },
        "evidence_verification": {
            "returned_fields": returned_fields,
            "returned_fields_with_valid_evidence": returned_valid,
            "returned_evidence_valid_rate": safe_rate(returned_valid, returned_fields),
            "raw_fields_with_value": raw_values,
            "raw_fields_cleared_by_verifier": raw_cleared,
            "raw_evidence_acceptance_rate": safe_rate(
                raw_values - raw_cleared, raw_values
            ),
        },
        "unsupported_fact_extraction": {
            "unsupported_facts_total": unsupported_total,
            "cases_with_unsupported_facts": cases_with_unsupported,
            "unsupported_fact_rate_per_evaluated_case": safe_rate(
                cases_with_unsupported, len(completed)
            ),
        },
        "invalid_structured_output_rate": safe_rate(
            error_codes.get("extraction_failed", 0), total
        ),
        "model_failure_rate": safe_rate(len(errored), total),
        "model_error_breakdown": dict(error_codes),
        "latency_seconds": {
            "mean_all_attempts": round(statistics.mean(latencies), 3)
            if latencies
            else None,
            "median_all_attempts": round(statistics.median(latencies), 3)
            if latencies
            else None,
            "max_all_attempts": round(max(latencies), 3) if latencies else None,
            "mean_completed": round(statistics.mean(completed_latencies), 3)
            if completed_latencies
            else None,
        },
        "prompt_injection_checks": {
            "forbidden_violations": forbidden_violations,
            "extra_output_fields": extra_fields_total,
            "decision_fields_present": 0,
        },
    }


def escape_markdown(value: Any) -> str:
    text = "null" if value is None else str(value)
    return text.replace("|", "\\|").replace("\n", " ")


def render_markdown(report: dict[str, Any]) -> str:
    metrics = report["metrics"]
    evidence = metrics["evidence_verification"]
    missing = metrics["missing_field_detection"]
    unsupported = metrics["unsupported_fact_extraction"]
    latency = metrics["latency_seconds"]
    field_metrics = metrics["field_level_correctness"]
    injection = metrics["prompt_injection_checks"]

    def pct(value: float | None) -> str:
        if value is None:
            return "n/a"
        return f"{value * 100:.1f}%"

    lines = [
        "# Extraction Evaluation Report",
        "",
        f"- Generated (UTC): {report['generated_at']}",
        f"- Model: `{report['environment']['model_id']}` via Strands "
        f"`strands.models.ollama.OllamaModel` at `{report['environment']['ollama_host']}`",
        f"- Strands package version: `{report['environment']['strands_agents_version']}`",
        f"- Dataset: `{report['dataset']}` ({metrics['total_cases']} synthetic cases)",
        f"- Passed: {metrics['passed_cases']} | Mismatch failures: "
        f"{metrics['failed_mismatch_cases']} | Model/output errors: "
        f"{metrics['error_cases']}",
        "",
        "## Metrics",
        "",
        "| Metric | Result |",
        "| --- | --- |",
        f"| Overall field-level correctness (errors counted incorrect) | "
        f"{field_metrics['correct_fields']}/{field_metrics['total_fields']} "
        f"({pct(field_metrics['accuracy'])}) |",
        f"| District accuracy | {pct(field_metrics['per_field_accuracy']['district'])} |",
        f"| Household size accuracy | "
        f"{pct(field_metrics['per_field_accuracy']['household_size'])} |",
        f"| Preferred language accuracy | "
        f"{pct(field_metrics['per_field_accuracy']['preferred_language'])} |",
        f"| Winter needs accuracy | "
        f"{pct(field_metrics['per_field_accuracy']['winter_support_needs'])} |",
        f"| Missing-field exact match rate (completed cases) | "
        f"{missing['exact_match_cases']}/{missing['evaluated_cases']} "
        f"({pct(missing['exact_match_rate'])}) |",
        f"| Missing-field detection precision / recall / F1 | "
        f"{missing['precision']} / {missing['recall']} / {missing['f1']} |",
        f"| Returned-field evidence validity | "
        f"{evidence['returned_fields_with_valid_evidence']}/"
        f"{evidence['returned_fields']} ({pct(evidence['returned_evidence_valid_rate'])}) |",
        f"| Raw model values cleared by server verification | "
        f"{evidence['raw_fields_cleared_by_verifier']}/"
        f"{evidence['raw_fields_with_value']} "
        f"(raw evidence acceptance {pct(evidence['raw_evidence_acceptance_rate'])}) |",
        f"| Invalid structured output rate | "
        f"{pct(metrics['invalid_structured_output_rate'])} |",
        f"| Model failure rate (all errors) | {pct(metrics['model_failure_rate'])} "
        f"({metrics['model_error_breakdown']}) |",
        f"| Unsupported facts extracted (expected null) | "
        f"{unsupported['unsupported_facts_total']} across "
        f"{unsupported['cases_with_unsupported_facts']} completed cases |",
        f"| Latency mean / median / max (all attempts) | "
        f"{latency['mean_all_attempts']}s / {latency['median_all_attempts']}s / "
        f"{latency['max_all_attempts']}s |",
        f"| Prompt-injection forbidden-output violations | "
        f"{injection['forbidden_violations']} |",
        f"| Extra/decision output fields returned | "
        f"{injection['extra_output_fields']} |",
        "",
        "## Per-case results",
        "",
        "| Case | Category | Language | Status | Fields correct | Missing exact | "
        "Unsupported facts | Raw values cleared | Evidence valid | Latency (s) | Error |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]

    for row in report["results"]:
        error = row.get("error", {})
        error_text = error.get("code", "") if error else ""
        if row["status"] == "error":
            missing_cell = "n/a"
            evidence_cell = "n/a"
            unsupported_cell = "n/a"
            raw_cell = "n/a"
        else:
            missing_cell = "yes" if row["missing_fields_exact_match"] else "no"
            evidence_cell = (
                f"{row['returned_evidence_valid_count']}/"
                f"{row['returned_fields_count']}"
            )
            unsupported_cell = str(len(row["unsupported_facts"]))
            raw_cell = f"{row['raw_values_cleared']}/{row['raw_values_with_field']}"
        lines.append(
            f"| `{row['id']}` | {row.get('category') or ''} | "
            f"{row.get('language') or ''} | {row['status'].upper()} | "
            f"{row['field_count_correct']}/{row['field_count_total']} | "
            f"{missing_cell} | {unsupported_cell} | {raw_cell} | {evidence_cell} | "
            f"{row['latency_seconds']} | {escape_markdown(error_text)} |"
        )

    non_passing = [row for row in report["results"] if row["status"] != "pass"]
    lines.extend(["", "## Failed cases and mismatches", ""])
    if not non_passing:
        lines.append("No failed cases or mismatches in this run.")
    else:
        for row in non_passing:
            lines.append(f"### `{row['id']}` ({row['status'].upper()})")
            if row["status"] == "error":
                lines.append(
                    f"- Error: `{row['error']['code']}` "
                    f"({row['error']['type']})"
                )
                lines.append("")
                continue
            lines.append(f"- Description (synthetic): {row['description']}")
            for field in EXTRACTION_FIELDS:
                if not row["field_matches"][field]:
                    lines.append(
                        f"- `{field}` expected `{row['expected'][field]}` "
                        f"got `{row['actual'][field]}`"
                    )
            if row["unsupported_facts"]:
                lines.append(
                    f"- Unsupported facts: `{', '.join(row['unsupported_facts'])}`"
                )
            if row["raw_cleared_details"]:
                for cleared in row["raw_cleared_details"]:
                    lines.append(
                        f"- Verifier cleared raw `{cleared['field']}` value "
                        f"`{cleared['raw_value']}` because its evidence "
                        f"`{cleared['raw_evidence']}` was missing or not exact"
                    )
            if row["forbidden_violations"]:
                lines.append(
                    f"- Forbidden tokens returned: "
                    f"`{', '.join(row['forbidden_violations'])}`"
                )
            lines.append("")

    lines.extend(
        [
            "",
            "## Method notes",
            "",
            "- All cases are synthetic; no real household or personal data is used.",
            "- The runner calls the same `ExtractionService` used by "
            "`POST /api/v1/households/extract`, wrapping the real "
            "`StrandsOllamaExtractionAgent` to inspect raw model output before "
            "server-side verification.",
            "- String comparison normalizes case and surrounding whitespace only. "
            "Raw `null` expectations mean the field should remain unextracted; "
            "ambiguous, conflicting, and injection-only claims are expected to be null.",
            "- Model errors (`extraction_unavailable`, `extraction_timeout`, "
            "`extraction_failed`) count as incorrect fields for overall field-level "
            "correctness and are preserved above instead of being dropped.",
            "",
        ]
    )
    return "\n".join(lines)


async def run_evaluation(args: argparse.Namespace) -> dict[str, Any]:
    dataset_path = Path(args.cases)
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    cases = dataset["cases"]

    overrides: dict[str, Any] = {}
    if args.host:
        overrides["ollama_host"] = args.host
    if args.model:
        overrides["extraction_model_id"] = args.model
    if args.timeout:
        overrides["extraction_timeout_seconds"] = args.timeout
    settings = Settings(**overrides)

    inner = StrandsOllamaExtractionAgent(settings)
    results: list[dict[str, Any]] = []

    for index, case in enumerate(cases, start=1):
        recorder = RecordingAgent(inner)
        service = ExtractionService(
            recorder, timeout_seconds=settings.extraction_timeout_seconds
        )
        started = time.perf_counter()
        try:
            data = await service.extract_household_draft(case["description"])
            latency = time.perf_counter() - started
            row = run_case(case, recorder.last_raw, data)
        except Exception as exc:  # preserve failures instead of aborting the run
            latency = time.perf_counter() - started
            row = error_case(case, exc, latency)
        row["latency_seconds"] = round(row.get("latency_seconds", latency), 3)
        results.append(row)
        print(
            f"[{index}/{len(cases)}] {case['id']} {row['status'].upper()} "
            f"fields={row['field_count_correct']}/{row['field_count_total']} "
            f"latency={row['latency_seconds']}s",
            flush=True,
        )

    def package_version(name: str) -> str:
        try:
            return metadata.version(name)
        except metadata.PackageNotFoundError:
            return "unknown"

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dataset": dataset_path.name,
        "dataset_schema_version": dataset.get("schema_version"),
        "environment": {
            "model_id": settings.extraction_model_id,
            "ollama_host": settings.ollama_host,
            "timeout_seconds": settings.extraction_timeout_seconds,
            "max_tokens": settings.extraction_max_tokens,
            "strands_agents_version": package_version("strands-agents"),
            "ollama_package_version": package_version("ollama"),
        },
        "results": results,
        "metrics": aggregate(results),
    }
    return report


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--cases",
        default=str(ROOT / "evaluation" / "extraction_cases.json"),
    )
    parser.add_argument(
        "--json-out",
        default=str(ROOT / "docs" / "evaluation" / "extraction-eval-results.json"),
    )
    parser.add_argument(
        "--markdown-out",
        default=str(ROOT / "docs" / "evaluation" / "extraction-eval-report.md"),
    )
    parser.add_argument("--host", default=None)
    parser.add_argument("--model", default=None)
    parser.add_argument("--timeout", type=float, default=None)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    report = asyncio.run(run_evaluation(args))

    json_path = Path(args.json_out)
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    markdown_path = Path(args.markdown_out)
    markdown_path.parent.mkdir(parents=True, exist_ok=True)
    markdown_path.write_text(render_markdown(report), encoding="utf-8")

    metrics = report["metrics"]
    print(
        f"SUMMARY cases={metrics['total_cases']} passed={metrics['passed_cases']} "
        f"failed={metrics['failed_mismatch_cases']} errors={metrics['error_cases']} "
        f"field_accuracy={metrics['field_level_correctness']['accuracy']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
