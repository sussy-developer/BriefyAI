import pytest

from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import extract_candidates
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.playbooks.archetypes import (
    audit_missing_decisions,
    detect_archetype,
)
from app.engine.risk.conflict_detector import detect_conflicts
from app.engine.risk.decision_debt import (
    CONFLICT_PENALTY,
    CRITICAL_MISSING_PENALTY,
    MAX_TOP_RISKS,
    MINOR_MISSING_PENALTY,
    UNCLEAR_PENALTY,
    score_decision_debt,
)
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import ScopeStatus, TextSpan
from app.schemas.response import FindingItem


def _item(
    item_id: str,
    category: str,
    summary: str,
    status: ScopeStatus = ScopeStatus.CONFIRMED,
    *,
    quote: str | None = None,
    is_conflict: bool = False,
) -> FindingItem:
    evidence = (
        TextSpan(start=0, end=len(quote), quote=quote) if quote is not None else None
    )
    return FindingItem(
        id=item_id,
        category=category,
        summary=summary,
        status=status,
        evidence=evidence,
        is_conflict=is_conflict,
    )


def _run_stages_through_risk(raw: str) -> list[FindingItem]:
    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)
    candidates = [
        *extract_candidates(segmented),
        *detect_informal_shorthand(segmented, hinglish_enabled=True),
    ]
    filtered = filter_negations_and_hedges(candidates, raw_text=raw)
    verified = verify_candidates(raw, filtered)
    archetype = detect_archetype(raw)
    missing = audit_missing_decisions(archetype, verified)
    return detect_conflicts([*verified, *missing])


def test_empty_findings_return_zero_debt() -> None:
    summary = score_decision_debt([])

    assert summary.score == 0
    assert summary.blocker_count == 0
    assert summary.top_risks == []


def test_all_confirmed_and_exclusions_return_zero_debt() -> None:
    findings = [
        _item("req-001", "deliverable", "Deliverable: website", quote="website"),
        _item(
            "req-002",
            "exclusion",
            "Explicitly excluded (feature): blog",
            quote="blog",
        ),
    ]

    summary = score_decision_debt(findings)

    assert summary.score == 0
    assert summary.blocker_count == 0
    assert summary.top_risks == []


@pytest.mark.parametrize(
    ("finding", "expected_score", "expected_blockers"),
    [
        (
            _item(
                "req-001",
                "feature",
                "Feature: smooth animations",
                status=ScopeStatus.UNCLEAR,
                quote="smooth animations",
                is_conflict=True,
            ),
            CONFLICT_PENALTY,
            1,
        ),
        (
            _item(
                "gap-deadline",
                "timeline",
                "Target launch deadline",
                status=ScopeStatus.MISSING,
            ),
            CRITICAL_MISSING_PENALTY,
            1,
        ),
        (
            _item(
                "gap-ecom-payment-gateway",
                "technology",
                "Payment gateway, methods, and transaction fees",
                status=ScopeStatus.MISSING,
            ),
            CRITICAL_MISSING_PENALTY,
            1,
        ),
        (
            _item(
                "req-002",
                "style",
                "Subjective design adjective",
                status=ScopeStatus.UNCLEAR,
                quote="modern",
            ),
            UNCLEAR_PENALTY,
            0,
        ),
        (
            _item(
                "gap-web-seo",
                "feature",
                "SEO basics and metadata scope",
                status=ScopeStatus.MISSING,
            ),
            MINOR_MISSING_PENALTY,
            0,
        ),
    ],
)
def test_transparent_weights_for_each_severity_bucket(
    finding: FindingItem,
    expected_score: int,
    expected_blockers: int,
) -> None:
    summary = score_decision_debt([finding])

    assert summary.score == expected_score
    assert summary.blocker_count == expected_blockers
    assert len(summary.top_risks) == 1


def test_conflict_with_unclear_status_is_not_double_counted() -> None:
    conflicted = _item(
        "req-001",
        "feature",
        "Feature: animations",
        status=ScopeStatus.UNCLEAR,
        quote="animations",
        is_conflict=True,
    )

    summary = score_decision_debt([conflicted])

    assert summary.score == CONFLICT_PENALTY
    assert summary.score != CONFLICT_PENALTY + UNCLEAR_PENALTY
    assert summary.blocker_count == 1


