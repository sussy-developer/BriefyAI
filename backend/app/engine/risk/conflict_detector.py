import re

from app.schemas.common import ScopeStatus
from app.schemas.response import FindingItem

_NUMBER_WORDS: dict[str, int] = {
    "a": 1,
    "an": 1,
    "one": 1,
    "single": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
}

_MONTH_NUMS: dict[str, int] = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}

_INCLUDABLE_CATEGORIES = frozenset(
    {"deliverable", "feature", "technology", "constraint", "style"}
)

_CONCEPT_ALIASES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("razorpay", re.compile(r"\brazorpay\b", re.IGNORECASE)),
    ("stripe", re.compile(r"\bstripe\b", re.IGNORECASE)),
    ("paypal", re.compile(r"\bpaypal\b", re.IGNORECASE)),
    ("paytm", re.compile(r"\bpaytm\b", re.IGNORECASE)),
    ("phonepe", re.compile(r"\bphonepe\b", re.IGNORECASE)),
    ("cashfree", re.compile(r"\bcashfree\b", re.IGNORECASE)),
    ("upi", re.compile(r"\bupi\b", re.IGNORECASE)),
    ("cod", re.compile(r"\b(?:cod|cash\s+on\s+delivery)\b", re.IGNORECASE)),
    ("shopify", re.compile(r"\bshopify\b", re.IGNORECASE)),
    ("woocommerce", re.compile(r"\bwoocommerce\b", re.IGNORECASE)),
    ("wordpress", re.compile(r"\bwordpress\b", re.IGNORECASE)),
    ("webflow", re.compile(r"\bwebflow\b", re.IGNORECASE)),
    ("framer", re.compile(r"\bframer\b", re.IGNORECASE)),
    ("wix", re.compile(r"\bwix\b", re.IGNORECASE)),
    ("firebase", re.compile(r"\bfirebase\b", re.IGNORECASE)),
    ("supabase", re.compile(r"\bsupabase\b", re.IGNORECASE)),
    ("ios", re.compile(r"\bios\b", re.IGNORECASE)),
    ("android", re.compile(r"\bandroid\b", re.IGNORECASE)),
    ("animation", re.compile(r"\b(?:animations?|motion|transitions?)\b", re.IGNORECASE)),
    (
        "auth",
        re.compile(
            r"\b(?:user\s+)?(?:auth(?:entication)?|login|log[\s-]?in|"
            r"sign[\s-]?in|sign[\s-]?up|signup)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "payment",
        re.compile(
            r"\b(?:payment\s+(?:gateway|integration|processing|checkout)|checkout)\b",
            re.IGNORECASE,
        ),
    ),
    ("cart", re.compile(r"\b(?:shopping\s+)?cart(?:\s+option)?\b", re.IGNORECASE)),
    (
        "admin_panel",
        re.compile(
            r"\b(?:admin\s+(?:panel|dashboard|portal|console)|dashboard)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "booking",
        re.compile(r"\bbooking\s+(?:calendar|system|flow|form)\b", re.IGNORECASE),
    ),
    (
        "notifications",
        re.compile(
            r"\b(?:push\s+|email\s+|sms\s+|whatsapp\s+)?notifications?\b",
            re.IGNORECASE,
        ),
    ),
    ("dark_mode", re.compile(r"\bdark\s+mode\b", re.IGNORECASE)),
    ("contact_form", re.compile(r"\bcontact\s+form\b", re.IGNORECASE)),
    ("blog", re.compile(r"\bblog\b", re.IGNORECASE)),
    ("wishlist", re.compile(r"\bwishlist\b", re.IGNORECASE)),
    ("newsletter", re.compile(r"\bnewsletter\b", re.IGNORECASE)),
    (
        "search",
        re.compile(
            r"\bsearch(?:\s+(?:bar|filters?|functionality))?\b",
            re.IGNORECASE,
        ),
    ),
    ("seo", re.compile(r"\bseo\b", re.IGNORECASE)),
    ("cms", re.compile(r"\bcms\b", re.IGNORECASE)),
    ("live_chat", re.compile(r"\blive\s+chat\b", re.IGNORECASE)),
    ("multi_language", re.compile(r"\bmulti[\s-]?language\b", re.IGNORECASE)),
    (
        "inventory",
        re.compile(
            r"\binventory(?:\s+(?:sync|management|tracking))?\b",
            re.IGNORECASE,
        ),
    ),
    (
        "return_flow",
        re.compile(
            r"\b(?:return|refund)(?:s|\s+and\s+refund)?\s+flow\b",
            re.IGNORECASE,
        ),
    ),
    (
        "shipping",
        re.compile(
            r"\bshipping(?:\s+(?:zones?|rates?|tracking|integration))?\b",
            re.IGNORECASE,
        ),
    ),
    ("analytics", re.compile(r"\b(?:google\s+)?analytics\b", re.IGNORECASE)),
)

_FALLBACK_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "the",
        "smooth",
        "lightweight",
        "heavy",
        "basic",
        "simple",
        "modern",
        "advanced",
        "custom",
        "full",
        "user",
        "option",
        "feature",
        "integration",
        "system",
        "flow",
    }
)

