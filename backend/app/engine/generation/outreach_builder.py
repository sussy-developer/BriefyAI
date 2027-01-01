import re
from dataclasses import dataclass

from app.engine.risk.decision_debt import (
    CRITICAL_MISSING_CATEGORIES,
    CRITICAL_MISSING_TRAP_IDS,
)
from app.schemas.common import OutreachTone, ScopeStatus
from app.schemas.response import BlockerQuestion, FindingItem

_CONFLICT_REASON_RE = re.compile(
    r"Conflict\s*\((?P<label>(?:[^()]+|\([^()]*\))+)\):\s*"
    r"(?P<cite_a>\"[^\"]+\"(?:\s*\([^)]+\))?)\s+conflicts\s+with\s+"
    r"(?P<cite_b>\"[^\"]+\"(?:\s*\([^)]+\))?)",
    re.IGNORECASE,
)
_QUOTE_EXTRACT_RE = re.compile(r'"([^"]+)"')
_OPTION_LETTERS = ("A", "B", "C", "D", "E")


@dataclass(frozen=True)
class _QuestionTemplate:
    prompt: str
    options: tuple[str, ...]
    weave_category: str | None = None


@dataclass(frozen=True)
class _QuestionCandidate:
    priority: int
    order: int
    dedup_key: str
    prompt: str
    options: tuple[str, ...]


