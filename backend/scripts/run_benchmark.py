"""Reproducible evaluation runner for BriefReady's deterministic pipeline.

Usage:
    cd backend
    ./.venv/bin/python scripts/run_benchmark.py
    ./.venv/bin/python scripts/run_benchmark.py --json
"""

import argparse
import json
import statistics
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.engine.extraction.nlp_pipeline import get_nlp
from app.engine.pipeline import BriefPipeline
from app.schemas.common import ScopeStatus
from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse

DEFAULT_FIXTURE_PATH = BACKEND_ROOT / "tests" / "fixtures" / "benchmark_cases.json"


@dataclass(frozen=True)
class CaseResult:
    case_id: str
    passed: bool
    archetype_match: bool
    conflict_match: bool
    exclusions_match: bool
    quotes_grounded: int
    quotes_total: int
    missing_clean: bool
    deterministic: bool
    debt_score: int
    blocker_count: int
    question_count: int
    latency_ms: float
    failures: list[str]


def _normalize_for_determinism(response: AnalyzeResponse) -> dict[str, Any]:
    """Strip ephemeral project_id prefixes so two runs can be compared identically."""
    prefix = f"{response.project_id}:"
    data = response.model_dump(mode="json")
    data.pop("project_id", None)

    for bucket in ("confirmed_items", "unclear_items", "missing_items"):
        for item in data["brief"][bucket]:
            item["id"] = item["id"].removeprefix(prefix)
    for question in data["questions"]:
        question["id"] = question["id"].removeprefix(prefix)

    return data


def _evaluate_case(
    pipeline: BriefPipeline,
    case: dict[str, Any],
) -> CaseResult:
    case_id: str = case["id"]
    payload = AnalyzeRequest.model_validate(case["request"])
    expected: dict[str, Any] = case["expected"]
    failures: list[str] = []

    start = time.perf_counter()
    first = pipeline.analyze(payload)
    latency_ms = (time.perf_counter() - start) * 1000.0
    second = pipeline.analyze(payload)

    deterministic = _normalize_for_determinism(first) == _normalize_for_determinism(
        second
    )
    if not deterministic:
        failures.append("Pipeline output differed across identical runs.")

    # 1. Quote-or-Block verbatim grounding & zero-hallucination missing invariants.
    anchored = [*first.brief.confirmed_items, *first.brief.unclear_items]
    grounded_count = 0
    for item in anchored:
        if (
            item.evidence is not None
            and 0 <= item.evidence.start < item.evidence.end <= len(first.raw_text)
            and first.raw_text[item.evidence.start : item.evidence.end]
            == item.evidence.quote
        ):
            grounded_count += 1
        else:
            failures.append(f"Unanchored {item.status.value} finding: {item.summary}")

    missing_clean = all(
        item.status == ScopeStatus.MISSING and item.evidence is None
        for item in first.brief.missing_items
    )
    if not missing_clean:
        failures.append("Found a missing item with non-null evidence or wrong status.")

    # 2. Archetype accuracy.
    archetype_match = first.archetype.value == expected["archetype"]
    if not archetype_match:
        failures.append(
            f"Archetype mismatch: got {first.archetype.value}, "
            f"expected {expected['archetype']}"
        )

    # 3. Conflict accuracy.
    conflict_items = [item for item in first.brief.unclear_items if item.is_conflict]
    has_conflict = len(conflict_items) > 0
    conflict_match = has_conflict == expected["has_conflict"]
    if not conflict_match:
        failures.append(
            f"Conflict mismatch: got has_conflict={has_conflict}, "
            f"expected {expected['has_conflict']}"
        )
    min_conflicts = expected.get("min_conflict_items")
    if min_conflicts is not None and len(conflict_items) < min_conflicts:
        conflict_match = False
        failures.append(
            f"Expected at least {min_conflicts} conflict items, got {len(conflict_items)}"
        )

    # 4. Quote & exclusion assertions.
    confirmed_quotes = {
        item.evidence.quote.lower()
        for item in first.brief.confirmed_items
        if item.evidence is not None
    }
    unclear_quotes = {
        item.evidence.quote.lower()
        for item in first.brief.unclear_items
        if item.evidence is not None
    }
    exclusion_quotes = {
        item.evidence.quote.lower()
        for item in first.brief.confirmed_items
        if item.category == "exclusion" and item.evidence is not None
    }

    for quote in expected.get("expected_confirmed_quotes", []):
        if quote.lower() not in confirmed_quotes:
            failures.append(f"Missing expected confirmed quote: {quote!r}")

    for quote in expected.get("expected_unclear_quotes", []):
        if quote.lower() not in unclear_quotes:
            failures.append(f"Missing expected unclear quote: {quote!r}")

    exclusions_match = True
    for quote in expected.get("expected_exclusions", []):
        if quote.lower() not in exclusion_quotes:
            exclusions_match = False
            failures.append(f"Missing expected exclusion quote: {quote!r}")
    for quote in expected.get("forbidden_exclusions", []):
        if quote.lower() in exclusion_quotes:
            exclusions_match = False
            failures.append(f"Unexpected exclusion quote: {quote!r}")

    all_anchored_quotes = confirmed_quotes | unclear_quotes
    for quote in expected.get("forbidden_quotes", []):
        if quote.lower() in all_anchored_quotes:
            failures.append(f"Forbidden quote leaked into findings: {quote!r}")

    # 5. Missing trap suffixes, counts, Decision Debt range, and question checks.
    missing_ids = [item.id for item in first.brief.missing_items]
    for suffix in expected.get("expected_missing_suffixes", []):
        if not any(mid.endswith(f":{suffix}") for mid in missing_ids):
            failures.append(f"Missing expected trap suffix: {suffix}")
    for suffix in expected.get("forbidden_missing_suffixes", []):
        if any(mid.endswith(f":{suffix}") for mid in missing_ids):
            failures.append(f"Forbidden trap suffix present: {suffix}")

    exact_confirmed = expected.get("exact_confirmed_count")
    if exact_confirmed is not None and len(first.brief.confirmed_items) != exact_confirmed:
        failures.append(
            f"Expected {exact_confirmed} confirmed items, "
            f"got {len(first.brief.confirmed_items)}"
        )
    exact_unclear = expected.get("exact_unclear_count")
    if exact_unclear is not None and len(first.brief.unclear_items) != exact_unclear:
        failures.append(
            f"Expected {exact_unclear} unclear items, "
            f"got {len(first.brief.unclear_items)}"
        )

    score = first.decision_debt.score
    if not (expected["debt_min"] <= score <= expected["debt_max"]):
        failures.append(
            f"Decision Debt {score} outside expected range "
            f"[{expected['debt_min']}, {expected['debt_max']}]"
        )

    q_count = len(first.questions)
    if not (expected["min_questions"] <= q_count <= expected["max_questions"]):
        failures.append(
            f"Question count {q_count} outside expected range "
            f"[{expected['min_questions']}, {expected['max_questions']}]"
        )

    top_prio = expected.get("top_question_priority")
    if top_prio is not None and (
        not first.questions or first.questions[0].priority != top_prio
    ):
        failures.append(f"Expected top question priority {top_prio}")

    return CaseResult(
        case_id=case_id,
        passed=not failures,
        archetype_match=archetype_match,
        conflict_match=conflict_match,
        exclusions_match=exclusions_match,
        quotes_grounded=grounded_count,
        quotes_total=len(anchored),
        missing_clean=missing_clean,
        deterministic=deterministic,
        debt_score=score,
        blocker_count=first.decision_debt.blocker_count,
        question_count=q_count,
        latency_ms=round(latency_ms, 2),
        failures=failures,
    )


