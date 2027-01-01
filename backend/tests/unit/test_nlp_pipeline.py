import pytest

from app.engine.cleaning.thread_cleaner import CleanedSegment, clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import (
    CandidateRequirement,
    extract_candidates,
)
from app.engine.extraction.shorthand_pack import detect_informal_shorthand


def _seg(text: str, raw_start: int = 0) -> CleanedSegment:
    return CleanedSegment(
        text=text,
        raw_start=raw_start,
        raw_end=raw_start + len(text),
    )


def _assert_offsets_match(raw_text: str, items: list[CandidateRequirement]) -> None:
    for item in items:
        assert 0 <= item.raw_start < item.raw_end <= len(raw_text)
        assert raw_text[item.raw_start : item.raw_end] == item.phrase


def test_empty_segments_return_empty_list() -> None:
    assert extract_candidates([]) == []


def test_vague_problem_statement_extracts_only_explicit_deliverable() -> None:
    raw = "Build a modern website quickly."
    items = extract_candidates([_seg(raw)])

    assert [(item.category, item.phrase) for item in items] == [
        ("deliverable", "website")
    ]
    assert items[0].is_ambiguous is False
    _assert_offsets_match(raw, items)


def test_handover_ecommerce_razorpay_two_weeks_example() -> None:
    raw = (
        "Build an ecommerce website with Razorpay payment integration "
        "and complete it in two weeks."
    )
    items = extract_candidates([_seg(raw)])

    assert [(item.category, item.phrase) for item in items] == [
        ("deliverable", "ecommerce website"),
        ("technology", "Razorpay"),
        ("feature", "payment integration"),
        ("timeline", "in two weeks"),
    ]
    assert all(not item.is_ambiguous for item in items)
    _assert_offsets_match(raw, items)


def test_explicit_page_label_stops_before_etc() -> None:
    raw = "Pages: home, about, services, etc."
    items = extract_candidates([_seg(raw)])
    shorthand = detect_informal_shorthand([_seg(raw)])

    assert [(item.category, item.phrase) for item in items] == [
        ("deliverable", "Pages: home, about, services")
    ]
    assert [item.phrase for item in shorthand] == ["etc."]
    _assert_offsets_match(raw, items)


def test_comma_page_list_matches_and_skips_greeting_false_positive() -> None:
    raw = "With Home, Shop, and Contact pages plus cart option."
    items = extract_candidates([_seg(raw)])
    assert [(item.category, item.phrase) for item in items] == [
        ("deliverable", "Home, Shop, and Contact pages"),
        ("feature", "cart option"),
    ]
    _assert_offsets_match(raw, items)

    greeting = "Hi, Rohan, contact page"
    greeting_items = extract_candidates([_seg(greeting)])
    assert "Hi, Rohan, contact page" not in [item.phrase for item in greeting_items]


def test_budget_with_currency_is_concrete_and_missing_currency_is_ambiguous() -> None:
    raw_inr = "Budget is Rs. 5000."
    inr_items = extract_candidates([_seg(raw_inr)])
    assert [(i.category, i.phrase, i.is_ambiguous) for i in inr_items] == [
        ("budget", "Rs. 5000", False)
    ]
    _assert_offsets_match(raw_inr, inr_items)

    raw_symbol = "Total cost is ₹15,000 and hosting is $20."
    sym_items = extract_candidates([_seg(raw_symbol)])
    assert [(i.category, i.phrase, i.is_ambiguous) for i in sym_items] == [
        ("budget", "₹15,000", False),
        ("budget", "$20", False),
    ]
    _assert_offsets_match(raw_symbol, sym_items)

    raw_missing = "Budget is 15k."
    missing_items = extract_candidates([_seg(raw_missing)])
    assert [(i.category, i.phrase, i.is_ambiguous) for i in missing_items] == [
        ("budget", "Budget is 15k", True)
    ]
    assert missing_items[0].risk_reason is not None
    _assert_offsets_match(raw_missing, missing_items)


@pytest.mark.parametrize(
    ("raw", "expected_phrase", "expected_ambiguous"),
    [
        ("Launch on 2027-02-01.", "2027-02-01", False),
        ("Target date is Jan 25, 2027.", "Jan 25, 2027", False),
        ("Need this before next Friday.", "before next Friday", True),
        ("Launch by end of Q1.", "end of Q1", True),
        ("Start work after our meeting.", "after our meeting", True),
    ],
)
def test_dates_distinguish_concrete_from_relative(
    raw: str,
    expected_phrase: str,
    expected_ambiguous: bool,
) -> None:
    items = extract_candidates([_seg(raw)])
    timelines = [item for item in items if item.category == "timeline"]

    assert len(timelines) == 1
    assert timelines[0].phrase == expected_phrase
    assert timelines[0].is_ambiguous is expected_ambiguous
    _assert_offsets_match(raw, items)


def test_preserves_negated_features_for_phase_5_filter() -> None:
    raw = "We do not need user authentication or a blog, and no animations."
    items = extract_candidates([_seg(raw)])

    assert [(item.category, item.phrase) for item in items] == [
        ("feature", "user authentication"),
        ("feature", "blog"),
        ("feature", "animations"),
    ]
    _assert_offsets_match(raw, items)


def test_constraints_and_performance_targets_extracted() -> None:
    raw = (
        "Must be mobile-responsive with 15 products, 2 rounds of revisions, "
        "and make sure it loads instantly on mobile."
    )
    items = extract_candidates([_seg(raw)])

    assert [(item.category, item.phrase, item.is_ambiguous) for item in items] == [
        ("constraint", "mobile-responsive", False),
        ("constraint", "15 products", False),
        ("constraint", "2 rounds of revisions", False),
        ("constraint", "loads instantly on mobile", True),
    ]
    _assert_offsets_match(raw, items)


def test_responsibilities_and_already_have_assets_without_question_false_hit() -> None:
    raw = (
        "We already have the logo. "
        "Marketing will send copy. "
        "My co-founder needs to sign off."
    )
    items = extract_candidates([_seg(raw)])
    responsibilities = [item for item in items if item.category == "responsibility"]

    assert len(responsibilities) == 3
    assert any("already have the logo" in r.phrase.lower() for r in responsibilities)
    assert any("send copy" in r.phrase.lower() for r in responsibilities)
    assert any("sign off" in r.phrase.lower() for r in responsibilities)
    assert "logo" not in [i.phrase.lower() for i in items if i.category == "deliverable"]
    _assert_offsets_match(raw, items)

    question = "Who will provide website content?"
    assert extract_candidates([_seg(question)]) == []


def test_chained_rohan_whatsapp_thread_preserves_offsets_and_provenance() -> None:
    raw = (
        "[11:18, 29/12] Rohan: hi bro\r\n"
        "[11:18, 29/12] Rohan: amar t-shirt brand er jonno ekta "
        "modern online store lagbe\r\n"
        "[11:19, 29/12] Rohan: Home, Shop, Contact page thakbe r cart option chai\r\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap baniye dao, budget tight ache"
    )
    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)
    items = extract_candidates(segmented)

    assert [(item.category, item.phrase) for item in items] == [
        ("deliverable", "online store"),
        ("deliverable", "Home, Shop, Contact page"),
        ("feature", "cart option"),
    ]
    assert all(item.sender == "Rohan" for item in items)
    assert items[0].timestamp == "11:18, 29/12"
    assert items[1].timestamp == "11:19, 29/12"
    _assert_offsets_match(raw, items)
