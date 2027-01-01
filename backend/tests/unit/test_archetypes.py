import pytest

from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import extract_candidates
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.playbooks.archetypes import (
    audit_missing_decisions,
    detect_archetype,
)
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.common import ProjectArchetype, ScopeStatus, TextSpan
from app.schemas.response import FindingItem


def _finding(
    finding_id: str,
    category: str,
    summary: str,
    status: ScopeStatus = ScopeStatus.CONFIRMED,
    quote: str | None = None,
) -> FindingItem:
    evidence = (
        TextSpan(start=0, end=len(quote), quote=quote) if quote is not None else None
    )
    return FindingItem(
        id=finding_id,
        category=category,
        summary=summary,
        status=status,
        evidence=evidence,
    )


@pytest.mark.parametrize(
    ("raw_text", "expected"),
    [
        ("", ProjectArchetype.WEBSITE),
        ("Build a modern website quickly.", ProjectArchetype.WEBSITE),
        ("Build a landing page with a contact form.", ProjectArchetype.WEBSITE),
        ("Build an online store with a shopping cart.", ProjectArchetype.ECOMMERCE),
        (
            "Build a React Native mobile app for iOS and Android.",
            ProjectArchetype.APP,
        ),
        (
            "Build a SaaS web app with user login and Stripe billing.",
            ProjectArchetype.APP,
        ),
        (
            "Redesign our existing website and fix checkout bugs.",
            ProjectArchetype.REDESIGN,
        ),
        (
            "Build a portfolio website with bug-free code.",
            ProjectArchetype.WEBSITE,
        ),
    ],
)
def test_detect_archetype_from_wording(
    raw_text: str,
    expected: ProjectArchetype,
) -> None:
    assert detect_archetype(raw_text) == expected


def test_audit_missing_decisions_vague_website_emits_universal_and_website_traps() -> None:
    verified = [
        _finding("req-001", "deliverable", "Deliverable: website", quote="website"),
        _finding(
            "req-002",
            "style",
            "Subjective design adjective",
            status=ScopeStatus.UNCLEAR,
            quote="modern",
        ),
        _finding(
            "req-003",
            "timeline",
            "Vague speed wording",
            status=ScopeStatus.UNCLEAR,
            quote="quickly",
        ),
    ]

    missing = audit_missing_decisions(ProjectArchetype.WEBSITE, verified)
    ids = {item.id for item in missing}

    assert {
        "gap-deadline",
        "gap-budget",
        "gap-content-owner",
        "gap-definition-of-done",
        "gap-web-pages",
        "gap-web-hosting-domain",
        "gap-web-responsive",
        "gap-web-seo",
        "gap-web-form-destination",
    } == ids
    assert all(item.status == ScopeStatus.MISSING for item in missing)
    assert all(item.evidence is None for item in missing)
    assert all(item.risk_reason for item in missing)


def test_audit_missing_decisions_ecommerce_playbook_traps() -> None:
    missing = audit_missing_decisions(ProjectArchetype.ECOMMERCE, [])
    ids = {item.id for item in missing}

    assert {
        "gap-ecom-payment-gateway",
        "gap-ecom-tax-invoicing",
        "gap-ecom-shipping-zones",
        "gap-ecom-inventory-sync",
        "gap-ecom-return-flow",
    }.issubset(ids)


def test_audit_missing_decisions_app_playbook_traps_keep_platform_open_for_generic_mobile() -> None:
    verified = [
        _finding("req-001", "deliverable", "Deliverable: mobile app", quote="mobile app")
    ]
    missing = audit_missing_decisions(ProjectArchetype.APP, verified)
    ids = {item.id for item in missing}

    assert {
        "gap-app-platforms",
        "gap-app-auth",
        "gap-app-admin-dashboard",
        "gap-app-notifications",
        "gap-app-api-costs",
    }.issubset(ids)


def test_audit_missing_decisions_redesign_uses_fixed_trap_without_duplicate_dod() -> None:
    missing = audit_missing_decisions(ProjectArchetype.REDESIGN, [])
    ids = {item.id for item in missing}

    assert "gap-definition-of-done" not in ids
    assert {
        "gap-deadline",
        "gap-budget",
        "gap-content-owner",
        "gap-redesign-live-backup",
        "gap-redesign-access-credentials",
        "gap-redesign-browser-targets",
        "gap-redesign-definition-of-fixed",
    } == ids


