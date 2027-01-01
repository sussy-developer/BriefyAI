from app.engine.cleaning.thread_cleaner import CleanedSegment, clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import CandidateRequirement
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
        assert item.is_ambiguous is True
        assert item.risk_reason


def test_empty_segments_return_empty_list() -> None:
    assert detect_informal_shorthand([]) == []


def test_explicit_concrete_request_has_no_false_positives() -> None:
    raw = "Build a booking app with login, Stripe checkout, and launch on 2027-02-01."
    assert detect_informal_shorthand([_seg(raw)]) == []


def test_core_urgency_and_plz_asap_no_duplicate_match() -> None:
    raw = "Need this plz asap and live by EOD."
    items = detect_informal_shorthand([_seg(raw)])

    assert [item.phrase for item in items] == ["plz asap", "by EOD"]
    assert all(item.category == "timeline" for item in items)
    _assert_offsets_match(raw, items)


def test_vague_problem_statement_terms_flagged() -> None:
    raw = "Build a modern, simple, user-friendly, professional website quickly."
    items = detect_informal_shorthand([_seg(raw)])

    assert [(item.phrase, item.category) for item in items] == [
        ("modern", "style"),
        ("simple", "style"),
        ("user-friendly", "style"),
        ("professional", "style"),
        ("quickly", "timeline"),
    ]
    _assert_offsets_match(raw, items)


def test_budget_and_affordable_terms_flagged() -> None:
    raw = "Looking for an affordable option, budget is flexible, best price."
    items = detect_informal_shorthand([_seg(raw)])

    assert [item.phrase for item in items] == [
        "affordable",
        "budget is flexible",
        "best price",
    ]
    assert all(item.category == "budget" for item in items)
    _assert_offsets_match(raw, items)


def test_reference_patterns_flagged_without_matching_would_like() -> None:
    raw = "I would like a basic site like Airbnb, or something similar to Linear."
    items = detect_informal_shorthand([_seg(raw)])

    assert [item.phrase for item in items] == [
        "basic site like Airbnb",
        "similar to Linear",
    ]
    assert all(item.category == "reference" for item in items)
    _assert_offsets_match(raw, items)


def test_scope_catchalls_and_effort_minimizers_flagged() -> None:
    raw = (
        "Pages: home, about, etc. "
        "Just a small tweak — should only take a couple hours."
    )
    items = detect_informal_shorthand([_seg(raw)])

    assert [item.phrase for item in items] == [
        "etc.",
        "Just a small tweak",
        "should only take a couple hours",
    ]
    assert all(item.category == "scope" for item in items)
    _assert_offsets_match(raw, items)


def test_approval_ambiguity_phrases_flagged() -> None:
    raw = "I'll know it when I see it, so up to you on layout."
    items = detect_informal_shorthand([_seg(raw)])

    assert [item.phrase for item in items] == [
        "I'll know it when I see it",
        "up to you",
    ]
    assert all(item.category == "approval" for item in items)
    _assert_offsets_match(raw, items)


def test_hinglish_and_benglish_patterns_enabled() -> None:
    raw = (
        "design ta Zara er moto same to same rakhle bhalo. "
        "urgent hai plz asap, budget tight ache."
    )
    items = detect_informal_shorthand([_seg(raw)], hinglish_enabled=True)

    assert [(item.phrase, item.category) for item in items] == [
        ("Zara er moto same to same", "reference"),
        ("urgent hai", "timeline"),
        ("plz asap", "timeline"),
        ("budget tight ache", "budget"),
    ]
    _assert_offsets_match(raw, items)


def test_hinglish_toggle_disables_regional_patterns() -> None:
    raw = "same to same design, jaldi banado, budget tight hai."
    items = detect_informal_shorthand([_seg(raw)], hinglish_enabled=False)

    assert [item.phrase for item in items] == ["budget tight"]
    assert items[0].category == "budget"
    _assert_offsets_match(raw, items)


def test_hindi_and_bengali_regional_cues_detected() -> None:
    raw = "Amazon jaisa app, tumi dekhe nao, sab kuch chahiye."
    items = detect_informal_shorthand([_seg(raw)], hinglish_enabled=True)

    assert [(item.phrase, item.category) for item in items] == [
        ("Amazon jaisa", "reference"),
        ("tumi dekhe nao", "approval"),
        ("sab kuch", "scope"),
    ]
    _assert_offsets_match(raw, items)


def test_etc_does_not_match_inside_words_and_matches_trailing_dot() -> None:
    raw = "Sketch the fetch flow for home, shop, etc."
    items = detect_informal_shorthand([_seg(raw)])

    assert [item.phrase for item in items] == ["etc."]
    _assert_offsets_match(raw, items)


def test_regional_pronouns_do_not_false_match_er_moto() -> None:
    raw = "amar t-shirt brand er jonno store lagbe, tar er moto design."
    assert detect_informal_shorthand([_seg(raw)], hinglish_enabled=True) == []


def test_chained_pipeline_preserves_exact_raw_offsets_and_provenance() -> None:
    raw = (
        "[11:18, 29/12] Rohan: hi bro\r\n"
        "[11:19, 29/12] Rohan: design ta Zara er moto same to same rakhle bhalo\r\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap baniye dao, budget tight ache"
    )
    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)
    items = detect_informal_shorthand(segmented, hinglish_enabled=True)

    assert [item.phrase for item in items] == [
        "Zara er moto same to same",
        "urgent hai",
        "plz asap",
        "budget tight ache",
    ]
    assert items[0].sender == "Rohan"
    assert items[0].timestamp == "11:19, 29/12"
    assert items[3].timestamp == "11:20, 29/12"
    _assert_offsets_match(raw, items)
