from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import extract_candidates
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.risk.conflict_detector import detect_conflicts
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import ScopeStatus, TextSpan
from app.schemas.response import FindingItem


def _item(
    item_id: str,
    category: str,
    quote: str,
    start: int,
    *,
    summary: str | None = None,
    status: ScopeStatus = ScopeStatus.CONFIRMED,
    sender: str | None = "Rohan",
    timestamp: str | None = "11:18",
    risk_reason: str | None = None,
) -> FindingItem:
    return FindingItem(
        id=item_id,
        category=category,
        summary=summary or f"{category}: {quote}",
        status=status,
        evidence=TextSpan(
            start=start,
            end=start + len(quote),
            quote=quote,
            sender=sender,
            timestamp=timestamp,
        ),
        risk_reason=risk_reason,
        is_conflict=False,
    )


def test_empty_and_single_finding_return_unchanged() -> None:
    assert detect_conflicts([]) == []
    single = [_item("req-001", "deliverable", "website", 0)]
    assert detect_conflicts(single) == single


def test_inclusion_vs_exclusion_flags_both_and_preserves_provenance() -> None:
    excluded = _item(
        "req-001",
        "exclusion",
        "animations",
        10,
        summary="Explicitly excluded (feature): animations",
        timestamp="11:18",
        risk_reason="Explicitly excluded ('no') in client request.",
    )
    included = _item(
        "req-002",
        "feature",
        "smooth animations",
        40,
        summary="Feature: smooth animations",
        timestamp="11:19",
    )

    result = detect_conflicts([excluded, included])

    assert len(result) == 2
    assert excluded.is_conflict is False
    assert excluded.status == ScopeStatus.CONFIRMED
    for item in result:
        assert item.status == ScopeStatus.UNCLEAR
        assert item.is_conflict is True
        assert item.risk_reason is not None
        assert "animations" in item.risk_reason
        assert "smooth animations" in item.risk_reason
        assert "11:18" in item.risk_reason
        assert "11:19" in item.risk_reason
    assert "Explicitly excluded ('no')" in (result[0].risk_reason or "")


def test_synonym_auth_exclusion_vs_login_inclusion_detected() -> None:
    excluded = _item("req-001", "exclusion", "user authentication", 0)
    included = _item("req-002", "feature", "login", 50)

    result = detect_conflicts([excluded, included])

    assert all(item.is_conflict for item in result)
    assert all(item.status == ScopeStatus.UNCLEAR for item in result)


def test_page_count_contradiction_detected_and_compatible_list_not_flagged() -> None:
    three = _item("req-001", "deliverable", "three pages", 0)
    five = _item("req-002", "deliverable", "five separate pages", 30)
    conflict_result = detect_conflicts([three, five])
    assert all(item.is_conflict for item in conflict_result)

    matching_list = _item(
        "req-003", "deliverable", "Home, Shop, and Contact pages", 30
    )
    compatible_result = detect_conflicts([three, matching_list])
    assert all(not item.is_conflict for item in compatible_result)

    single_named = _item("req-004", "deliverable", "contact page", 30)
    named_result = detect_conflicts([five, single_named])
    assert all(not item.is_conflict for item in named_result)


def test_timeline_duration_and_calendar_date_conflicts() -> None:
    one_week = _item("req-001", "timeline", "within one week", 0)
    four_weeks = _item("req-002", "timeline", "after four weeks", 30)
    dur_result = detect_conflicts([one_week, four_weeks])
    assert all(item.is_conflict for item in dur_result)

    two_weeks = _item("req-003", "timeline", "in two weeks", 0)
    fourteen_days = _item("req-004", "timeline", "in 14 days", 30)
    assert all(not item.is_conflict for item in detect_conflicts([two_weeks, fourteen_days]))

    feb_date = _item("req-005", "timeline", "2027-02-01", 0)
    mar_date = _item("req-006", "timeline", "2027-03-15", 30)
    assert all(item.is_conflict for item in detect_conflicts([feb_date, mar_date]))

    jan_short = _item("req-007", "timeline", "Jan 25", 0)
    jan_full = _item("req-008", "timeline", "Jan 25, 2027", 30)
    assert all(not item.is_conflict for item in detect_conflicts([jan_short, jan_full]))


