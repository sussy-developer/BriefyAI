import re
from dataclasses import dataclass

from app.schemas.common import ProjectArchetype, ScopeStatus
from app.schemas.response import FindingItem


@dataclass(frozen=True)
class _DecisionTrap:
    """Domain or universal missing-decision check."""

    trap_id: str
    category: str
    summary: str
    risk_reason: str
    settled_by_categories: frozenset[str] = frozenset()
    allowed_categories: frozenset[str] = frozenset()
    keyword_re: re.Pattern[str] | None = None
    exclusion_re: re.Pattern[str] | None = None


_ARCHETYPE_PATTERNS: dict[ProjectArchetype, tuple[tuple[int, re.Pattern[str]], ...]] = {
    ProjectArchetype.REDESIGN: (
        (
            5,
            re.compile(
                r"\b(?:redesign|rebrand|revamp|overhaul|bug\s*fix(?:es)?|"
                r"fix\s+(?:the\s+|our\s+)?(?:[a-z]+\s+){0,2}bugs?|"
                r"migration|migrate\s+(?:our|the|existing))\b",
                re.IGNORECASE,
            ),
        ),
        (
            3,
            re.compile(
                r"\b(?:existing\s+(?:website|web\s*site|site|store|app)|"
                r"current\s+(?:website|web\s*site|site|store|app)|"
                r"live\s+backup|rollback|broken\s+(?:page|form|checkout|site|app)|"
                r"refactor)\b",
                re.IGNORECASE,
            ),
        ),
        (
            2,
            re.compile(
                r"\b(?:refresh\s+(?:our|the)\s+(?:site|website)|"
                r"moderni[sz]e\s+(?:our|the)|legacy\s+(?:site|app|system))\b",
                re.IGNORECASE,
            ),
        ),
    ),
    ProjectArchetype.ECOMMERCE: (
        (
            4,
            re.compile(
                r"\b(?:e[\s-]?commerce|online\s+(?:store|shop)|shopify|"
                r"woocommerce|shopping\s+cart|add\s+to\s+cart|"
                r"product\s+catalog(?:ue)?|shipping\s+zones?|"
                r"inventory\s+sync|return\s+flow)\b",
                re.IGNORECASE,
            ),
        ),
        (
            3,
            re.compile(
                r"\b(?:cart\s+option|cart|checkout|skus?|cash\s+on\s+delivery|"
                r"gst\s+invoic(?:e|ing)|storefront)\b",
                re.IGNORECASE,
            ),
        ),
        (
            1,
            re.compile(
                r"\b(?:razorpay|stripe|paypal|paytm|upi|cod|products?|shop|store)\b",
                re.IGNORECASE,
            ),
        ),
    ),
    ProjectArchetype.APP: (
        (
            4,
            re.compile(
                r"\b(?:mobile\s+app|web\s+app|ios\s+app|android\s+app|"
                r"react\s+native|flutter|swift|kotlin|saas|native\s+app|"
                r"play\s+store|app\s+store|push\s+notifications?)\b",
                re.IGNORECASE,
            ),
        ),
        (
            3,
            re.compile(
                r"\b(?:ios|android|booking\s+app|chat\s+app|tracking\s+app|"
                r"delivery\s+app|mobile\s+application|web\s+application)\b",
                re.IGNORECASE,
            ),
        ),
        (
            2,
            re.compile(
                r"\b(?:app|application|admin\s+(?:panel|dashboard)|dashboard|"
                r"portal|user\s+(?:login|auth|authentication)|rbac|"
                r"api\s+integration)\b",
                re.IGNORECASE,
            ),
        ),
    ),
    ProjectArchetype.WEBSITE: (
        (
            3,
            re.compile(
                r"\b(?:landing\s+pages?|portfolio\s+(?:website|site)|"
                r"brochure\s+(?:website|site)|company\s+(?:website|site)|"
                r"marketing\s+(?:website|site)|microsite)\b",
                re.IGNORECASE,
            ),
        ),
        (
            2,
            re.compile(
                r"\b(?:website|web\s*site|site|contact\s+form|"
                r"home\s+page|about\s+page)\b",
                re.IGNORECASE,
            ),
        ),
    ),
}

_TIE_BREAK_ORDER: tuple[ProjectArchetype, ...] = (
    ProjectArchetype.REDESIGN,
    ProjectArchetype.ECOMMERCE,
    ProjectArchetype.APP,
    ProjectArchetype.WEBSITE,
)

