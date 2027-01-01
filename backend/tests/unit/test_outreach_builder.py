from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import extract_candidates
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.generation.outreach_builder import build_outreach_questions
from app.engine.playbooks.archetypes import (
    audit_missing_decisions,
    detect_archetype,
)
from app.engine.risk.conflict_detector import detect_conflicts
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import OutreachTone, ScopeStatus, TextSpan
from app.schemas.response import FindingItem


def _item(
    item_id: str,
    category: str,
    summary: str,
    status: ScopeStatus = ScopeStatus.CONFIRMED,
    *,
    quote: str | None = None,
    risk_reason: str | None = None,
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
        risk_reason=risk_reason,
        is_conflict=is_conflict,
    )


def _run_through_conflicts(raw: str) -> list[FindingItem]:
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


def test_empty_and_all_confirmed_return_no_questions_and_ready_tones() -> None:
    confirmed = [
        _item("req-001", "deliverable", "Deliverable: website", quote="website"),
        _item(
            "req-002",
            "exclusion",
            "Explicitly excluded (feature): blog",
            quote="blog",
        ),
    ]

    for sample in ([], confirmed):
        questions, outreach = build_outreach_questions(sample)
        assert questions == []
        assert set(outreach.keys()) == set(OutreachTone)
        assert all(text.strip() for text in outreach.values())


def test_max_questions_zero_returns_empty_without_crashing() -> None:
    findings = [
        _item(
            "gap-deadline",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        )
    ]

    questions, outreach = build_outreach_questions(findings, max_questions=0)

    assert questions == []
    assert set(outreach.keys()) == set(OutreachTone)


def test_conflict_pair_deduplicates_into_one_priority_one_question() -> None:
    excl = _item(
        "req-001",
        "exclusion",
        "Explicitly excluded (feature): animations",
        status=ScopeStatus.UNCLEAR,
        quote="animations",
        risk_reason=(
            'Conflict (Inclusion vs. exclusion (animation)): '
            '"animations" (Rohan, 11:18) conflicts with '
            '"smooth animations" (Rohan, 11:19). Confirm which instruction applies.'
        ),
        is_conflict=True,
    )
    incl = _item(
        "req-002",
        "feature",
        "Feature: smooth animations",
        status=ScopeStatus.UNCLEAR,
        quote="smooth animations",
        risk_reason=(
            'Conflict (Inclusion vs. exclusion (animation)): '
            '"smooth animations" (Rohan, 11:19) conflicts with '
            '"animations" (Rohan, 11:18). Confirm which instruction applies.'
        ),
        is_conflict=True,
    )

    questions, outreach = build_outreach_questions([excl, incl])

    assert len(questions) == 1
    assert questions[0].id == "q-001"
    assert questions[0].priority == 1
    assert "animations" in questions[0].prompt
    assert "smooth animations" in questions[0].prompt
    assert len(questions[0].options) >= 3
    for tone_text in outreach.values():
        assert questions[0].prompt in tone_text


def test_unclear_timeline_and_budget_weave_into_missing_traps_without_duplicates() -> None:
    findings = [
        _item(
            "req-001",
            "timeline",
            "Deadline expressed as ASAP",
            status=ScopeStatus.UNCLEAR,
            quote="plz asap",
        ),
        _item(
            "req-002",
            "budget",
            "Regional unquantified budget cue",
            status=ScopeStatus.UNCLEAR,
            quote="budget tight ache",
        ),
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
    ]

    questions, _ = build_outreach_questions(findings, max_questions=5)

    assert len(questions) == 2
    assert '"plz asap"' in questions[0].prompt
    assert '"budget tight ache"' in questions[1].prompt
    assert all(q.priority == 2 for q in questions)


def test_multiple_vague_style_words_group_into_single_question() -> None:
    findings = [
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
            "req-003",
            "style",
            "Subjective design adjective",
            status=ScopeStatus.UNCLEAR,
            quote="user-friendly",
        ),
    ]

    questions, _ = build_outreach_questions(findings)

    assert len(questions) == 1
    assert questions[0].priority == 3
    assert '"modern"' in questions[0].prompt
    assert '"simple"' in questions[0].prompt
    assert '"user-friendly"' in questions[0].prompt


def test_priority_ordering_and_max_questions_cap() -> None:
    findings = [
        _item(
            "gap-web-seo",
            "feature",
            "SEO basics and metadata scope",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "req-001",
            "style",
            "Subjective design adjective",
            status=ScopeStatus.UNCLEAR,
            quote="modern",
        ),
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
            "req-002",
            "feature",
            "Feature: smooth animations",
            status=ScopeStatus.UNCLEAR,
            quote="smooth animations",
            risk_reason=(
                'Conflict (Inclusion vs. exclusion (animation)): '
                '"animations" conflicts with "smooth animations".'
            ),
            is_conflict=True,
        ),
    ]

    questions, _ = build_outreach_questions(findings, max_questions=3)

    assert [q.id for q in questions] == ["q-001", "q-002", "q-003"]
    assert [q.priority for q in questions] == [1, 2, 2]


def test_three_tones_are_distinct_and_render_question_options() -> None:
    findings = [
        _item(
            "gap-ecom-payment-gateway",
            "technology",
            "Payment gateway, methods, and transaction fees",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "gap-deadline",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        ),
    ]

    questions, outreach = build_outreach_questions(findings, max_questions=5)

    assert len(questions) == 2
    assert set(outreach.keys()) == {
        OutreachTone.WHATSAPP,
        OutreachTone.EMAIL,
        OutreachTone.FORMAL,
    }
    assert "(A)" in outreach[OutreachTone.WHATSAPP]
    assert outreach[OutreachTone.EMAIL].startswith("Subject:")
    assert "Option A:" in outreach[OutreachTone.FORMAL]
    assert len({outreach[tone] for tone in OutreachTone}) == 3


def test_does_not_ask_about_confirmed_items_on_full_ecommerce_request() -> None:
    raw = (
        "Build an ecommerce website with Razorpay checkout, GST invoicing, "
        "shipping zones, 15 products, and return flow. "
        "Budget is ₹50,000, launch on 2027-02-01. "
        "We already have the logo. My co-founder needs to sign off."
    )
    findings = _run_through_conflicts(raw)

    questions, outreach = build_outreach_questions(findings)

    assert questions == []
    assert set(outreach.keys()) == set(OutreachTone)


def test_chained_pipeline_rohan_whatsapp_with_conflict_produces_five_questions() -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the online store minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations to every section.\r\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap, budget tight ache."
    )
    findings = _run_through_conflicts(raw)

    questions, outreach = build_outreach_questions(findings, max_questions=5)

    assert 3 <= len(questions) <= 5
    assert questions[0].priority == 1
    assert "animations" in questions[0].prompt.lower()
    assert any("payment gateway" in q.prompt.lower() for q in questions)
    assert any('"urgent hai"' in q.prompt or '"plz asap"' in q.prompt for q in questions)
    assert all(1 <= q.priority <= 5 for q in questions)
    assert all(q.options for q in questions)
    assert all(outreach[tone].strip() for tone in OutreachTone)
