import pytest

from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import (
    CandidateRequirement,
    extract_candidates,
)
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import ScopeStatus


def _cand(
    category: str,
    phrase: str,
    raw_start: int = 0,
    raw_end: int | None = None,
    *,
    summary: str | None = None,
    is_ambiguous: bool = False,
    risk_reason: str | None = None,
    sender: str | None = None,
    timestamp: str | None = None,
) -> CandidateRequirement:
    end = raw_start + len(phrase) if raw_end is None else raw_end
    return CandidateRequirement(
        category=category,
        summary=summary or f"{category}: {phrase}",
        phrase=phrase,
        raw_start=raw_start,
        raw_end=end,
        sender=sender,
        timestamp=timestamp,
        is_ambiguous=is_ambiguous,
        risk_reason=risk_reason,
    )


def test_empty_candidates_return_empty_list() -> None:
    assert verify_candidates("Build a website.", []) == []


def test_empty_raw_text_blocks_all_candidates() -> None:
    findings = verify_candidates("", [_cand("deliverable", "website")])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.MISSING
    assert findings[0].evidence is None
    assert findings[0].risk_reason is not None
    assert "Blocked by Quote Gate" in findings[0].risk_reason


def test_exact_offsets_verify_confirmed_and_unclear_with_provenance() -> None:
    raw = "Build a modern website quickly."
    c_mod = _cand(
        "style",
        "modern",
        raw.index("modern"),
        is_ambiguous=True,
        risk_reason="Subjective term.",
        sender="Rohan",
        timestamp="11:18",
    )
    c_web = _cand(
        "deliverable",
        "website",
        raw.index("website"),
        sender="Rohan",
        timestamp="11:18",
    )

    findings = verify_candidates(raw, [c_web, c_mod])

    assert [f.id for f in findings] == ["req-001", "req-002"]
    assert findings[0].status == ScopeStatus.UNCLEAR
    assert findings[0].risk_reason == "Subjective term."
    assert findings[1].status == ScopeStatus.CONFIRMED
    assert findings[1].is_conflict is False
    for finding in findings:
        assert finding.evidence is not None
        assert raw[finding.evidence.start : finding.evidence.end] == finding.evidence.quote
        assert finding.evidence.sender == "Rohan"
        assert finding.evidence.timestamp == "11:18"


def test_tier1_trims_outer_whitespace_keeping_exact_raw_offsets() -> None:
    raw = "Build a  modern  website."
    padded = "  modern  "
    start = raw.index(padded)
    findings = verify_candidates(raw, [_cand("style", padded, start, is_ambiguous=True)])

    assert len(findings) == 1
    assert findings[0].evidence is not None
    assert findings[0].evidence.quote == "modern"
    assert raw[findings[0].evidence.start : findings[0].evidence.end] == "modern"


def test_unclear_candidate_without_risk_reason_gets_default_message() -> None:
    raw = "Make it simple."
    findings = verify_candidates(
        raw,
        [_cand("style", "simple", raw.index("simple"), is_ambiguous=True)],
    )

    assert findings[0].status == ScopeStatus.UNCLEAR
    assert findings[0].risk_reason is not None


def test_tier2_recovers_drifted_offset_and_picks_nearest_occurrence() -> None:
    raw = "We need a website first, then another website later."
    first_idx = raw.index("website")
    second_idx = raw.index("website", first_idx + 1)

    findings = verify_candidates(raw, [_cand("deliverable", "website", raw_start=35)])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.CONFIRMED
    assert findings[0].evidence is not None
    assert findings[0].evidence.start == second_idx
    assert findings[0].evidence.end == second_idx + len("website")
    assert findings[0].evidence.quote == "website"


def test_tier2_case_insensitive_recovery_emits_verbatim_raw_case() -> None:
    raw = "Integrate Razorpay checkout."
    findings = verify_candidates(raw, [_cand("technology", "razorpay", raw_start=0)])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.CONFIRMED
    assert findings[0].evidence is not None
    assert findings[0].evidence.quote == "Razorpay"