def test_high_debt_compresses_smoothly_without_freezing_and_caps_at_100() -> None:
    twelve_blockers = [
        _item(
            f"gap-deadline-{i}",
            "timeline",
            f"Critical blocker {i}",
            status=ScopeStatus.MISSING,
        )
        for i in range(12)
    ]
    eleven_blockers = twelve_blockers[:-1]
    extreme_blockers = [
        _item(
            f"gap-deadline-{i}",
            "timeline",
            f"Critical blocker {i}",
            status=ScopeStatus.MISSING,
        )
        for i in range(200)
    ]

    summary_12 = score_decision_debt(twelve_blockers)
    summary_11 = score_decision_debt(eleven_blockers)
    summary_extreme = score_decision_debt(extreme_blockers)

    assert summary_12.score == 90
    assert summary_11.score == 89
    assert summary_11.score < summary_12.score
    assert summary_12.blocker_count == 12
    assert len(summary_12.top_risks) == MAX_TOP_RISKS
    assert summary_extreme.score == 100
    assert summary_extreme.blocker_count == 200


def test_top_risks_prioritized_by_severity_capped_at_five_and_deduplicated() -> None:
    findings = [
        _item("gap-seo", "feature", "SEO basics", status=ScopeStatus.MISSING),
        _item(
            "req-001",
            "style",
            "Subjective design adjective",
            status=ScopeStatus.UNCLEAR,
            quote="modern",
        ),
        _item(
            "req-002",
            "style",
            "Subjective design adjective",
            status=ScopeStatus.UNCLEAR,
            quote="simple",
        ),
        _item(
            "gap-deadline",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "gap-deadline-dup",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "gap-budget",
            "budget",
            "Budget range and currency",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "req-003",
            "feature",
            "Feature: smooth animations",
            status=ScopeStatus.UNCLEAR,
            quote="smooth animations",
            is_conflict=True,
        ),
    ]

    summary = score_decision_debt(findings)

    assert len(summary.top_risks) == MAX_TOP_RISKS
    assert summary.top_risks[0].startswith("Conflict:")
    assert summary.top_risks[1] == "Missing: Target launch deadline"
    assert summary.top_risks[2] == "Missing: Budget range and currency"
    assert summary.top_risks[3] == 'Unclear: Subjective design adjective ("modern")'
    assert summary.top_risks[4] == 'Unclear: Subjective design adjective ("simple")'


def test_resolving_blockers_reduces_score_and_blocker_count() -> None:
    before = [
        _item(
            "gap-deadline",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "gap-budget",
            "budget",
            "Budget range and currency",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "req-001",
            "style",
            "Subjective design adjective",
            status=ScopeStatus.UNCLEAR,
            quote="modern",
        ),
    ]
    after = [
        _item(
            "req-002",
            "timeline",
            "Target date: 2027-02-01",
            status=ScopeStatus.CONFIRMED,
            quote="2027-02-01",
        ),
        before[1],
        before[2],
    ]

    debt_before = score_decision_debt(before)
    debt_after = score_decision_debt(after)

    assert debt_before.score - debt_after.score == CRITICAL_MISSING_PENALTY
    assert debt_before.blocker_count == 2
    assert debt_after.blocker_count == 1


def test_does_not_mutate_input_findings() -> None:
    findings = [
        _item(
            "gap-deadline",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        )
    ]
    snapshot = list(findings)

    score_decision_debt(findings)

    assert findings == snapshot


def test_chained_pipeline_vague_website_vs_clear_ecommerce() -> None:
    vague_findings = _run_stages_through_risk("Build a modern website quickly.")
    clear_findings = _run_stages_through_risk(
        "Build an ecommerce website with Razorpay checkout, GST invoicing, "
        "shipping zones, 15 products, and return flow. "
        "Budget is ₹50,000, launch on 2027-02-01. "
        "We already have the logo. My co-founder needs to sign off."
    )

    vague_debt = score_decision_debt(vague_findings)
    clear_debt = score_decision_debt(clear_findings)

    assert vague_debt.score == 78
    assert vague_debt.blocker_count == 5
    assert clear_debt.score == 0
    assert clear_debt.blocker_count == 0
    assert clear_debt.top_risks == []


def test_chained_whatsapp_conflict_surfaces_conflicts_in_top_risks() -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the website minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations to every section.\r\n"
        "[11:20, 29/12] Rohan: Make sure the website loads instantly on mobile."
    )
    findings = _run_stages_through_risk(raw)
    debt = score_decision_debt(findings)

    assert debt.score > 0
    assert debt.blocker_count >= 3
    assert len(debt.top_risks) == MAX_TOP_RISKS
    assert debt.top_risks[0].startswith("Conflict:")
