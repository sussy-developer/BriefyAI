import pytest

from app.engine.cleaning.thread_cleaner import CleanedSegment, clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript


def _assert_offsets_match(raw_text: str, segments: list[CleanedSegment]) -> None:
    for seg in segments:
        assert 0 <= seg.raw_start < seg.raw_end <= len(raw_text)
        assert raw_text[seg.raw_start : seg.raw_end] == seg.text


def test_empty_input_returns_empty_list() -> None:
    assert segment_voice_transcript([]) == []


def test_single_clause_remains_unchanged_with_provenance() -> None:
    raw = "Build a modern portfolio site"
    inp = [
        CleanedSegment(
            text=raw,
            raw_start=0,
            raw_end=len(raw),
            sender="Rohan",
            timestamp="11:18",
        )
    ]

    result = segment_voice_transcript(inp)

    assert result == inp
    _assert_offsets_match(raw, result)


def test_run_on_voice_transcript_splits_on_pivots_keeping_pivot_words() -> None:
    raw = (
        "hi we need a modern website with home shop and contact pages "
        "also we need a shopping cart "
        "actually wait no keep it without login "
        "and make sure it loads fast "
        "but we need it before next friday"
    )
    inp = [
        CleanedSegment(
            text=raw,
            raw_start=0,
            raw_end=len(raw),
            sender="Rohan",
            timestamp="11:20",
        )
    ]

    result = segment_voice_transcript(inp)

    assert [seg.text for seg in result] == [
        "hi we need a modern website with home shop and contact pages",
        "also we need a shopping cart",
        "actually wait no keep it without login",
        "and make sure it loads fast",
        "but we need it before next friday",
    ]
    assert all(seg.sender == "Rohan" and seg.timestamp == "11:20" for seg in result)
    _assert_offsets_match(raw, result)


@pytest.mark.parametrize(
    "pivot",
    [
        "scratch that",
        "forget that",
        "ignore that",
        "on second thought",
        "never mind",
    ],
)
def test_revision_pivots_start_new_clauses(pivot: str) -> None:
    raw = f"keep the hero banner dark blue {pivot} use black and white"
    inp = [CleanedSegment(text=raw, raw_start=0, raw_end=len(raw))]

    result = segment_voice_transcript(inp)

    assert [seg.text for seg in result] == [
        "keep the hero banner dark blue",
        f"{pivot} use black and white",
    ]
    _assert_offsets_match(raw, result)


@pytest.mark.parametrize(
    "text",
    [
        "We don't actually need a blog for launch",
        "Build a simple but modern website",
        "Nothing but the best design please",
        "We can also add login later",
        "Please wait for our brand photos",
        "3 pages plus cart",
        "Use Razorpay instead of Stripe",
        "Build a store with razorpay plus shipping zones",
    ],
)
def test_false_positive_phrases_are_not_split(text: str) -> None:
    inp = [CleanedSegment(text=text, raw_start=0, raw_end=len(text))]

    result = segment_voice_transcript(inp)

    assert [seg.text for seg in result] == [text]
    _assert_offsets_match(text, result)


def test_sentence_splits_protect_abbreviations_urls_versions_and_list_markers() -> None:
    raw = (
        "Mr. Sharma needs v2.0 live at shop.example.com for Rs. 5000. "
        "Also add a contact form! No blog needed."
    )
    inp = [CleanedSegment(text=raw, raw_start=0, raw_end=len(raw))]

    result = segment_voice_transcript(inp)

    assert [seg.text for seg in result] == [
        "Mr. Sharma needs v2.0 live at shop.example.com for Rs. 5000.",
        "Also add a contact form!",
        "No blog needed.",
    ]
    _assert_offsets_match(raw, result)


def test_numbered_list_items_and_etc_handled_cleanly() -> None:
    raw_list = "1. Home page. 2. Shop page."
    list_result = segment_voice_transcript(
        [CleanedSegment(text=raw_list, raw_start=0, raw_end=len(raw_list))]
    )
    assert [seg.text for seg in list_result] == ["1. Home page.", "2. Shop page."]
    _assert_offsets_match(raw_list, list_result)

    raw_etc = "Pages: home, about, etc. Also we need login."
    etc_result = segment_voice_transcript(
        [CleanedSegment(text=raw_etc, raw_start=0, raw_end=len(raw_etc))]
    )
    assert [seg.text for seg in etc_result] == [
        "Pages: home, about, etc.",
        "Also we need login.",
    ]
    _assert_offsets_match(raw_etc, etc_result)


def test_separator_punctuation_trimmed_at_pivot_boundary() -> None:
    raw = "Keep it minimal, actually add animations — by the way, client sends logo"
    inp = [CleanedSegment(text=raw, raw_start=0, raw_end=len(raw))]

    result = segment_voice_transcript(inp)

    assert [seg.text for seg in result] == [
        "Keep it minimal",
        "actually add animations",
        "by the way, client sends logo",
    ]
    _assert_offsets_match(raw, result)


def test_short_clause_after_comma_still_splits_on_revision_pivot() -> None:
    raw = "Skip login, forget that we need login"
    inp = [CleanedSegment(text=raw, raw_start=0, raw_end=len(raw))]

    result = segment_voice_transcript(inp)

    assert [seg.text for seg in result] == [
        "Skip login",
        "forget that we need login",
    ]
    _assert_offsets_match(raw, result)


def test_chained_with_clean_thread_preserves_nonzero_raw_offsets() -> None:
    raw = (
        "[11:18, 29/12] Rohan: hi bro\r\n"
        "[11:19, 29/12] Rohan: Keep it minimal, no animations. "
        "Actually, add smooth animations to every section\r\n"
        "[11:20, 29/12] Priya: Also we need Stripe plus we want email receipts"
    )

    cleaned = clean_thread(raw)
    segmented = segment_voice_transcript(cleaned)

    assert [seg.text for seg in segmented] == [
        "Keep it minimal, no animations.",
        "Actually, add smooth animations to every section",
        "Also we need Stripe",
        "plus we want email receipts",
    ]
    assert segmented[0].sender == "Rohan"
    assert segmented[1].sender == "Rohan"
    assert segmented[1].timestamp == "11:19, 29/12"
    assert segmented[2].sender == "Priya"
    assert segmented[3].sender == "Priya"
    assert segmented[3].timestamp == "11:20, 29/12"
    _assert_offsets_match(raw, segmented)