_TRAP_TEMPLATES: dict[str, _QuestionTemplate] = {
    "gap-deadline": _QuestionTemplate(
        prompt="What concrete launch date or delivery window are you targeting?",
        options=(
            "Within 1-2 weeks",
            "3-4 weeks",
            "1-2 months",
            "Flexible — share target date",
        ),
        weave_category="timeline",
    ),
    "gap-budget": _QuestionTemplate(
        prompt="What budget range and currency should we plan around?",
        options=(
            "Entry / starter budget (share range)",
            "Mid-range full Phase 1 build",
            "Flexible — share phased estimate",
        ),
        weave_category="budget",
    ),
    "gap-content-owner": _QuestionTemplate(
        prompt="Who will provide the final copy, logo, and brand/product photos?",
        options=(
            "Client provides all final assets",
            "Client shares rough notes; builder polishes",
            "Builder sources/writes content",
        ),
    ),
    "gap-definition-of-done": _QuestionTemplate(
        prompt=(
            "Who gives final sign-off, and how many revision rounds should we include?"
        ),
        options=(
            "1-2 revision rounds with one approver",
            "Up to 3 revision rounds",
            "Milestone-based sign-off",
        ),
        weave_category="approval",
    ),
    "gap-web-pages": _QuestionTemplate(
        prompt="Which exact pages should be included in Phase 1?",
        options=(
            "Single landing page",
            "3-5 core pages (Home, About, Services, Contact)",
            "6+ custom pages — list them",
        ),
    ),
    "gap-web-hosting-domain": _QuestionTemplate(
        prompt="Who will own and pay for the domain name and hosting?",
        options=(
            "Client already has domain & hosting",
            "Client will purchase under their own account",
            "Need setup help with managed hosting",
        ),
    ),
    "gap-web-responsive": _QuestionTemplate(
        prompt="Which device breakpoints must be prioritized for launch?",
        options=(
            "Mobile-first + desktop (standard)",
            "Desktop-first with basic mobile support",
            "Full desktop, tablet & mobile QA",
        ),
    ),
    "gap-web-seo": _QuestionTemplate(
        prompt="What level of SEO and analytics setup do you need in Phase 1?",
        options=(
            "Basic meta tags & sitemap",
            "Basic SEO + analytics tracking",
            "Not needed for initial launch",
        ),
    ),
    "gap-web-form-destination": _QuestionTemplate(
        prompt="Where should contact form submissions be delivered?",
        options=(
            "Client email inbox",
            "WhatsApp redirect / notification",
            "CRM or spreadsheet integration",
        ),
    ),
    "gap-ecom-payment-gateway": _QuestionTemplate(
        prompt=(
            "Which payment gateway/methods should we integrate, "
            "and who covers gateway fees?"
        ),
        options=(
            "Razorpay / UPI + cards (client account)",
            "Stripe / PayPal (international)",
            "Cash on Delivery (COD) or WhatsApp orders only",
        ),
    ),
    "gap-ecom-tax-invoicing": _QuestionTemplate(
        prompt="Do you need automated tax calculation or GST invoicing at checkout?",
        options=(
            "Tax-inclusive prices (no automated invoice)",
            "Automated GST/tax calculation + invoice",
            "Not needed in Phase 1",
        ),
    ),
    "gap-ecom-shipping-zones": _QuestionTemplate(
        prompt="How should shipping rates and delivery zones work?",
        options=(
            "Flat rate or free shipping",
            "Zone or weight-based rates",
            "Local pickup / manual courier coordination",
        ),
    ),
    "gap-ecom-inventory-sync": _QuestionTemplate(
        prompt=(
            "Roughly how many products/SKUs will launch, "
            "and do you need live inventory sync?"
        ),
        options=(
            "Under 25 products (manual updates)",
            "25-100 products with basic stock counts",
            "100+ SKUs or external inventory sync",
        ),
    ),
    "gap-ecom-return-flow": _QuestionTemplate(
        prompt="How should returns, exchanges, and refunds be handled?",
        options=(
            "Policy page + manual email/WhatsApp support",
            "Self-serve return/refund flow in account",
            "No returns / final sale",
        ),
    ),
    "gap-app-platforms": _QuestionTemplate(
        prompt="Which target platforms do you need for the first release?",
        options=(
            "Web app only",
            "Android only",
            "iOS + Android (cross-platform)",
            "Web + Mobile",
        ),
    ),
    "gap-app-auth": _QuestionTemplate(
        prompt="Do users need accounts/login, and which sign-in method do you prefer?",
        options=(
            "Email + password",
            "Phone OTP or Google Sign-In",
            "No user login needed in Phase 1",
        ),
    ),
    "gap-app-admin-dashboard": _QuestionTemplate(
        prompt="Do you need an internal admin panel to manage users or content?",
        options=(
            "Yes — basic admin CRUD panel",
            "Yes — role-based admin dashboard",
            "No admin panel needed in Phase 1",
        ),
    ),
    "gap-app-notifications": _QuestionTemplate(
        prompt="Which notification channels should be included in Phase 1?",
        options=(
            "Email notifications only",
            "Push notifications",
            "WhatsApp / SMS alerts",
            "None for Phase 1",
        ),
    ),
    "gap-app-api-costs": _QuestionTemplate(
        prompt=(
            "Who will own external API/cloud accounts and cover recurring usage fees?"
        ),
        options=(
            "Client owns accounts and billing directly",
            "Stay on free tiers for MVP",
            "Review estimated monthly costs before kickoff",
        ),
    ),
    "gap-redesign-live-backup": _QuestionTemplate(
        prompt=(
            "Should we take a full backup and work on staging "
            "before touching the live site?"
        ),
        options=(
            "Yes — full backup + staging preview first",
            "Client already manages backups",
            "Isolated fix on staging branch",
        ),
    ),
    "gap-redesign-access-credentials": _QuestionTemplate(
        prompt=(
            "Who will share existing repository, hosting, or CMS access credentials?"
        ),
        options=(
            "Client will send access before kickoff",
            "Current developer/agency will hand over",
            "Send a checklist of required access",
        ),
    ),
    "gap-redesign-browser-targets": _QuestionTemplate(
        prompt="Which browsers and mobile devices must we verify before sign-off?",
        options=(
            "Latest Chrome & Safari (desktop + mobile)",
            "All major browsers + iOS/Android phones",
            "Share a specific device/browser list",
        ),
    ),
    "gap-redesign-definition-of-fixed": _QuestionTemplate(
        prompt="What concrete test or outcome confirms the redesign/fix is complete?",
        options=(
            "Specific bug checklist passes with zero errors",
            "Visual sign-off on staging + mobile QA",
            "Agreed performance/Lighthouse target",
        ),
        weave_category="approval",
    ),
}

_TRAP_PRIORITY_ORDER: tuple[str, ...] = (
    "gap-web-pages",
    "gap-ecom-payment-gateway",
    "gap-app-platforms",
    "gap-app-auth",
    "gap-redesign-definition-of-fixed",
    "gap-redesign-access-credentials",
    "gap-deadline",
    "gap-budget",
    "gap-content-owner",
    "gap-definition-of-done",
)


def _is_critical_missing(finding: FindingItem) -> bool:
    return (
        finding.category in CRITICAL_MISSING_CATEGORIES
        or finding.id in CRITICAL_MISSING_TRAP_IDS
    )