_PAGE_COUNT_RE = re.compile(
    r"\b(?P<num>\d+|one|single|two|three|four|five|six|seven|eight|nine|ten)"
    r"(?:[\s-]+(?:separate|custom|main|core))?[\s-]+pages?\b",
    re.IGNORECASE,
)
_PAGE_LABEL_PREFIX_RE = re.compile(r"^pages?\s*:\s*", re.IGNORECASE)
_PAGE_LIST_SUFFIX_RE = re.compile(r"\s+pages?$", re.IGNORECASE)

_DURATION_RE = re.compile(
    r"\b(?P<num>\d+|one|two|three|four|five|six|seven|eight|nine|ten|"
    r"eleven|twelve|a|an)\s+(?:working\s+|business\s+)?"
    r"(?P<unit>days?|weeks?|months?)\b",
    re.IGNORECASE,
)
_ISO_DATE_RE = re.compile(r"\b(?P<y>\d{4})-(?P<m>\d{2})-(?P<d>\d{2})\b")
_SLASH_DATE_RE = re.compile(
    r"\b(?P<p1>\d{1,2})[/-](?P<p2>\d{1,2})[/-](?P<y>\d{2,4})\b"
)
_MONTH_NAME_PATTERN = (
    r"jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|"
    r"nov(?:ember)?|dec(?:ember)?"
)
_MONTH_DAY_RE = re.compile(
    rf"\b(?P<m>{_MONTH_NAME_PATTERN})\s+(?P<d>\d{{1,2}})(?:st|nd|rd|th)?"
    r"(?:,?\s+(?P<y>\d{4}))?\b",
    re.IGNORECASE,
)
_DAY_MONTH_RE = re.compile(
    rf"\b(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\s+(?P<m>{_MONTH_NAME_PATTERN})"
    r"(?:,?\s+(?P<y>\d{4}))?\b",
    re.IGNORECASE,
)

_BUDGET_NUM_RE = re.compile(
    r"(?P<num>\d[\d,]*(?:\.\d{1,2})?)"
    r"(?:\s*(?P<mult>k|lakh|lakhs|lac|cr|crore|million|m)\b)?",
    re.IGNORECASE,
)
_CURRENCY_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("INR", re.compile(r"(?:₹|\brs\.?\b|\binr\b|\brupees?\b)", re.IGNORECASE)),
    ("USD", re.compile(r"(?:\$|\busd\b|\bdollars?\b)", re.IGNORECASE)),
    ("EUR", re.compile(r"(?:€|\beur\b|\beuros?\b)", re.IGNORECASE)),
    ("GBP", re.compile(r"(?:£|\bgbp\b|\bpounds?\b)", re.IGNORECASE)),
)
_MULTIPLIERS: dict[str, float] = {
    "k": 1_000.0,
    "lakh": 100_000.0,
    "lakhs": 100_000.0,
    "lac": 100_000.0,
    "cr": 10_000_000.0,
    "crore": 10_000_000.0,
    "m": 1_000_000.0,
    "million": 1_000_000.0,
}