def test_tier2_refuses_word_cutting_substring_match() -> None:
    raw = "We are modernizing our old tool."
    findings = verify_candidates(raw, [_cand("style", "modern", raw_start=0)])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.MISSING
    assert findings[0].evidence is None


@pytest.mark.parametrize(
    "phrase",
    [
        "e-comerce website",
        "ecommerce website",
    ],
)
def test_tier3_recovers_minor_typo_and_hyphen_variation_verbatim(phrase: str) -> None:
    raw = "Build an e-commerce website."
    findings = verify_candidates(raw, [_cand("deliverable", phrase, raw_start=0)])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.CONFIRMED
    assert findings[0].evidence is not None
    assert findings[0].evidence.quote == "e-commerce website"


@pytest.mark.parametrize(
    ("raw", "phrase"),
    [
        ("Build a modern website quickly.", "Razorpay checkout"),
        ("Build a modern website quickly.", "two weeks"),
        ("Build a modern website quickly.", ""),
        ("Build a modern website quickly.", "   "),
        ("Look at that part.", "cart"),
    ],
)
def test_unanchored_and_hallucinated_candidates_downgraded_to_missing(
    raw: str,
    phrase: str,
) -> None:
    findings = verify_candidates(raw, [_cand("feature", phrase)])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.MISSING
    assert findings[0].evidence is None
    assert findings[0].risk_reason is not None


@pytest.mark.parametrize(
    "hallucinated_phrase",
    [
        "2027-01-20",
        "Jan 25, 2027",
        "$6,000",
    ],
)
def test_fuzzy_gate_blocks_digit_and_date_mismatches(
    hallucinated_phrase: str,
) -> None:
    raw = "Launch on 2027-01-10. Target date is Jan 15, 2027. Budget is $5,000."
    findings = verify_candidates(raw, [_cand("timeline", hallucinated_phrase)])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.MISSING
    assert findings[0].evidence is None


def test_fuzzy_gate_blocks_single_word_swap_in_long_phrase() -> None:
    raw = "Build a website with a logo."
    findings = verify_candidates(
        raw,
        [_cand("feature", "Build a website with a blog")],
    )

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.MISSING
    assert findings[0].evidence is None


def test_duplicate_same_span_keeps_unclear_conservatively() -> None:
    raw = "Budget is 15k."
    start = raw.index("Budget is 15k")
    confirmed = _cand("budget", "Budget is 15k", start, is_ambiguous=False)
    unclear = _cand(
        "budget",
        "Budget is 15k",
        start,
        is_ambiguous=True,
        risk_reason="Currency missing.",
    )

    findings = verify_candidates(raw, [confirmed, unclear])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.UNCLEAR
    assert findings[0].risk_reason == "Currency missing."


def test_duplicate_blocked_missing_candidates_deduplicated() -> None:
    raw = "Build a website."
    first = _cand("feature", "payment gateway", summary="Missing payment gateway")
    second = _cand("feature", "payment gateway", summary="Missing payment gateway")

    findings = verify_candidates(raw, [first, second])

    assert len(findings) == 1
    assert findings[0].status == ScopeStatus.MISSING


def test_chained_pipeline_verifies_all_real_extracted_findings() -> None:
    raw = (
        "[11:18, 29/12] Rohan: hi bro\r\n"
        "[11:18, 29/12] Rohan: Build a modern ecommerce website with Razorpay.\r\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap, budget is 15k."
    )
    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)
    candidates = [
        *extract_candidates(segmented),
        *detect_informal_shorthand(segmented, hinglish_enabled=True),
    ]
    findings = verify_candidates(raw, candidates)

    assert findings
    assert all(f.status != ScopeStatus.MISSING for f in findings)
    for finding in findings:
        assert finding.evidence is not None
        assert (
            raw[finding.evidence.start : finding.evidence.end]
            == finding.evidence.quote
        )
