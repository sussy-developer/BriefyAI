import pytest

from app.engine.cleaning.thread_cleaner import CleanedSegment, clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import (
    CandidateRequirement,
    extract_candidates,
)
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import ScopeStatus


def _extract_all(raw: str) -> list[CandidateRequirement]:
    seg = CleanedSegment(text=raw, raw_start=0, raw_end=len(raw))
    return [
        *extract_candidates([seg]),
        *detect_informal_shorthand([seg], hinglish_enabled=True),
    ]


def _by_phrase(
    items: list[CandidateRequirement],
) -> dict[str, CandidateRequirement]:
    return {item.phrase.lower(): item for item in items}


def test_empty_candidates_return_empty_list() -> None:
    assert filter_negations_and_hedges([], raw_text="Build a website.") == []


def test_positive_request_and_may_month_not_flagged_as_hedge() -> None:
    raw = (
        "Build an ecommerce website with Razorpay checkout "
        "and launch on May 10, 2027."
    )
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)

    assert filtered
    assert all(item.category != "exclusion" for item in filtered)
    assert all(not item.is_ambiguous for item in filtered)


def test_explicit_verbal_and_coordinated_negation_marked_as_exclusion() -> None:
    raw = "We do not need user authentication or a blog, and no animations."
    candidates = [
        CandidateRequirement(
            category=item.category,
            summary=item.summary,
            phrase=item.phrase,
            raw_start=item.raw_start,
            raw_end=item.raw_end,
            sender="Rohan",
            timestamp="11:18",
            is_ambiguous=item.is_ambiguous,
            risk_reason=item.risk_reason,
        )
        for item in extract_candidates(
            [CleanedSegment(text=raw, raw_start=0, raw_end=len(raw))]
        )
    ]

    filtered = filter_negations_and_hedges(candidates, raw_text=raw)
    lookup = _by_phrase(filtered)

    for phrase in ("user authentication", "blog", "animations"):
        item = lookup[phrase]
        assert item.category == "exclusion"
        assert item.is_ambiguous is False
        assert item.summary.startswith("Explicitly excluded")
        assert item.sender == "Rohan"
        assert item.timestamp == "11:18"
        assert raw[item.raw_start : item.raw_end] == item.phrase


def test_without_and_exclusion_verbs_mark_only_governed_features() -> None:
    raw = (
        "Build a website without login or signup. "
        "Skip dark mode for now, add a contact form."
    )
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["website"].category == "deliverable"
    assert lookup["website"].is_ambiguous is False
    assert lookup["login"].category == "exclusion"
    assert lookup["signup"].category == "exclusion"
    assert lookup["dark mode"].category == "exclusion"
    assert lookup["contact form"].category == "feature"
    assert lookup["contact form"].is_ambiguous is False


def test_instead_of_excludes_only_replaced_provider() -> None:
    raw = "Use Razorpay instead of Stripe."
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["razorpay"].category == "technology"
    assert lookup["razorpay"].is_ambiguous is False
    assert lookup["stripe"].category == "exclusion"
    assert lookup["stripe"].is_ambiguous is False


def test_direct_contrast_not_excludes_only_negated_item() -> None:
    raw = "Build a website with Razorpay, not Stripe."
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["website"].category == "deliverable"
    assert lookup["razorpay"].category == "technology"
    assert lookup["stripe"].category == "exclusion"


@pytest.mark.parametrize(
    ("raw", "phrase"),
    [
        ("Payment integration may not be needed.", "payment integration"),
        ("We might not need dark mode.", "dark mode"),
        ("We probably don't need a blog.", "blog"),
    ],
)
def test_hedged_negation_becomes_unclear_not_exclusion(
    raw: str,
    phrase: str,
) -> None:
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    item = _by_phrase(filtered)[phrase]

    assert item.category == "feature"
    assert item.is_ambiguous is True
    assert item.risk_reason is not None
    assert "hedged" in item.risk_reason.lower()


def test_hedged_wishlist_and_deferral_flag_only_hedged_clause() -> None:
    raw = (
        "We might want a booking calendar eventually, "
        "and we need Stripe checkout. "
        "Dark mode would be nice if possible. "
        "Maybe add wishlist later."
    )
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["booking calendar"].is_ambiguous is True
    assert lookup["dark mode"].is_ambiguous is True
    assert lookup["wishlist"].is_ambiguous is True
    assert lookup["stripe"].is_ambiguous is False
    assert lookup["checkout"].is_ambiguous is False