_INSTANT_LOAD_RE = re.compile(
    r"\b(?:loads?\s+instantly|instant\s+load(?:ing)?)\b",
    re.IGNORECASE,
)
_CUSTOM_NO_TEMPLATE_RE = re.compile(
    r"\b(?:no\s+template|from\s+scratch|custom\s+design)\b",
    re.IGNORECASE,
)
_EXACT_CLONE_RE = re.compile(
    r"\b(?:exact\s+(?:copy|clone)|pixel[\s-]+for[\s-]+pixel|"
    r"same\s*(?:to|2)\s*same)\b",
    re.IGNORECASE,
)


def _spans_overlap(a: FindingItem, b: FindingItem) -> bool:
    if a.evidence is None or b.evidence is None:
        return False
    return a.evidence.start < b.evidence.end and b.evidence.start < a.evidence.end


def _format_citation(finding: FindingItem) -> str:
    if finding.evidence is None:
        return f'"{finding.summary}"'
    quote = finding.evidence.quote
    meta_parts = [
        part
        for part in (finding.evidence.sender, finding.evidence.timestamp)
        if part
    ]
    if meta_parts:
        return f'"{quote}" ({", ".join(meta_parts)})'
    return f'"{quote}"'


def _canonical_concept(finding: FindingItem) -> str | None:
    if finding.evidence is None:
        return None
    text = finding.evidence.quote.strip()
    if not text:
        return None

    for canonical, pattern in _CONCEPT_ALIASES:
        if pattern.search(text):
            return canonical

    raw_tokens = re.findall(r"[a-z0-9]+", text.lower())
    cleaned: list[str] = []
    for token in raw_tokens:
        if token in _FALLBACK_STOPWORDS:
            continue
        if (
            len(token) > 3
            and token.endswith("s")
            and not token.endswith(("ss", "us", "is"))
        ):
            token = token[:-1]
        cleaned.append(token)
    return " ".join(cleaned) or None


def _parse_int_word(raw: str) -> int | None:
    lower = raw.lower()
    if lower.isdigit():
        return int(lower)
    return _NUMBER_WORDS.get(lower)


def _extract_page_count(finding: FindingItem) -> int | None:
    if finding.category not in {"deliverable", "constraint"}:
        return None
    if finding.evidence is None:
        return None
    quote = finding.evidence.quote.strip()

    count_match = _PAGE_COUNT_RE.search(quote)
    if count_match is not None:
        count = _parse_int_word(count_match.group("num"))
        if count is not None and 1 <= count <= 500:
            return count

    body: str | None = None
    if _PAGE_LABEL_PREFIX_RE.match(quote):
        body = _PAGE_LABEL_PREFIX_RE.sub("", quote)
    elif _PAGE_LIST_SUFFIX_RE.search(quote) and (
        "," in quote or re.search(r"\band\b", quote, re.IGNORECASE)
    ):
        body = _PAGE_LIST_SUFFIX_RE.sub("", quote)

    if body is None:
        return None

    parts = [
        part.strip()
        for part in re.split(r",|\band\b", body, flags=re.IGNORECASE)
        if part.strip()
    ]
    return len(parts) if len(parts) >= 2 else None


def _extract_duration_days(finding: FindingItem) -> int | None:
    if finding.category != "timeline" or finding.evidence is None:
        return None
    match = _DURATION_RE.search(finding.evidence.quote)
    if match is None:
        return None
    qty = _parse_int_word(match.group("num"))
    if qty is None:
        return None
    unit = match.group("unit").lower()
    if unit.startswith("day"):
        return qty
    if unit.startswith("week"):
        return qty * 7
    if unit.startswith("month"):
        return qty * 30
    return None