def _format_quote_list(quotes: list[str], limit: int = 3) -> str:
    unique: list[str] = []
    seen: set[str] = set()
    for quote in quotes:
        cleaned = quote.strip()
        if cleaned and cleaned.lower() not in seen:
            seen.add(cleaned.lower())
            unique.append(f'"{cleaned}"')
        if len(unique) >= limit:
            break
    if not unique:
        return ""
    if len(unique) == 1:
        return unique[0]
    if len(unique) == 2:
        return f"{unique[0]} and {unique[1]}"
    return f"{', '.join(unique[:-1])}, and {unique[-1]}"


def _conflict_options(label: str) -> tuple[str, ...]:
    lower = label.lower()
    if "animation" in lower or "motion" in lower:
        return (
            "Exclude animations completely (fastest load)",
            "Use lightweight subtle transitions only",
            "Include full smooth section animations",
        )
    if "page count" in lower:
        return (
            "Keep the smaller page count",
            "Build the larger page count",
            "Confirm the exact page list before quoting",
        )
    if "timeline" in lower or "deadline" in lower:
        return (
            "Prioritize the earlier date (trim scope if needed)",
            "Target the later date (full scope)",
            "Set a new concrete calendar date",
        )
    if "budget" in lower:
        return (
            "Scope strictly to the lower budget",
            "Scope to the higher budget",
            "Share phased pricing options",
        )
    if "clone" in lower or "custom build" in lower:
        return (
            "Original custom design (no cloning)",
            "Use the reference for loose layout inspiration only",
            "Share 1-2 specific elements you want echoed",
        )
    return (
        "Keep the earlier requirement",
        "Keep the later requirement",
        "Discuss briefly / defer to Phase 2",
    )


def _extract_conflict_questions(findings: list[FindingItem]) -> list[_QuestionCandidate]:
    candidates: list[_QuestionCandidate] = []
    seen_keys: set[str] = set()

    for idx, finding in enumerate(findings):
        if not finding.is_conflict:
            continue

        matches = (
            list(_CONFLICT_REASON_RE.finditer(finding.risk_reason))
            if finding.risk_reason
            else []
        )
        if matches:
            for match in matches:
                label = match.group("label").strip()
                cite_a = match.group("cite_a").strip()
                cite_b = match.group("cite_b").strip()
                quotes_a = _QUOTE_EXTRACT_RE.findall(cite_a)
                quotes_b = _QUOTE_EXTRACT_RE.findall(cite_b)
                pair_key = "|".join(
                    sorted(
                        [
                            (quotes_a[0] if quotes_a else cite_a).lower(),
                            (quotes_b[0] if quotes_b else cite_b).lower(),
                        ]
                    )
                )
                dedup_key = f"conflict:{label.lower()}:{pair_key}"
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)

                prompt = (
                    f"To resolve a conflict ({label}): you mentioned {cite_a} "
                    f"and also {cite_b} — which direction should we follow?"
                )
                candidates.append(
                    _QuestionCandidate(
                        priority=1,
                        order=idx,
                        dedup_key=dedup_key,
                        prompt=prompt,
                        options=_conflict_options(label),
                    )
                )
        else:
            quote = (
                f'"{finding.evidence.quote.strip()}"'
                if finding.evidence is not None
                else finding.summary.strip()
            )
            dedup_key = f"conflict:single:{finding.category}:{quote.lower()}"
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            candidates.append(
                _QuestionCandidate(
                    priority=1,
                    order=idx,
                    dedup_key=dedup_key,
                    prompt=(
                        f"There is a conflicting requirement around {quote} — "
                        "which instruction should we confirm for Phase 1?"
                    ),
                    options=_conflict_options(finding.summary),
                )
            )

    return candidates


def _collect_unclear_quotes_by_category(
    findings: list[FindingItem],
) -> dict[str, list[str]]:
    grouped: dict[str, list[str]] = {}
    for finding in findings:
        if finding.status != ScopeStatus.UNCLEAR or finding.is_conflict:
            continue
        quote = (
            finding.evidence.quote.strip()
            if finding.evidence is not None
            else finding.summary.strip()
        )
        if quote:
            grouped.setdefault(finding.category, []).append(quote)
    return grouped


