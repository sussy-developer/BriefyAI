from app.engine.pipeline import BriefPipeline
from app.schemas.common import OutreachTone, ProjectArchetype, ScopeStatus
from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse


def _assert_all_evidence_verbatim(response: AnalyzeResponse) -> None:
    anchored = [*response.brief.confirmed_items, *response.brief.unclear_items]
    for item in anchored:
        assert item.evidence is not None
        assert (
            response.raw_text[item.evidence.start : item.evidence.end]
            == item.evidence.quote
        )
    for item in response.brief.missing_items:
        assert item.status == ScopeStatus.MISSING
        assert item.evidence is None


def test_analyze_vague_request_separates_confirmed_unclear_and_missing() -> None:
    pipeline = BriefPipeline()
    payload = AnalyzeRequest(raw_text="Build a modern website quickly.")

    result = pipeline.analyze(payload)

    assert result.archetype == ProjectArchetype.WEBSITE
    assert result.brief.archetype == ProjectArchetype.WEBSITE
    assert result.brief.title == "Website Project Brief (Draft)"
    assert any(
        item.evidence is not None and item.evidence.quote.lower() == "website"
        for item in result.brief.confirmed_items
    )
    unclear_quotes = {
        item.evidence.quote.lower()
        for item in result.brief.unclear_items
        if item.evidence is not None
    }
    assert {"modern", "quickly"}.issubset(unclear_quotes)
    assert result.brief.missing_items
    assert result.decision_debt.score == 78
    assert result.decision_debt.blocker_count == 5
    assert 3 <= len(result.questions) <= 5
    assert set(result.outreach_by_tone.keys()) == set(OutreachTone)
    _assert_all_evidence_verbatim(result)


def test_analyze_complete_ecommerce_request_achieves_zero_debt() -> None:
    pipeline = BriefPipeline()
    raw = (
        "Build an ecommerce website with Razorpay checkout, GST invoicing, "
        "shipping zones, 15 products, and return flow. "
        "Budget is ₹50,000, launch on 2027-02-01. "
        "We already have the logo. My co-founder needs to sign off."
    )

    result = pipeline.analyze(
        AnalyzeRequest(raw_text=raw, project_name="Complete Store")
    )

    assert result.archetype == ProjectArchetype.ECOMMERCE
    assert result.brief.title == "Complete Store"
    assert result.brief.missing_items == []
    assert result.decision_debt.score == 0
    assert result.decision_debt.blocker_count == 0
    assert result.questions == []
    assert set(result.outreach_by_tone.keys()) == set(OutreachTone)
    _assert_all_evidence_verbatim(result)


def test_analyze_whatsapp_thread_conflict_and_hinglish_toggle() -> None:
    pipeline = BriefPipeline()
    raw = (
        "[11:18, 29/12] Rohan: Keep the online store minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations to every section.\r\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap, budget tight ache."
    )

    with_hinglish = pipeline.analyze(
        AnalyzeRequest(raw_text=raw, hinglish_pack_enabled=True)
    )
    without_hinglish = pipeline.analyze(
        AnalyzeRequest(raw_text=raw, hinglish_pack_enabled=False)
    )

    assert with_hinglish.archetype == ProjectArchetype.ECOMMERCE
    assert any(item.is_conflict for item in with_hinglish.brief.unclear_items)
    assert with_hinglish.questions[0].priority == 1

    quotes_with = {
        item.evidence.quote.lower()
        for item in with_hinglish.brief.unclear_items
        if item.evidence is not None
    }
    quotes_without = {
        item.evidence.quote.lower()
        for item in without_hinglish.brief.unclear_items
        if item.evidence is not None
    }
    assert "urgent hai" in quotes_with
    assert "urgent hai" not in quotes_without
    assert "plz asap" in quotes_without
    _assert_all_evidence_verbatim(with_hinglish)
    _assert_all_evidence_verbatim(without_hinglish)


def test_analyze_respects_archetype_override() -> None:
    pipeline = BriefPipeline()
    payload = AnalyzeRequest(
        raw_text="Build a modern website quickly.",
        archetype_override=ProjectArchetype.APP,
    )

    result = pipeline.analyze(payload)

    assert result.archetype == ProjectArchetype.APP
    assert result.brief.archetype == ProjectArchetype.APP
    assert any(
        item.id.endswith(":gap-app-platforms") for item in result.brief.missing_items
    )


def test_analyze_voice_note_mode_preserves_offsets_and_exclusions() -> None:
    pipeline = BriefPipeline()
    raw = (
        "hi we need a modern website with home shop and contact pages "
        "also we need a shopping cart "
        "actually wait no keep it without login"
    )

    result = pipeline.analyze(
        AnalyzeRequest(raw_text=raw, voice_note_mode=True)
    )

    assert any(
        item.category == "exclusion"
        and item.evidence is not None
        and item.evidence.quote.lower() == "login"
        for item in result.brief.confirmed_items
    )
    assert any(
        item.evidence is not None and item.evidence.quote.lower() == "shopping cart"
        for item in result.brief.confirmed_items
    )
    _assert_all_evidence_verbatim(result)


def test_analyze_handles_pure_boilerplate_without_crashing_or_inventing() -> None:
    pipeline = BriefPipeline()

    result = pipeline.analyze(AnalyzeRequest(raw_text="Hi bro\nThanks & regards,"))

    assert result.archetype == ProjectArchetype.WEBSITE
    assert result.brief.confirmed_items == []
    assert result.brief.unclear_items == []
    assert result.brief.missing_items
    assert result.decision_debt.score > 0
    assert result.questions


def test_analyze_ignores_quoted_email_reply_during_archetype_detection() -> None:
    pipeline = BriefPipeline()
    raw = (
        "We need a simple portfolio website with 3 pages.\n"
        "On Mon, Dec 29, 2026 at 10:15 AM Dev <dev@example.com> wrote:\n"
        "> Earlier we discussed an ecommerce online store with Shopify and cart."
    )

    result = pipeline.analyze(AnalyzeRequest(raw_text=raw))

    assert result.archetype == ProjectArchetype.WEBSITE
    _assert_all_evidence_verbatim(result)


def test_analyze_generates_unique_prefixed_ids_across_consecutive_runs() -> None:
    pipeline = BriefPipeline()
    payload = AnalyzeRequest(raw_text="Build a modern website quickly.")

    first = pipeline.analyze(payload)
    second = pipeline.analyze(payload)

    assert first.project_id != second.project_id
    first_item_ids = {
        item.id
        for item in (
            *first.brief.confirmed_items,
            *first.brief.unclear_items,
            *first.brief.missing_items,
        )
    }
    second_item_ids = {
        item.id
        for item in (
            *second.brief.confirmed_items,
            *second.brief.unclear_items,
            *second.brief.missing_items,
        )
    }
    assert first_item_ids.isdisjoint(second_item_ids)
    assert all(item_id.startswith(f"{first.project_id}:") for item_id in first_item_ids)

    first_q_ids = {q.id for q in first.questions}
    second_q_ids = {q.id for q in second.questions}
    assert first_q_ids.isdisjoint(second_q_ids)
    assert all(q_id.startswith(f"{first.project_id}:") for q_id in first_q_ids)


def test_analyze_preserves_original_whitespace_and_verbatim_offsets() -> None:
    pipeline = BriefPipeline()
    raw = "   Build a modern website with a contact form.   "

    result = pipeline.analyze(AnalyzeRequest(raw_text=raw))

    assert result.raw_text == raw
    _assert_all_evidence_verbatim(result)
