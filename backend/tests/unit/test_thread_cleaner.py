import pytest

from app.engine.cleaning.thread_cleaner import CleanedSegment, clean_thread


def _assert_offsets_match(raw_text: str, segments: list[CleanedSegment]) -> None:
    for seg in segments:
        assert 0 <= seg.raw_start < seg.raw_end <= len(raw_text)
        assert raw_text[seg.raw_start : seg.raw_end] == seg.text


@pytest.mark.parametrize("raw_text", ["", "   \r\n\t  "])
def test_empty_and_whitespace_return_empty_list(raw_text: str) -> None:
    assert clean_thread(raw_text) == []


def test_plain_text_preserves_exact_offsets_and_crlf() -> None:
    raw = "  Build a modern website.\r\nInclude a contact form.  "

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "Build a modern website.",
        "Include a contact form.",
    ]
    assert all(seg.sender is None and seg.timestamp is None for seg in segments)
    _assert_offsets_match(raw, segments)


def test_bracketed_whatsapp_thread_strips_noise_and_keeps_provenance() -> None:
    raw = (
        "\u200e[11:18, 29/12] Rohan: hi bro\n"
        "[11:18, 29/12] Rohan: Need a modern online store\n"
        "With Home, Shop, and Contact pages\n"
        "[11:19, 29/12] Rohan: <Media omitted>\n"
        "[11:20, 29/12] Rohan: Budget is tight, need it ASAP"
    )

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "Need a modern online store",
        "With Home, Shop, and Contact pages",
        "Budget is tight, need it ASAP",
    ]
    assert segments[0].sender == "Rohan"
    assert segments[0].timestamp == "11:18, 29/12"
    assert segments[1].sender == "Rohan"
    assert segments[1].timestamp == "11:18, 29/12"
    assert segments[2].timestamp == "11:20, 29/12"
    _assert_offsets_match(raw, segments)


def test_dash_whatsapp_export_and_preserves_time_range_text() -> None:
    raw = (
        "29/12/2026, 11:18 AM - Messages and calls are end-to-end encrypted.\n"
        "29/12/2026, 11:19 AM - +91 98765 43210: Need a landing page\n"
        "10:00 - 12:00 is my free time for a call"
    )

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "Need a landing page",
        "10:00 - 12:00 is my free time for a call",
    ]
    assert segments[0].sender == "+91 98765 43210"
    assert segments[0].timestamp == "29/12/2026, 11:19 AM"
    _assert_offsets_match(raw, segments)


def test_whatsapp_system_guard_does_not_drop_real_user_message() -> None:
    raw = "[11:20, 29/12] Rohan: I left out the blog and added a contact form"

    segments = clean_thread(raw)

    assert len(segments) == 1
    assert segments[0].text == "I left out the blog and added a contact form"
    _assert_offsets_match(raw, segments)


def test_email_quoted_reply_and_original_message_are_stripped() -> None:
    raw = (
        "We need a portfolio website with 4 pages.\n"
        "On Mon, Dec 29, 2026 at 10:15 AM Dev <dev@example.com> wrote:\n"
        "> Earlier we discussed a blog.\n"
        ">> Even older thread text.\n"
        "-----Original Message-----\n"
        "From: old@example.com\n"
        "Old quoted requirement that should be ignored."
    )

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "We need a portfolio website with 4 pages."
    ]
    _assert_offsets_match(raw, segments)


def test_forwarded_email_keeps_subject_body_and_strips_metadata() -> None:
    raw = (
        "---------- Forwarded message ---------\n"
        "From: Priya <priya@shop.example>\n"
        "Date: Mon, Dec 29, 2026 at 9:30 AM\n"
        "Subject: E-commerce redesign request\n"
        "To: team@agency.example\n"
        "We need a faster checkout page on mobile."
    )

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "E-commerce redesign request",
        "We need a faster checkout page on mobile.",
    ]
    assert segments[1].sender == "Priya"
    assert segments[1].timestamp == "Mon, Dec 29, 2026 at 9:30 AM"
    _assert_offsets_match(raw, segments)


def test_email_signature_and_footers_stripped_without_dropping_requirements() -> None:
    raw = (
        "Build a booking site for a clinic.\n"
        "From: scratch, no template.\n"
        "Thanks, please finish it by Friday.\n"
        "Sent from my iPhone\n"
        "This email and any attachments are confidential.\n"
        "-- \n"
        "Dr. Sen\n"
        "+91 98000 00000"
    )

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "Build a booking site for a clinic.",
        "From: scratch, no template.",
        "Thanks, please finish it by Friday.",
    ]
    _assert_offsets_match(raw, segments)


def test_greeting_and_signoff_only_stripped_when_standalone() -> None:
    raw = (
        "Hi team,\n"
        "Build a SaaS dashboard with login.\n"
        "Best regards,\n"
        "Please include dark mode."
    )

    segments = clean_thread(raw)

    assert [seg.text for seg in segments] == [
        "Build a SaaS dashboard with login.",
        "Please include dark mode.",
    ]
    _assert_offsets_match(raw, segments)


def test_pure_boilerplate_returns_empty_list() -> None:
    raw = (
        "Hi bro\n"
        "[11:18, 29/12] Rohan: <Media omitted>\n"
        "> Old quoted text\n"
        "Sent from my Android\n"
        "Thanks & regards,"
    )

    assert clean_thread(raw) == []