def _missing_question_for(
    finding: FindingItem,
    order: int,
    unclear_by_category: dict[str, list[str]],
    woven_categories: set[str],
) -> _QuestionCandidate:
    priority = 2 if _is_critical_missing(finding) else 4
    template = _TRAP_TEMPLATES.get(finding.id)

    if template is not None:
        prompt = template.prompt
        if (
            template.weave_category is not None
            and template.weave_category in unclear_by_category
        ):
            quoted = _format_quote_list(unclear_by_category[template.weave_category])
            if quoted:
                woven_categories.add(template.weave_category)
                lowered = prompt[0].lower() + prompt[1:]
                prompt = f"You mentioned {quoted} — {lowered}"
        trap_rank = (
            _TRAP_PRIORITY_ORDER.index(finding.id)
            if finding.id in _TRAP_PRIORITY_ORDER
            else len(_TRAP_PRIORITY_ORDER) + order
        )
        return _QuestionCandidate(
            priority=priority,
            order=trap_rank,
            dedup_key=f"missing:{finding.id}",
            prompt=prompt,
            options=template.options,
        )

    summary = finding.summary.strip()
    return _QuestionCandidate(
        priority=priority,
        order=len(_TRAP_PRIORITY_ORDER) + order,
        dedup_key=f"missing:custom:{finding.category}:{summary.lower()}",
        prompt=f"Could you clarify the requirement for '{summary}'?",
        options=(
            "Include in Phase 1 (share details)",
            "Defer to Phase 2",
            "Not required",
        ),
    )


def _unclear_question_for(
    category: str,
    quotes: list[str],
    order: int,
) -> _QuestionCandidate:
    quoted = _format_quote_list(quotes)

    if category == "style":
        prompt = f"By {quoted}, what visual direction do you have in mind?"
        options = (
            "Clean & minimal",
            "Bold with subtle motion",
            "Share 1-2 reference links",
        )
    elif category == "reference":
        prompt = f"For {quoted}, how closely should we follow that reference?"
        options = (
            "Loose layout inspiration only",
            "Echo 1-2 specific sections/features",
            "Original design with a similar vibe",
        )
    elif category == "scope":
        prompt = f"Could you specify the exact items covered by {quoted}?"
        options = (
            "Only the items explicitly named so far",
            "Send the complete bullet list",
            "Move extra items to Phase 2",
        )
    elif category == "timeline":
        prompt = f"You noted {quoted} — what exact launch date are you targeting?"
        options = (
            "Within 1-2 weeks",
            "3-4 weeks",
            "Flexible — share calendar date",
        )
    elif category == "budget":
        prompt = f"For {quoted}, what exact budget range and currency apply?"
        options = (
            "Share exact figure and currency",
            "Scope MVP to fit a tight budget",
            "Share phased estimate options",
        )
    elif category == "approval":
        prompt = f"Regarding {quoted}, who gives final approval and with how many revisions?"
        options = (
            "1-2 revision rounds with one approver",
            "Milestone-based sign-off",
            "Confirm approval process before kickoff",
        )
    elif category == "constraint":
        prompt = f"What measurable target should define {quoted}?"
        options = (
            "Standard mobile performance target (e.g., Lighthouse 90+)",
            "Basic optimization only",
            "Share exact benchmark",
        )
    else:
        prompt = (
            f"You mentioned {quoted} as uncertain — should we include it in Phase 1?"
        )
        options = (
            "Include in Phase 1",
            "Defer to Phase 2",
            "Exclude completely",
        )

    return _QuestionCandidate(
        priority=3,
        order=order,
        dedup_key=f"unclear:{category}",
        prompt=prompt,
        options=options,
    )


def _format_inline_options(options: list[str]) -> str:
    labeled = [
        f"({letter}) {opt}"
        for letter, opt in zip(_OPTION_LETTERS, options, strict=False)
    ]
    return " / ".join(labeled)


def _render_whatsapp(questions: list[BlockerQuestion]) -> str:
    if not questions:
        return (
            "Hi! Everything in your project request looks clear — "
            "I have no open questions and can share the brief & quote now."
        )

    lines = [
        (
            "Hi! Before I lock in an exact timeline and quote, "
            f"could you confirm {len(questions)} quick "
            f"{'thing' if len(questions) == 1 else 'things'}? "
            "(Reply with letters like 1A, 2B!)"
        ),
        "",
    ]
    for idx, question in enumerate(questions, start=1):
        lines.append(f"{idx}. {question.prompt}")
        if question.options:
            lines.append(f"   {_format_inline_options(question.options)}")
    return "\n".join(lines)