_UNIVERSAL_TRAPS: tuple[_DecisionTrap, ...] = (
    _DecisionTrap(
        trap_id="deadline",
        category="timeline",
        summary="Target launch deadline",
        risk_reason=(
            "No concrete delivery date or duration is confirmed; schedule "
            "expectations remain open."
        ),
        settled_by_categories=frozenset({"timeline"}),
    ),
    _DecisionTrap(
        trap_id="budget",
        category="budget",
        summary="Budget range and currency",
        risk_reason=(
            "No concrete budget range and currency are confirmed to guide "
            "scope trade-offs."
        ),
        settled_by_categories=frozenset({"budget"}),
    ),
    _DecisionTrap(
        trap_id="content-owner",
        category="responsibility",
        summary="Content, copy, and brand asset ownership",
        risk_reason=(
            "Unclear who will supply final copy, photos, logo, and brand "
            "assets before work starts."
        ),
        allowed_categories=frozenset({"responsibility"}),
        keyword_re=re.compile(
            r"\b(?:content|copy|copywriting|photos?|images?|pictures?|logo|"
            r"brand(?:ing|\s+assets?)|text|assets?|products?|prices?|data)\b",
            re.IGNORECASE,
        ),
    ),
)

_GENERIC_DOD_TRAP = _DecisionTrap(
    trap_id="definition-of-done",
    category="approval",
    summary="Definition of done and final sign-off criteria",
    risk_reason=(
        "No acceptance criteria, final approver, or revision limit is "
        "confirmed to define completion."
    ),
    allowed_categories=frozenset({"approval", "responsibility", "constraint"}),
    keyword_re=re.compile(
        r"\b(?:sign[\s-]?off|approv(?:e|al|es)|acceptance|"
        r"definition\s+of\s+done|revisions?)\b",
        re.IGNORECASE,
    ),
)