def test_correlative_not_only_and_no_template_constraint_not_excluded() -> None:
    raw = "We need not only a website but also a contact form, no template."
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["website"].category == "deliverable"
    assert lookup["website"].is_ambiguous is False
    assert lookup["contact form"].category == "feature"
    assert lookup["contact form"].is_ambiguous is False
    assert lookup["no template"].category == "constraint"
    assert lookup["no template"].is_ambiguous is False


def test_dont_worry_and_separate_clause_responsibility_stay_confirmed() -> None:
    raw = (
        "Don't worry, we will send photos. "
        "We do not need a blog, and we already have the logo."
    )
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["blog"].category == "exclusion"
    assert any(
        "send photos" in item.phrase.lower() and item.category == "responsibility"
        for item in filtered
    )
    assert any(
        "already have the logo" in item.phrase.lower()
        and item.category == "responsibility"
        for item in filtered
    )


def test_fallback_without_raw_text_preserves_contract() -> None:
    constraint = CandidateRequirement(
        category="constraint",
        summary="Constraint: no template",
        phrase="no template",
        raw_start=0,
        raw_end=11,
    )
    hedged = CandidateRequirement(
        category="feature",
        summary="Feature: wishlist",
        phrase="maybe wishlist",
        raw_start=12,
        raw_end=26,
    )

    filtered = filter_negations_and_hedges([constraint, hedged])

    assert filtered[0].category == "constraint"
    assert filtered[0].is_ambiguous is False
    assert filtered[1].category == "feature"
    assert filtered[1].is_ambiguous is True


def test_already_ambiguous_shorthand_preserves_original_reason() -> None:
    raw = "No blog needed, modern website plz asap."
    filtered = filter_negations_and_hedges(_extract_all(raw), raw_text=raw)
    lookup = _by_phrase(filtered)

    assert lookup["blog"].category == "exclusion"
    assert lookup["website"].category == "deliverable"
    assert lookup["modern"].category == "style"
    assert lookup["modern"].is_ambiguous is True
    assert lookup["modern"].risk_reason is not None
    assert "subjective" in lookup["modern"].risk_reason.lower()
    assert lookup["plz asap"].category == "timeline"
    assert lookup["plz asap"].is_ambiguous is True


def test_chained_with_quote_gate_verifies_exclusions_and_offsets() -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the website minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations.\r\n"
        "[11:20, 29/12] Rohan: Payment integration may not be needed. "
        "We already have the logo."
    )
    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)
    candidates = [
        *extract_candidates(segmented),
        *detect_informal_shorthand(segmented, hinglish_enabled=True),
    ]
    filtered = filter_negations_and_hedges(candidates, raw_text=raw)
    findings = verify_candidates(raw, filtered)

    assert any(
        f.category == "exclusion"
        and f.status == ScopeStatus.CONFIRMED
        and f.evidence is not None
        and f.evidence.quote.lower() == "animations"
        for f in findings
    )
    assert any(
        f.category == "feature"
        and f.status == ScopeStatus.CONFIRMED
        and f.evidence is not None
        and "smooth animations" in f.evidence.quote.lower()
        for f in findings
    )
    assert any(
        f.category == "feature"
        and f.status == ScopeStatus.UNCLEAR
        and f.evidence is not None
        and "payment integration" in f.evidence.quote.lower()
        for f in findings
    )
    for finding in findings:
        assert finding.evidence is not None
        assert (
            raw[finding.evidence.start : finding.evidence.end]
            == finding.evidence.quote
        )


def test_segment_boundaries_prevent_cross_clause_hedge_leakage_in_voice_notes() -> None:
    raw = (
        "hi we need a mobile booking app with booking calendar and push notifications "
        "also maybe add dark mode later "
        "actually wait no we do not need a blog and launch before next Friday"
    )
    segmented = segment_voice_transcript(clean_thread(raw))
    candidates = extract_candidates(segmented)
    filtered = filter_negations_and_hedges(
        candidates,
        raw_text=raw,
        segments=segmented,
    )
    lookup = _by_phrase(filtered)

    assert lookup["booking calendar"].is_ambiguous is False
    assert lookup["push notifications"].is_ambiguous is False
    assert lookup["dark mode"].is_ambiguous is True
    assert lookup["blog"].category == "exclusion"
    assert lookup["blog"].is_ambiguous is False