def _render_email(questions: list[BlockerQuestion]) -> str:
    if not questions:
        return (
            "Subject: Project Brief Ready — No Open Questions\n\n"
            "Hi,\n\n"
            "Thanks for sharing the project details. Everything looks clear "
            "with no unresolved blockers, so I am ready to proceed with the "
            "final brief and quote.\n\n"
            "Best regards,"
        )

    lines = [
        "Subject: Quick Scope Clarifications Before Final Quote",
        "",
        "Hi,",
        "",
        (
            "Thanks for sending over the project request. To make sure we align "
            "on scope and avoid surprises later, could you confirm the following "
            f"{len(questions)} "
            f"{'point' if len(questions) == 1 else 'points'}?"
        ),
        "",
    ]
    for idx, question in enumerate(questions, start=1):
        lines.append(f"{idx}. {question.prompt}")
        for letter, opt in zip(_OPTION_LETTERS, question.options, strict=False):
            lines.append(f"   {letter}) {opt}")
        lines.append("")
    lines.extend(
        [
            (
                "Feel free to reply with the option letters or brief notes, "
                "and I will send over the finalized brief and quote."
            ),
            "",
            "Best regards,",
        ]
    )
    return "\n".join(lines)


def _render_formal(questions: list[BlockerQuestion]) -> str:
    if not questions:
        return (
            "Subject: Project Scope Confirmed — Ready for Proposal\n\n"
            "Dear Client,\n\n"
            "Thank you for providing the project requirements. No open scope "
            "dependencies remain, and we are prepared to issue the formal "
            "brief and proposal.\n\n"
            "Kind regards,"
        )

    lines = [
        "Subject: Scope Clarification Required Prior to Proposal",
        "",
        "Dear Client,",
        "",
        (
            "Thank you for your project inquiry. Prior to issuing a binding "
            "schedule and commercial estimate, please confirm your preference on "
            f"the following {len(questions)} open "
            f"{'decision' if len(questions) == 1 else 'decisions'}:"
        ),
        "",
    ]
    for idx, question in enumerate(questions, start=1):
        lines.append(f"{idx}. {question.prompt}")
        for letter, opt in zip(_OPTION_LETTERS, question.options, strict=False):
            lines.append(f"   - Option {letter}: {opt}")
        lines.append("")
    lines.extend(
        [
            (
                "Upon receipt of your confirmation, we will finalize the project "
                "brief and deliverables schedule accordingly."
            ),
            "",
            "Kind regards,",
        ]
    )
    return "\n".join(lines)


def _render_outreach_by_tone(
    questions: list[BlockerQuestion],
) -> dict[OutreachTone, str]:
    return {
        OutreachTone.WHATSAPP: _render_whatsapp(questions),
        OutreachTone.EMAIL: _render_email(questions),
        OutreachTone.FORMAL: _render_formal(questions),
    }


def build_outreach_questions(
    findings: list[FindingItem],
    max_questions: int = 5,
) -> tuple[list[BlockerQuestion], dict[OutreachTone, str]]:
    """Generate 3-5 prioritized multiple-choice Blocker questions across 3 tones.

    Prioritizes cross-message conflicts (1), critical missing decisions (2),
    grouped unclear/ambiguous wording (3), and secondary missing details (4),
    while never asking about already-confirmed findings.

    Owner: Track 2 — Parnavo Goswami.
    """
    limit = max(0, max_questions)
    if not findings or limit == 0:
        return [], _render_outreach_by_tone([])

    unclear_by_category = _collect_unclear_quotes_by_category(findings)
    woven_categories: set[str] = set()

    candidates: list[_QuestionCandidate] = []
    seen_keys: set[str] = set()

    for conflict_q in _extract_conflict_questions(findings):
        if conflict_q.dedup_key not in seen_keys:
            seen_keys.add(conflict_q.dedup_key)
            candidates.append(conflict_q)

    for idx, finding in enumerate(findings):
        if finding.status != ScopeStatus.MISSING or finding.is_conflict:
            continue
        missing_q = _missing_question_for(
            finding,
            idx,
            unclear_by_category,
            woven_categories,
        )
        if missing_q.dedup_key not in seen_keys:
            seen_keys.add(missing_q.dedup_key)
            candidates.append(missing_q)

    for idx, (category, quotes) in enumerate(unclear_by_category.items()):
        if category in woven_categories:
            continue
        unclear_q = _unclear_question_for(category, quotes, idx)
        if unclear_q.dedup_key not in seen_keys:
            seen_keys.add(unclear_q.dedup_key)
            candidates.append(unclear_q)

    candidates.sort(key=lambda item: (item.priority, item.order))
    selected = candidates[:limit]

    questions = [
        BlockerQuestion(
            id=f"q-{idx:03d}",
            prompt=item.prompt,
            options=list(item.options),
            priority=item.priority,
        )
        for idx, item in enumerate(selected, start=1)
    ]
    return questions, _render_outreach_by_tone(questions)
