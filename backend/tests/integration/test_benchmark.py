import json
from pathlib import Path
from typing import Any

import pytest

from app.engine.pipeline import BriefPipeline
from scripts.run_benchmark import DEFAULT_FIXTURE_PATH, _evaluate_case, run_benchmark

_CASES: list[dict[str, Any]] = json.loads(
    Path(DEFAULT_FIXTURE_PATH).read_text(encoding="utf-8")
)


@pytest.mark.parametrize(
    "case",
    _CASES,
    ids=[case["id"] for case in _CASES],
)
def test_benchmark_case_passes_all_invariants(case: dict[str, Any]) -> None:
    pipeline = BriefPipeline()
    result = _evaluate_case(pipeline, case)

    assert result.passed, f"{result.case_id} failed: {result.failures}"
    assert result.quotes_grounded == result.quotes_total
    assert result.missing_clean is True
    assert result.deterministic is True


def test_benchmark_suite_reports_perfect_grounding_and_accuracy() -> None:
    report = run_benchmark(DEFAULT_FIXTURE_PATH)

    assert report["cases_total"] == 10
    assert report["cases_passed"] == 10
    assert report["archetype_accuracy"] == "10/10"
    assert report["conflict_accuracy"] == "10/10"
    assert report["exclusion_accuracy"] == "10/10"
    assert report["determinism_rate"] == "10/10"
    grounded, total = (int(x) for x in report["verbatim_grounding"].split("/"))
    assert total > 0
    assert grounded == total