def _extract_calendar_date(
    finding: FindingItem,
) -> tuple[int | None, int, int] | None:
    if finding.category != "timeline" or finding.evidence is None:
        return None
    quote = finding.evidence.quote

    iso = _ISO_DATE_RE.search(quote)
    if iso is not None:
        y, m, d = int(iso.group("y")), int(iso.group("m")), int(iso.group("d"))
        if 1 <= m <= 12 and 1 <= d <= 31:
            return (y, m, d)

    for pattern in (_MONTH_DAY_RE, _DAY_MONTH_RE):
        match = pattern.search(quote)
        if match is not None:
            m = _MONTH_NUMS[match.group("m").lower()]
            d = int(match.group("d"))
            y_raw = match.group("y")
            y = int(y_raw) if y_raw is not None else None
            if 1 <= d <= 31:
                return (y, m, d)

    slash = _SLASH_DATE_RE.search(quote)
    if slash is not None:
        p1, p2, y_raw = (
            int(slash.group("p1")),
            int(slash.group("p2")),
            int(slash.group("y")),
        )
        y = 2000 + y_raw if y_raw < 100 else y_raw
        if p1 > 12 and 1 <= p2 <= 12 and 1 <= p1 <= 31:
            return (y, p2, p1)
        if p2 > 12 and 1 <= p1 <= 12 and 1 <= p2 <= 31:
            return (y, p1, p2)
        if 1 <= p1 <= 12 and 1 <= p2 <= 31:
            return (y, p1, p2)

    return None


def _dates_conflict(
    date_a: tuple[int | None, int, int],
    date_b: tuple[int | None, int, int],
) -> bool:
    y1, m1, d1 = date_a
    y2, m2, d2 = date_b
    if m1 != m2 or d1 != d2:
        return True
    return y1 is not None and y2 is not None and y1 != y2


def _extract_budget(finding: FindingItem) -> tuple[str | None, float] | None:
    if finding.category != "budget" or finding.evidence is None:
        return None
    quote = finding.evidence.quote
    num_match = _BUDGET_NUM_RE.search(quote)
    if num_match is None:
        return None

    amount = float(num_match.group("num").replace(",", ""))
    mult_raw = num_match.group("mult")
    if mult_raw is not None:
        amount *= _MULTIPLIERS[mult_raw.lower()]

    currency: str | None = None
    for code, pattern in _CURRENCY_RULES:
        if pattern.search(quote):
            currency = code
            break

    return (currency, round(amount, 2))


def _budgets_conflict(
    budget_a: tuple[str | None, float],
    budget_b: tuple[str | None, float],
) -> bool:
    curr_a, amt_a = budget_a
    curr_b, amt_b = budget_b
    if curr_a == curr_b and amt_a != amt_b:
        return True
    return (
        curr_a is not None
        and curr_b is not None
        and curr_a != curr_b
        and amt_a == amt_b
    )