def test_confirmed_findings_settle_matching_ecommerce_traps() -> None:
    verified = [
        _finding("req-001", "timeline", "Target date: 2027-02-01", quote="2027-02-01"),
        _finding("req-002", "budget", "Budget stated: ₹50,000", quote="₹50,000"),
        _finding(
            "req-003",
            "responsibility",
            "Client-supplied asset: we already have the logo",
            quote="we already have the logo",
        ),
        _finding(
            "req-004",
            "responsibility",
            "Approval responsibility: co-founder needs to sign off",
            quote="co-founder needs to sign off",
        ),
        _finding("req-005", "technology", "Technology: Razorpay", quote="Razorpay"),
        _finding("req-006", "feature", "Feature: GST invoicing", quote="GST invoicing"),
        _finding("req-007", "feature", "Feature: shipping zones", quote="shipping zones"),
        _finding("req-008", "constraint", "Constraint: 15 products", quote="15 products"),
        _finding("req-009", "feature", "Feature: return flow", quote="return flow"),
    ]

    missing = audit_missing_decisions(ProjectArchetype.ECOMMERCE, verified)
    assert missing == []


def test_unclear_findings_do_not_settle_traps() -> None:
    verified = [
        _finding(
            "req-001",
            "timeline",
            "Relative deadline: before next Friday",
            status=ScopeStatus.UNCLEAR,
            quote="before next Friday",
        ),
        _finding(
            "req-002",
            "budget",
            "Budget stated (currency missing): budget is 15k",
            status=ScopeStatus.UNCLEAR,
            quote="budget is 15k",
        ),
        _finding(
            "req-003",
            "technology",
            "Technology: Razorpay",
            status=ScopeStatus.UNCLEAR,
            quote="Razorpay",
        ),
    ]

    missing_ids = {
        item.id for item in audit_missing_decisions(ProjectArchetype.ECOMMERCE, verified)
    }

    assert {"gap-deadline", "gap-budget", "gap-ecom-payment-gateway"}.issubset(
        missing_ids
    )


def test_confirmed_exclusions_settle_excluded_feature_traps() -> None:
    verified = [
        _finding("req-001", "technology", "Technology: iOS", quote="iOS"),
        _finding(
            "req-002",
            "exclusion",
            "Explicitly excluded (feature): user login",
            quote="user login",
        ),
        _finding(
            "req-003",
            "exclusion",
            "Explicitly excluded (deliverable): admin panel",
            quote="admin panel",
        ),
    ]

    missing_ids = {
        item.id for item in audit_missing_decisions(ProjectArchetype.APP, verified)
    }

    assert "gap-app-platforms" not in missing_ids
    assert "gap-app-auth" not in missing_ids
    assert "gap-app-admin-dashboard" not in missing_ids
    assert "gap-app-notifications" in missing_ids
    assert "gap-app-api-costs" in missing_ids


def test_does_not_mutate_input_and_deduplicates_existing_missing_summary() -> None:
    verified = [
        _finding(
            "req-001",
            "timeline",
            "Target launch deadline",
            status=ScopeStatus.MISSING,
        )
    ]
    snapshot = list(verified)

    missing = audit_missing_decisions(ProjectArchetype.WEBSITE, verified)

    assert verified == snapshot
    assert all(item.id != "gap-deadline" for item in missing)


def test_chained_pipeline_rohan_ecommerce_thread() -> None:
    raw = (
        "[11:18, 29/12] Rohan: hi bro\r\n"
        "[11:18, 29/12] Rohan: amar t-shirt brand er jonno ekta "
        "modern online store lagbe\r\n"
        "[11:19, 29/12] Rohan: Home, Shop, Contact page thakbe r cart option chai\r\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap baniye dao, budget tight ache"
    )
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
    missing_ids = {item.id for item in missing}

    assert archetype == ProjectArchetype.ECOMMERCE
    assert {
        "gap-deadline",
        "gap-budget",
        "gap-content-owner",
        "gap-definition-of-done",
        "gap-ecom-payment-gateway",
        "gap-ecom-tax-invoicing",
        "gap-ecom-shipping-zones",
        "gap-ecom-inventory-sync",
        "gap-ecom-return-flow",
    } == missing_ids