def run_benchmark(fixture_path: Path = DEFAULT_FIXTURE_PATH) -> dict[str, Any]:
    cases = json.loads(fixture_path.read_text(encoding="utf-8"))

    cold_start = time.perf_counter()
    get_nlp()
    cold_load_ms = round((time.perf_counter() - cold_start) * 1000.0, 2)

    pipeline = BriefPipeline()
    results = [_evaluate_case(pipeline, case) for case in cases]

    latencies = [r.latency_ms for r in results]
    sorted_lat = sorted(latencies)
    p95_idx = max(0, min(len(sorted_lat) - 1, int(0.95 * (len(sorted_lat) - 1) + 0.999)))

    total_quotes = sum(r.quotes_total for r in results)
    grounded_quotes = sum(r.quotes_grounded for r in results)

    return {
        "cases_total": len(results),
        "cases_passed": sum(1 for r in results if r.passed),
        "archetype_accuracy": f"{sum(r.archetype_match for r in results)}/{len(results)}",
        "conflict_accuracy": f"{sum(r.conflict_match for r in results)}/{len(results)}",
        "exclusion_accuracy": f"{sum(r.exclusions_match for r in results)}/{len(results)}",
        "verbatim_grounding": f"{grounded_quotes}/{total_quotes}",
        "missing_clean_rate": f"{sum(r.missing_clean for r in results)}/{len(results)}",
        "determinism_rate": f"{sum(r.deterministic for r in results)}/{len(results)}",
        "spacy_cold_load_ms": cold_load_ms,
        "warm_latency_ms": {
            "mean": round(statistics.mean(latencies), 2),
            "p50": round(statistics.median(latencies), 2),
            "p95": round(sorted_lat[p95_idx], 2),
            "max": round(max(latencies), 2),
        },
        "results": [asdict(r) for r in results],
    }


def _print_markdown_report(report: dict[str, Any]) -> None:
    lat = report["warm_latency_ms"]
    print("# BriefReady Deterministic Benchmark Report\n")
    print(f"- **Cases Passed:** {report['cases_passed']}/{report['cases_total']}")
    print(f"- **Verbatim Quote Grounding:** {report['verbatim_grounding']} (Quote-or-Block Gate)")
    print(f"- **Zero-Hallucination Missing Clean:** {report['missing_clean_rate']}")
    print(f"- **Archetype Classification:** {report['archetype_accuracy']}")
    print(f"- **Conflict Detection:** {report['conflict_accuracy']}")
    print(f"- **Negation / Exclusion Handling:** {report['exclusion_accuracy']}")
    print(f"- **Run-to-Run Determinism:** {report['determinism_rate']}")
    print(f"- **spaCy Cold Load:** {report['spacy_cold_load_ms']} ms")
    print(
        f"- **Warm Pipeline Latency:** mean {lat['mean']} ms | "
        f"p50 {lat['p50']} ms | p95 {lat['p95']} ms | max {lat['max']} ms\n"
    )

    print("| Case | Pass | Grounded | Debt | Blockers | Questions | Latency (ms) |")
    print("|---|---:|---:|---:|---:|---:|---:|")
    for row in report["results"]:
        mark = "PASS" if row["passed"] else "FAIL"
        print(
            f"| `{row['case_id']}` | {mark} | "
            f"{row['quotes_grounded']}/{row['quotes_total']} | "
            f"{row['debt_score']} | {row['blocker_count']} | "
            f"{row['question_count']} | {row['latency_ms']} |"
        )
        for failure in row["failures"]:
            print(f"  - FAILURE: {failure}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run BriefReady's deterministic evaluation benchmark."
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit raw JSON report instead of Markdown summary.",
    )
    args = parser.parse_args()

    report = run_benchmark()
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        _print_markdown_report(report)

    return 0 if report["cases_passed"] == report["cases_total"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