_PLAYBOOK_TRAPS: dict[ProjectArchetype, tuple[_DecisionTrap, ...]] = {
    ProjectArchetype.WEBSITE: (
        _DecisionTrap(
            trap_id="web-pages",
            category="deliverable",
            summary="Page count and core page list",
            risk_reason=(
                "Exact page count and required sections are not confirmed, "
                "creating major sizing ambiguity."
            ),
            allowed_categories=frozenset({"deliverable", "constraint"}),
            keyword_re=re.compile(
                r"\b(?:explicit\s+pages|page\s+count|pages?\s*:|landing\s+pages?|"
                r"one[\s-]?page|single[\s-]?page|\d+\s+pages?|"
                r"home\s+page|about\s+page|contact\s+page)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="web-hosting-domain",
            category="constraint",
            summary="Hosting and domain ownership",
            risk_reason=(
                "Unclear who owns or pays for domain registration and hosting "
                "deployment."
            ),
            allowed_categories=frozenset(
                {"constraint", "technology", "responsibility", "exclusion"}
            ),
            keyword_re=re.compile(
                r"\b(?:hosting|domain|dns|vercel|netlify|aws|gcp|azure|server|"
                r"cpanel|webflow|wix|squarespace|shopify|wordpress)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="web-responsive",
            category="constraint",
            summary="Mobile responsiveness and breakpoints",
            risk_reason=(
                "Target screen sizes and mobile responsiveness expectations "
                "are not confirmed."
            ),
            allowed_categories=frozenset({"constraint", "feature", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:responsive|mobile[\s-]?first|breakpoints?|mobile\s+layout)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="web-seo",
            category="feature",
            summary="SEO basics and metadata scope",
            risk_reason=(
                "Unclear whether on-page SEO metadata, sitemap, or analytics "
                "setup is included."
            ),
            allowed_categories=frozenset({"feature", "constraint", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:seo|meta\s*tags?|sitemap|analytics)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="web-form-destination",
            category="feature",
            summary="Contact form destination (email or CRM)",
            risk_reason=(
                "Lead capture destination and spam-protection expectations "
                "are not confirmed."
            ),
            allowed_categories=frozenset(
                {"feature", "technology", "responsibility", "constraint"}
            ),
            keyword_re=re.compile(
                r"\b(?:crm|mailchimp|hubspot|inbox|email\s+(?:notifications?|alerts?)|"
                r"whatsapp\s+(?:chat|alerts?|order)|form\s+destination)\b",
                re.IGNORECASE,
            ),
            exclusion_re=re.compile(r"\bcontact\s+form\b", re.IGNORECASE),
        ),
    ),
    ProjectArchetype.ECOMMERCE: (
        _DecisionTrap(
            trap_id="ecom-payment-gateway",
            category="technology",
            summary="Payment gateway, methods, and transaction fees",
            risk_reason=(
                "Payment provider (UPI/cards/COD/WhatsApp) and gateway fee "
                "ownership are not confirmed."
            ),
            allowed_categories=frozenset({"technology", "feature", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:razorpay|stripe|paypal|paytm|phonepe|cashfree|upi|cod|"
                r"cash\s+on\s+delivery|payment\s+(?:gateway|integration|"
                r"processing|checkout)|whatsapp\s+order)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="ecom-tax-invoicing",
            category="constraint",
            summary="Tax and GST/invoicing rules",
            risk_reason=(
                "Unclear whether tax calculation or automated GST invoicing "
                "must be built."
            ),
            allowed_categories=frozenset({"feature", "constraint", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:gst|tax|vat|invoic(?:e|ing))\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="ecom-shipping-zones",
            category="feature",
            summary="Shipping zones and delivery rates",
            risk_reason=(
                "Delivery regions, flat vs. dynamic shipping rates, and "
                "courier rules are not confirmed."
            ),
            allowed_categories=frozenset({"feature", "constraint", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:shipping|delivery\s+zones?|courier|fulfil?lment|"
                r"local\s+pickup)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="ecom-inventory-sync",
            category="feature",
            summary="Product catalog size and inventory sync",
            risk_reason=(
                "Product count, SKU variants, and stock-sync expectations are "
                "not confirmed."
            ),
            allowed_categories=frozenset({"feature", "constraint", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:inventory|stock|skus?|\d[\d,]*\s+products?|"
                r"product\s+(?:upload|catalog|catalogue|listing))\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="ecom-return-flow",
            category="feature",
            summary="Return, exchange, and refund flow",
            risk_reason=(
                "Post-purchase return, exchange, and refund handling are not "
                "specified."
            ),
            allowed_categories=frozenset({"feature", "constraint", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:return(?:s|\s+flow)?|refund(?:s|\s+flow)?|"
                r"exchange\s+policy|cancellation)\b",
                re.IGNORECASE,
            ),
        ),
    ),
    ProjectArchetype.APP: (
        _DecisionTrap(
            trap_id="app-platforms",
            category="constraint",
            summary="Target platforms (iOS, Android, or Web)",
            risk_reason=(
                "Target operating systems and deployment channels are not "
                "confirmed."
            ),
            allowed_categories=frozenset({"technology", "deliverable", "constraint"}),
            keyword_re=re.compile(
                r"\b(?:ios|android|web\s+app|react\s+native|flutter|swift|"
                r"kotlin|cross[\s-]?platform|desktop)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="app-auth",
            category="feature",
            summary="User login and authentication method",
            risk_reason=(
                "Unclear whether login is required and which auth flow "
                "(email/OTP/OAuth) to build."
            ),
            allowed_categories=frozenset({"feature", "technology", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:auth(?:entication)?|login|sign[\s-]?up|oauth|jwt|sso|"
                r"google\s+auth|password\s+reset)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="app-admin-dashboard",
            category="deliverable",
            summary="Admin dashboard and role permissions",
            risk_reason=(
                "Unclear whether an internal admin panel or role-based access "
                "is part of Phase 1."
            ),
            allowed_categories=frozenset({"deliverable", "feature", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:admin\s*(?:panel|dashboard|portal|console)|dashboard|"
                r"rbac|role[\s-]?based\s+access|cms)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="app-notifications",
            category="feature",
            summary="Push, email, or SMS notifications",
            risk_reason=(
                "Notification channels and trigger rules are not confirmed."
            ),
            allowed_categories=frozenset({"feature", "exclusion"}),
            keyword_re=re.compile(
                r"\b(?:notifications?|push\s+alerts?|email\s+(?:notifications?|"
                r"alerts?|receipts?)|sms\s+alerts?|whatsapp\s+alerts?)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="app-api-costs",
            category="technology",
            summary="Third-party API ownership and recurring costs",
            risk_reason=(
                "Account ownership and recurring billing for external APIs or "
                "cloud services are not confirmed."
            ),
            allowed_categories=frozenset(
                {"constraint", "responsibility", "budget", "exclusion"}
            ),
            keyword_re=re.compile(
                r"\b(?:api\s+(?:cost|costs|billing|key|keys|fees?)|"
                r"third[\s-]?party\s+(?:api|cost|fees?|account)|"
                r"recurring\s+(?:cost|fees?))\b",
                re.IGNORECASE,
            ),
        ),
    ),
    ProjectArchetype.REDESIGN: (
        _DecisionTrap(
            trap_id="redesign-live-backup",
            category="constraint",
            summary="Live backup and rollback plan",
            risk_reason=(
                "Backup and staging steps before editing a live system are "
                "not confirmed."
            ),
            allowed_categories=frozenset(
                {"constraint", "responsibility", "feature", "exclusion"}
            ),
            keyword_re=re.compile(
                r"\b(?:backup|live\s+backup|staging|rollback)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="redesign-access-credentials",
            category="responsibility",
            summary="Existing site, hosting, and repository credentials",
            risk_reason=(
                "Who provides repository, hosting, or CMS access credentials "
                "is not confirmed."
            ),
            allowed_categories=frozenset({"responsibility", "constraint"}),
            keyword_re=re.compile(
                r"\b(?:credentials?|access|repo|repository|github|gitlab|"
                r"cpanel|ftp|ssh|server\s+access)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="redesign-browser-targets",
            category="constraint",
            summary="Target browsers and mobile devices",
            risk_reason=(
                "Supported browsers and mobile viewports for QA verification "
                "are not confirmed."
            ),
            allowed_categories=frozenset({"constraint", "feature"}),
            keyword_re=re.compile(
                r"\b(?:browser|chrome|safari|firefox|edge|responsive|"
                r"mobile[\s-]?first|breakpoints?)\b",
                re.IGNORECASE,
            ),
        ),
        _DecisionTrap(
            trap_id="redesign-definition-of-fixed",
            category="approval",
            summary="Measurable definition of 'fixed' and sign-off criteria",
            risk_reason=(
                "No verifiable acceptance criteria confirm when the redesign "
                "or bug fix is complete."
            ),
            allowed_categories=frozenset({"approval", "responsibility", "constraint"}),
            keyword_re=re.compile(
                r"\b(?:fixed|sign[\s-]?off|approv(?:e|al|es)|acceptance|"
                r"revisions?|benchmark|lighthouse|zero\s+errors?)\b",
                re.IGNORECASE,
            ),
        ),
    ),
}


def detect_archetype(raw_text: str) -> ProjectArchetype:
    """Infer project archetype (Website, E-commerce, App, Redesign) from request wording.

    Owner: Track 2 — Parnavo Goswami.
    """
    if not raw_text or not raw_text.strip():
        return ProjectArchetype.WEBSITE

    scores: dict[ProjectArchetype, int] = dict.fromkeys(ProjectArchetype, 0)
    for archetype, weighted_patterns in _ARCHETYPE_PATTERNS.items():
        for weight, pattern in weighted_patterns:
            if pattern.search(raw_text):
                scores[archetype] += weight

    best_score = max(scores.values())
    if best_score == 0:
        return ProjectArchetype.WEBSITE

    for archetype in _TIE_BREAK_ORDER:
        if scores[archetype] == best_score:
            return archetype
    return ProjectArchetype.WEBSITE


def _finding_haystack(finding: FindingItem) -> str:
    quote = finding.evidence.quote if finding.evidence is not None else ""
    return f"{finding.summary} {quote}"


def _is_trap_settled(
    trap: _DecisionTrap,
    confirmed_findings: list[FindingItem],
) -> bool:
    for finding in confirmed_findings:
        if (
            trap.settled_by_categories
            and finding.category in trap.settled_by_categories
        ):
            return True

        haystack = _finding_haystack(finding)

        if (
            trap.exclusion_re is not None
            and finding.category == "exclusion"
            and trap.exclusion_re.search(haystack)
        ):
            return True

        if (
            trap.keyword_re is not None
            and finding.category in trap.allowed_categories
            and trap.keyword_re.search(haystack)
        ):
            return True

    return False


def audit_missing_decisions(
    archetype: ProjectArchetype,
    verified_findings: list[FindingItem],
) -> list[FindingItem]:
    """Inject domain-specific missing-decision traps omitted from the request.

    Returns only newly identified `ScopeStatus.MISSING` findings (with
    `evidence=None`) without mutating `verified_findings`.

    Owner: Track 2 — Parnavo Goswami.
    """
    confirmed_findings = [
        item for item in verified_findings if item.status == ScopeStatus.CONFIRMED
    ]
    existing_missing_keys = {
        (item.category, item.summary.strip().lower())
        for item in verified_findings
        if item.status == ScopeStatus.MISSING
    }

    traps: list[_DecisionTrap] = list(_UNIVERSAL_TRAPS)
    if archetype != ProjectArchetype.REDESIGN:
        traps.append(_GENERIC_DOD_TRAP)
    traps.extend(_PLAYBOOK_TRAPS[archetype])

    missing_items: list[FindingItem] = []
    for trap in traps:
        if _is_trap_settled(trap, confirmed_findings):
            continue
        key = (trap.category, trap.summary.strip().lower())
        if key in existing_missing_keys:
            continue
        existing_missing_keys.add(key)
        missing_items.append(
            FindingItem(
                id=f"gap-{trap.trap_id}",
                category=trap.category,
                summary=trap.summary,
                status=ScopeStatus.MISSING,
                evidence=None,
                risk_reason=trap.risk_reason,
                is_conflict=False,
            )
        )

    return missing_items