def _pair_conflict_label(a: FindingItem, b: FindingItem) -> str | None:
    """Return a concise conflict label if two anchored findings contradict."""
    if _spans_overlap(a, b):
        return None

    # 1. Explicit exclusion vs. included requirement on the same concept.
    if (a.category == "exclusion" and b.category in _INCLUDABLE_CATEGORIES) or (
        b.category == "exclusion" and a.category in _INCLUDABLE_CATEGORIES
    ):
        concept_a = _canonical_concept(a)
        concept_b = _canonical_concept(b)
        if concept_a is not None and concept_a == concept_b:
            return f"Inclusion vs. exclusion ({concept_a})"

    # 2. Conflicting total page counts.
    pages_a = _extract_page_count(a)
    pages_b = _extract_page_count(b)
    if pages_a is not None and pages_b is not None and pages_a != pages_b:
        return f"Page count mismatch ({pages_a} vs. {pages_b} pages)"

    # 3. Conflicting timelines (durations or concrete calendar dates).
    dur_a = _extract_duration_days(a)
    dur_b = _extract_duration_days(b)
    if dur_a is not None and dur_b is not None and dur_a != dur_b:
        return "Timeline duration conflict"

    date_a = _extract_calendar_date(a)
    date_b = _extract_calendar_date(b)
    if date_a is not None and date_b is not None and _dates_conflict(date_a, date_b):
        return "Target deadline conflict"

    # 4. Conflicting numeric budgets.
    budget_a = _extract_budget(a)
    budget_b = _extract_budget(b)
    if (
        budget_a is not None
        and budget_b is not None
        and _budgets_conflict(budget_a, budget_b)
    ):
        return "Budget conflict"

    # 5. Performance vs. motion tension (included animation vs. instant load).
    a_quote = a.evidence.quote if a.evidence is not None else ""
    b_quote = b.evidence.quote if b.evidence is not None else ""
    a_is_anim = a.category in _INCLUDABLE_CATEGORIES and _canonical_concept(a) == "animation"
    b_is_anim = b.category in _INCLUDABLE_CATEGORIES and _canonical_concept(b) == "animation"
    a_is_instant = a.category == "constraint" and bool(_INSTANT_LOAD_RE.search(a_quote))
    b_is_instant = b.category == "constraint" and bool(_INSTANT_LOAD_RE.search(b_quote))
    if (a_is_anim and b_is_instant) or (b_is_anim and a_is_instant):
        return "Performance vs. motion scope tension"

    # 6. Original/custom build constraint vs. exact-clone reference.
    a_is_custom = a.category in {"constraint", "deliverable"} and bool(
        _CUSTOM_NO_TEMPLATE_RE.search(a_quote)
    )
    b_is_custom = b.category in {"constraint", "deliverable"} and bool(
        _CUSTOM_NO_TEMPLATE_RE.search(b_quote)
    )
    a_is_clone = a.category == "reference" and bool(_EXACT_CLONE_RE.search(a_quote))
    b_is_clone = b.category == "reference" and bool(_EXACT_CLONE_RE.search(b_quote))
    if (a_is_custom and b_is_clone) or (b_is_custom and a_is_clone):
        return "Custom build vs. exact-clone conflict"

    return None


def _append_unique_reason(existing: str | None, note: str) -> str:
    if not existing:
        return note
    if note in existing:
        return existing
    return f"{existing} | {note}"


def detect_conflicts(findings: list[FindingItem]) -> list[FindingItem]:
    """Flag cross-message contradictions across thread turns as Unclear/Conflict.

    Preserves both conflicting statements and their provenance without picking
    a winner automatically. Does not mutate input `FindingItem` instances.

    Owner: Track 2 — Parnavo Goswami.
    """
    if len(findings) < 2:
        return list(findings)

    conflict_notes: dict[int, list[str]] = {}
    anchored_indices = [
        idx
        for idx, item in enumerate(findings)
        if item.status != ScopeStatus.MISSING and item.evidence is not None
    ]

    for pos_i, idx_a in enumerate(anchored_indices):
        item_a = findings[idx_a]
        for idx_b in anchored_indices[pos_i + 1 :]:
            item_b = findings[idx_b]
            label = _pair_conflict_label(item_a, item_b)
            if label is None:
                continue

            cite_a = _format_citation(item_a)
            cite_b = _format_citation(item_b)
            note_a = (
                f"Conflict ({label}): {cite_a} conflicts with {cite_b}. "
                "Confirm which instruction applies."
            )
            note_b = (
                f"Conflict ({label}): {cite_b} conflicts with {cite_a}. "
                "Confirm which instruction applies."
            )
            conflict_notes.setdefault(idx_a, []).append(note_a)
            conflict_notes.setdefault(idx_b, []).append(note_b)

    if not conflict_notes:
        return list(findings)

    output: list[FindingItem] = []
    for idx, item in enumerate(findings):
        notes = conflict_notes.get(idx)
        if not notes:
            output.append(item)
            continue

        combined_reason = item.risk_reason
        for note in notes:
            combined_reason = _append_unique_reason(combined_reason, note)

        output.append(
            item.model_copy(
                update={
                    "status": ScopeStatus.UNCLEAR,
                    "is_conflict": True,
                    "risk_reason": combined_reason,
                }
            )
        )

    return output
