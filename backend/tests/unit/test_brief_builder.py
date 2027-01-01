import pytest

from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import extract_candidates
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.generation.brief_builder import build_brief
from app.engine.playbooks.archetypes import (
    audit_missing_decisions,
    detect_archetype,
)
from app.engine.risk.conflict_detector import detect_conflicts
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import ProjectArchetype, ScopeStatus, TextSpan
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


def _run_through_conflicts(raw: str) -> tuple[ProjectArchetype, list[FindingItem]]:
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
    return archetype, detect_conflicts([*verified, *missing])


def test_empty_findings_uses_default_title_and_invents_nothing() -> None:
    brief = build_brief(None, ProjectArchetype.WEBSITE, [])

    assert brief.title == "Website Project Brief (Draft)"
    assert brief.archetype == ProjectArchetype.WEBSITE
    assert brief.confirmed_items == []
    assert brief.unclear_items == []
    assert brief.missing_items == []
    assert brief.deliverables == []


@pytest.mark.parametrize(
    ("archetype", "expected_title"),
    [
        (ProjectArchetype.WEBSITE, "Website Project Brief (Draft)"),
        (ProjectArchetype.ECOMMERCE, "E-commerce Project Brief (Draft)"),
        (ProjectArchetype.APP, "Application Project Brief (Draft)"),
        (ProjectArchetype.REDESIGN, "Redesign / Bug Fix Brief (Draft)"),
    ],
)
def test_default_titles_by_archetype(
    archetype: ProjectArchetype,
    expected_title: str,
) -> None:
    brief = build_brief(None, archetype, [])
    assert brief.title == expected_title


def test_custom_project_name_trimmed_and_blank_falls_back() -> None:
    named = build_brief("  Rohan T-Shirt Store  ", ProjectArchetype.ECOMMERCE, [])
    blank = build_brief("   \t  ", ProjectArchetype.ECOMMERCE, [])

    assert named.title == "Rohan T-Shirt Store"
    assert blank.title == "E-commerce Project Brief (Draft)"


def test_partitions_findings_without_mutating_input() -> None:
    confirmed = _item("req-001", "deliverable", "Deliverable: website", quote="website")
    unclear = _item(
        "req-002",
        "style",
        "Subjective design or quality adjective",
        status=ScopeStatus.UNCLEAR,
        quote="modern",
    )
    missing = _item(
        "gap-deadline",
        "timeline",
        "Target launch deadline",
        status=ScopeStatus.MISSING,
    )
    findings = [confirmed, unclear, missing]
    snapshot = list(findings)

    brief = build_brief("Client Site", ProjectArchetype.WEBSITE, findings)

    assert findings == snapshot
    assert brief.confirmed_items == [confirmed]
    assert brief.unclear_items == [unclear]
    assert brief.missing_items == [missing]


def test_conflicted_finding_cannot_enter_confirmed_and_leads_unclear() -> None:
    non_conflict = _item(
        "req-001",
        "style",
        "Subjective design or quality adjective",
        status=ScopeStatus.UNCLEAR,
        quote="minimal",
    )
    mislabelled_conflict = _item(
        "req-002",
        "feature",
        "Feature: smooth animations",
        status=ScopeStatus.CONFIRMED,
        quote="smooth animations",
        is_conflict=True,
    )

    brief = build_brief(
        None,
        ProjectArchetype.WEBSITE,
        [non_conflict, mislabelled_conflict],
    )

    assert brief.confirmed_items == []
    assert [item.id for item in brief.unclear_items] == ["req-002", "req-001"]
    assert brief.unclear_items[0].status == ScopeStatus.UNCLEAR
    assert mislabelled_conflict.status == ScopeStatus.CONFIRMED
    assert "Smooth animations (To be confirmed — conflict)" in brief.deliverables


def test_confirmed_exclusions_stay_auditable_but_not_in_deliverables() -> None:
    findings = [
        _item("req-001", "deliverable", "Deliverable: website", quote="website"),
        _item(
            "req-002",
            "exclusion",
            "Explicitly excluded (feature): blog",
            quote="blog",
        ),
    ]

    brief = build_brief(None, ProjectArchetype.WEBSITE, findings)

    assert len(brief.confirmed_items) == 2
    assert brief.deliverables == ["Website (Confirmed)"]


def test_deliverables_format_prefixes_preserve_camel_case_and_deduplicate() -> None:
    findings = [
        _item(
            "req-001",
            "deliverable",
            "Explicit pages: Home, Shop, Contact",
            quote="Home, Shop, Contact",
        ),
        _item("req-002", "technology", "Technology reference: iOS", quote="iOS"),
        _item("req-003", "technology", "Technology reference: Razorpay", quote="Razorpay"),
        _item("req-004", "deliverable", "Deliverable: website", quote="website"),
        _item("req-005", "deliverable", "Deliverable: Website", quote="Website"),
    ]

    brief = build_brief("Mobile Store", ProjectArchetype.APP, findings)

    assert brief.deliverables == [
        "Home, Shop, Contact (Confirmed)",
        "iOS (Confirmed)",
        "Razorpay (Confirmed)",
        "Website (Confirmed)",
    ]


def test_unclear_and_missing_scope_items_marked_to_be_confirmed() -> None:
    findings = [
        _item(
            "req-001",
            "style",
            "Subjective design or quality adjective",
            status=ScopeStatus.UNCLEAR,
            quote="modern",
        ),
        _item(
            "req-002",
            "style",
            "Subjective design or quality adjective",
            status=ScopeStatus.UNCLEAR,
            quote="simple",
        ),
        _item(
            "gap-ecom-payment-gateway",
            "technology",
            "Payment gateway, methods, and transaction fees",
            status=ScopeStatus.MISSING,
        ),
        _item(
            "gap-budget",
            "budget",
            "Budget range and currency",
            status=ScopeStatus.MISSING,
        ),
    ]

    brief = build_brief(None, ProjectArchetype.ECOMMERCE, findings)

    assert brief.deliverables == [
        'Subjective design or quality adjective ("modern") (To be confirmed)',
        'Subjective design or quality adjective ("simple") (To be confirmed)',
        "Payment gateway, methods, and transaction fees (To be confirmed)",
    ]


def test_chained_pipeline_vague_website_never_invents_deliverables() -> None:
    archetype, findings = _run_through_conflicts("Build a modern website quickly.")

    brief = build_brief(None, archetype, findings)

    assert brief.archetype == ProjectArchetype.WEBSITE
    assert "Website (Confirmed)" in brief.deliverables
    assert any(
        '"modern"' in entry and "To be confirmed" in entry
        for entry in brief.deliverables
    )
    assert "Page count and core page list (To be confirmed)" in brief.deliverables
    assert "Target launch deadline (To be confirmed)" in brief.deliverables
    assert all(
        "(Confirmed)" not in entry or entry == "Website (Confirmed)"
        for entry in brief.deliverables
    )


def test_chained_pipeline_whatsapp_conflict_blocks_conflicted_deliverable() -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the website minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations to every section.\r\n"
        "[11:20, 29/12] Rohan: Make sure the website loads instantly on mobile."
    )
    archetype, findings = _run_through_conflicts(raw)

    brief = build_brief("Rohan Site", archetype, findings)

    assert brief.title == "Rohan Site"
    assert brief.unclear_items[0].is_conflict is True
    assert brief.deliverables.count("Website (Confirmed)") == 1
    assert "Smooth animations (To be confirmed — conflict)" in brief.deliverables
    assert "Smooth animations (Confirmed)" not in brief.deliverables