def test_budget_conflicts_and_safe_non_conflicts() -> None:
    low_inr = _item("req-001", "budget", "₹15,000", 0)
    high_inr = _item("req-002", "budget", "₹50,000", 30)
    assert all(item.is_conflict for item in detect_conflicts([low_inr, high_inr]))

    usd_same_num = _item("req-003", "budget", "$2,000", 0)
    inr_same_num = _item("req-004", "budget", "₹2,000", 30)
    assert all(item.is_conflict for item in detect_conflicts([usd_same_num, inr_same_num]))

    vague_budget = _item(
        "req-005",
        "budget",
        "budget tight",
        30,
        status=ScopeStatus.UNCLEAR,
    )
    assert all(not item.is_conflict for item in detect_conflicts([low_inr, vague_budget]))

    hosting_usd = _item("req-006", "budget", "$20", 30)
    assert all(not item.is_conflict for item in detect_conflicts([low_inr, hosting_usd]))


def test_compatible_statements_are_never_flagged_as_conflicts() -> None:
    findings = [
        _item("req-001", "technology", "iOS", 0),
        _item("req-002", "technology", "Android", 10),
        _item("req-003", "technology", "Razorpay", 25),
        _item("req-004", "exclusion", "Stripe", 45),
        _item("req-005", "style", "modern", 60, status=ScopeStatus.UNCLEAR),
        _item("req-006", "style", "simple", 75, status=ScopeStatus.UNCLEAR),
        FindingItem(
            id="gap-deadline",
            category="timeline",
            summary="Target launch deadline",
            status=ScopeStatus.MISSING,
            evidence=None,
            risk_reason="No deadline stated.",
        ),
    ]

    result = detect_conflicts(findings)

    assert all(not item.is_conflict for item in result)
    assert result[-1].status == ScopeStatus.MISSING


def test_motion_vs_instant_load_and_custom_vs_clone_tensions() -> None:
    excl_anim = _item("req-001", "exclusion", "animations", 0)
    instant = _item(
        "req-002",
        "constraint",
        "loads instantly on mobile",
        25,
        status=ScopeStatus.UNCLEAR,
    )
    assert all(not item.is_conflict for item in detect_conflicts([excl_anim, instant]))

    incl_anim = _item("req-003", "feature", "smooth animations", 0)
    tension_result = detect_conflicts([incl_anim, instant])
    assert all(item.is_conflict for item in tension_result)

    no_template = _item("req-004", "constraint", "no template", 0)
    clone = _item(
        "req-005",
        "reference",
        "same to same",
        30,
        status=ScopeStatus.UNCLEAR,
    )
    clone_result = detect_conflicts([no_template, clone])
    assert all(item.is_conflict for item in clone_result)


def test_idempotent_when_run_twice_and_ignores_overlapping_spans() -> None:
    overlap_a = _item("req-001", "exclusion", "animations", 10)
    overlap_b = _item("req-002", "feature", "animations", 10)
    assert all(not item.is_conflict for item in detect_conflicts([overlap_a, overlap_b]))

    a = _item("req-001", "timeline", "2027-02-01", 0)
    b = _item("req-002", "timeline", "2027-03-15", 30)
    first_pass = detect_conflicts([a, b])
    second_pass = detect_conflicts(first_pass)
    assert first_pass == second_pass


def test_chained_whatsapp_animation_contradiction_and_performance_tension() -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the website minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations to every section.\r\n"
        "[11:20, 29/12] Rohan: Make sure the website loads instantly on mobile."
    )
    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)
    candidates = [
        *extract_candidates(segmented),
        *detect_informal_shorthand(segmented, hinglish_enabled=True),
    ]
    filtered = filter_negations_and_hedges(candidates, raw_text=raw)
    verified = verify_candidates(raw, filtered)
    resolved = detect_conflicts(verified)

    conflicts = [item for item in resolved if item.is_conflict]
    conflict_quotes = {
        item.evidence.quote.lower() for item in conflicts if item.evidence is not None
    }

    assert {"animations", "smooth animations", "loads instantly on mobile"} == conflict_quotes
    assert all(item.status == ScopeStatus.UNCLEAR for item in conflicts)

    websites = [item for item in resolved if item.category == "deliverable"]
    assert websites
    assert all(not item.is_conflict for item in websites)
