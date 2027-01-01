import re
from dataclasses import dataclass
from functools import lru_cache

import spacy
from spacy.language import Language
from spacy.tokens import Doc, Token

from app.core.config import get_settings
from app.engine.cleaning.thread_cleaner import CleanedSegment


@dataclass(frozen=True)
class CandidateRequirement:
    """Raw extracted candidate before Quote-or-Block verification."""

    category: str
    summary: str
    phrase: str
    raw_start: int
    raw_end: int
    sender: str | None = None
    timestamp: str | None = None
    is_ambiguous: bool = False
    risk_reason: str | None = None


@dataclass(frozen=True)
class _ExtractionRule:
    """Deterministic pattern rule for structured requirement extraction."""

    category: str
    label: str
    regex: re.Pattern[str]
    priority: int = 2
    is_ambiguous: bool = False
    risk_reason: str | None = None
    noun_only_pos: bool = False


_TRAILING_TRIM = " \t\r\n.,;:-–—"
_LEADING_TRIM = " \t\r\n,;:–—"

_MONTH_PATTERN = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|"
    r"nov(?:ember)?|dec(?:ember)?)"
)
_NUMBER_WORD = (
    r"(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an)"
)
_CURRENCY_PREFIX = r"(?:₹|rs\.?\s*|inr\s*|\$|usd\s*|€|eur\s*|£|gbp\s*)"
_CURRENCY_SUFFIX = r"(?:inr|usd|eur|gbp|rupees?|dollars?|euros?|pounds?)"

_EXPLICIT_PAGE_LABEL_RE = re.compile(
    r"\bpages?\s*:\s*"
    r"(?:[A-Za-z0-9&/'-]+(?:\s+[A-Za-z0-9&/'-]+){0,2})"
    r"(?:,\s*(?!(?:etc\.?|and\s+(?:more|other|so\s+on)|more)\b)"
    r"(?:and\s+)?[A-Za-z0-9&/'-]+(?:\s+[A-Za-z0-9&/'-]+){0,2})*",
    re.IGNORECASE,
)
_EXPLICIT_PAGE_LIST_RE = re.compile(
    r"\b(?:[A-Za-z][A-Za-z0-9&/'-]{0,18}\s*,\s*)+"
    r"(?:and\s+)?[A-Za-z][A-Za-z0-9&/'-]{0,18}\s+pages?\b",
    re.IGNORECASE,
)
_NON_PAGE_WORDS = frozenset(
    {
        "hi",
        "hii",
        "hello",
        "hey",
        "bro",
        "bhai",
        "vai",
        "yes",
        "no",
        "ok",
        "okay",
        "thanks",
        "please",
        "plz",
        "need",
        "want",
        "build",
        "make",
        "with",
        "we",
        "i",
        "you",
        "they",
        "our",
        "my",
        "the",
        "a",
        "an",
        "for",
        "also",
        "skip",
        "add",
        "etc",
        "more",
    }
)

_ALREADY_HAVE_RE = re.compile(
    r"\b(?:(?:we|i|they|client|team)\s+)?already\s+have\s+"
    r"(?:(?:a|an|the|our|my)\s+)?"
    r"(?:logo|photos?|images?|pictures?|content|copy|text|domain|hosting|"
    r"branding|brand\s+assets?|designs?|figma|stripe|shopify|account|server)\b",
    re.IGNORECASE,
)

_RULES: tuple[_ExtractionRule, ...] = (
    # --- Deliverables ---
    _ExtractionRule(
        category="deliverable",
        label="Deliverable",
        regex=re.compile(
            r"\b(?:e[\s-]?commerce|online)\s+"
            r"(?:website|web\s*site|store|shop|platform|site|app)\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    _ExtractionRule(
        category="deliverable",
        label="Deliverable",
        regex=re.compile(
            r"\b(?:portfolio|marketing|business|company|agency|clinic|"
            r"restaurant|booking|saas|web|mobile|ios|android|custom)\s+"
            r"(?:website|web\s*site|store|shop|app|application|portal|"
            r"platform|dashboard|site|redesign)\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    _ExtractionRule(
        category="deliverable",
        label="Deliverable",
        regex=re.compile(r"\blanding\s+pages?\b", re.IGNORECASE),
        priority=4,
    ),
    _ExtractionRule(
        category="deliverable",
        label="Page count",
        regex=re.compile(
            r"\b(?:\d+|one|single|two|three|four|five|six|seven|eight|nine|ten)"
            r"(?:[\s-]+(?:separate|custom|main|core))?[\s-]+pages?\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    _ExtractionRule(
        category="deliverable",
        label="Deliverable",
        regex=re.compile(
            r"\b(?:redesign|rebrand|bug\s+fix(?:es)?|migration|mvp|prototype|"
            r"checkout\s+page|contact\s+page|about\s+page|home\s+page)\b",
            re.IGNORECASE,
        ),
        priority=3,
    ),
    _ExtractionRule(
        category="deliverable",
        label="Deliverable",
        regex=re.compile(
            r"\b(?:(?:website|web\s*site|site)"
            r"(?!\s+(?:content|copy|photos?|images?|assets?|text|owner|"
            r"credentials|link|url|domain|hosting)\b)|"
            r"online\s+store|mobile\s+app|web\s+app|dashboard|"
            r"admin\s+panel|portal|microsite|brand\s+identity|"
            r"logo\s+design|logo)\b",
            re.IGNORECASE,
        ),
        priority=2,
    ),
    # --- Features ---
    _ExtractionRule(
        category="feature",
        label="Feature",
        regex=re.compile(
            r"\b(?:shopping\s+cart|cart\s+option|contact\s+form|"
            r"payment\s+(?:gateway|integration|processing|checkout)|"
            r"user\s+(?:authentication|auth|login|accounts?|roles?|dashboard|profile)|"
            r"admin\s+(?:panel|dashboard|portal|console)|"
            r"booking\s+(?:calendar|system|flow|form)|"
            r"inventory\s+(?:sync|management|tracking)|"
            r"return(?:s|\s+and\s+refund)?\s+flow|refund\s+flow|"
            r"shipping\s+(?:zones?|rates?|tracking|integration)|"
            r"tax\s+(?:calculation|rules?)|gst\s+invoic(?:e|ing)|"
            r"order\s+tracking|delivery\s+tracking|dark\s+mode|"
            r"push\s+notifications?|email\s+(?:notifications?|receipts?|alerts?)|"
            r"whatsapp\s+(?:order(?:\s+button)?|alerts?|chat|notifications?|integration)|"
            r"live\s+chat|password\s+reset|role[\s-]+based\s+access|"
            r"smooth\s+animations?|lightweight\s+animations?|"
            r"multi[\s-]?language|search\s+(?:bar|filters?|functionality)|"
            r"product\s+(?:catalogue|catalog|upload|filter(?:s|ing)?|listing))\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    _ExtractionRule(
        category="feature",
        label="Feature",
        regex=re.compile(
            r"\b(?:checkout|cart|authentication|auth|login|signup|sign[\s-]+up|"
            r"wishlist|blog|newsletter|analytics|invoic(?:e|ing)|notifications?|"
            r"animations?|dashboard|seo|cms|rbac|api)\b",
            re.IGNORECASE,
        ),
        priority=2,
    ),
    _ExtractionRule(
        category="feature",
        label="Feature",
        regex=re.compile(r"\b(?:search|filters?)\b", re.IGNORECASE),
        priority=2,
        noun_only_pos=True,
    ),
    # --- Technologies / providers ---
    _ExtractionRule(
        category="technology",
        label="Technology reference",
        regex=re.compile(
            r"\b(?:razorpay|stripe|paypal|paytm|phonepe|cashfree|upi|cod|"
            r"cash\s+on\s+delivery|shopify|woocommerce|wordpress|webflow|"
            r"framer|wix|squarespace|react\s+native|next\.?js|node\.?js|"
            r"react|vue|angular|svelte|tailwind(?:\s+css)?|typescript|"
            r"python|fastapi|django|flask|php|laravel|firebase|supabase|"
            r"mongodb|postgresql|postgres|mysql|sqlite|aws|gcp|azure|"
            r"vercel|netlify|docker|flutter|swift|kotlin|ios|android|"
            r"oauth|jwt|google\s+(?:analytics|maps|auth)|mailchimp|twilio|"
            r"whatsapp\s+business\s+api)\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    # --- Budgets ---
    _ExtractionRule(
        category="budget",
        label="Budget stated",
        regex=re.compile(
            rf"(?<!\w){_CURRENCY_PREFIX}\d[\d,]*(?:\.\d{{1,2}})?"
            r"(?:\s*(?:k|lakh|lakhs|lac|cr|crore|million|m))?\b",
            re.IGNORECASE,
        ),
        priority=5,
    ),
    _ExtractionRule(
        category="budget",
        label="Budget stated",
        regex=re.compile(
            rf"\b\d[\d,]*(?:\.\d{{1,2}})?\s*(?:k\s+)?{_CURRENCY_SUFFIX}\b",
            re.IGNORECASE,
        ),
        priority=5,
    ),
    _ExtractionRule(
        category="budget",
        label="Budget stated (currency missing)",
        regex=re.compile(
            r"\b(?:budget|cost|price|pricing|fee|fees|quote|spend)\s+"
            r"(?:is\s+|of\s+|around\s+|about\s+|approx\.?\s+|under\s+|"
            r"max\.?\s+|up\s+to\s+|at\s+most\s+)?"
            r"\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:k|lakh|lakhs|lac|cr|crore))?\b",
            re.IGNORECASE,
        ),
        priority=4,
        is_ambiguous=True,
        risk_reason="Currency is not specified for this budget amount.",
    ),
    # --- Timelines / dates ---
    _ExtractionRule(
        category="timeline",
        label="Target date",
        regex=re.compile(
            rf"\b(?:\d{{4}}-\d{{2}}-\d{{2}}|"
            rf"\d{{1,2}}[/-]\d{{1,2}}[/-]\d{{2,4}}|"
            rf"{_MONTH_PATTERN}\s+\d{{1,2}}(?:st|nd|rd|th)?(?:,?\s+\d{{4}})?|"
            rf"\d{{1,2}}(?:st|nd|rd|th)?\s+{_MONTH_PATTERN}(?:,?\s+\d{{4}})?)\b",
            re.IGNORECASE,
        ),
        priority=5,
    ),
    _ExtractionRule(
        category="timeline",
        label="Stated duration",
        regex=re.compile(
            rf"\b(?:in|within|over)\s+{_NUMBER_WORD}\s+"
            r"(?:working\s+|business\s+)?(?:days?|weeks?|months?)\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    _ExtractionRule(
        category="timeline",
        label="Relative/floating deadline",
        regex=re.compile(
            r"\b(?:(?:before|by|on|after|next|this|coming)\s+(?:next\s+)?"
            r"(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
            r"mon|tue|wed|thu|fri|sat|sun|week|weekend|month|year|"
            r"festival|diwali|puja|christmas|eid|holi|holiday)|"
            r"end\s+of\s+(?:the\s+)?(?:day|week|month|quarter|year|q[1-4])|"
            r"q[1-4](?:\s+\d{4})?|"
            r"tomorrow|tonight|today|"
            r"after\s+(?:our|the)\s+(?:meeting|call|demo|approval)|"
            r"once\s+(?:funding|the\s+deal)\s+closes|"
            r"before\s+(?:the\s+)?launch)\b",
            re.IGNORECASE,
        ),
        priority=4,
        is_ambiguous=True,
        risk_reason="Relative or event-anchored date has no concrete calendar date.",
    ),
    # --- Constraints ---
    _ExtractionRule(
        category="constraint",
        label="Constraint",
        regex=re.compile(
            r"\b(?:mobile[\s-]+first|mobile[\s-]+responsive|"
            r"responsive(?:\s+(?:design|layout|site|website|on\s+mobile))?|"
            r"wcag(?:\s+[\d.]+)?|accessible|accessibility|multi[\s-]?currency|"
            r"offline[\s-]?first|no\s+template|"
            r"(?:\d+|one|two|three|four|five)\s+(?:rounds?\s+of\s+)?revisions?|"
            r"\d[\d,]*\s+(?:products?|items?|skus?|users?|screens?|sections?|languages?))\b",
            re.IGNORECASE,
        ),
        priority=4,
    ),
    _ExtractionRule(
        category="constraint",
        label="Performance/quality target",
        regex=re.compile(
            r"\b(?:loads?\s+(?:instantly|very\s+fast|fast|quickly)"
            r"(?:\s+on\s+mobile)?|instant\s+load(?:ing)?|"
            r"seo[\s-]?(?:ready|friendly|optimized|optimised))\b",
            re.IGNORECASE,
        ),
        priority=4,
        is_ambiguous=True,
        risk_reason="Subjective performance or SEO target lacks measurable criteria.",
    ),
)

_RESP_VERBS = frozenset(
    {
        "provide",
        "supply",
        "send",
        "share",
        "upload",
        "forward",
        "handle",
        "manage",
        "own",
        "deliver",
        "give",
    }
)
_APPROVAL_VERBS = frozenset({"approve", "review", "sign"})
_RESP_OBJECTS = frozenset(
    {
        "content",
        "copy",
        "photo",
        "photos",
        "image",
        "images",
        "picture",
        "pictures",
        "logo",
        "video",
        "videos",
        "text",
        "asset",
        "assets",
        "branding",
        "credential",
        "credentials",
        "access",
        "domain",
        "hosting",
        "design",
        "ref",
        "refs",
        "reference",
        "references",
        "product",
        "products",
        "price",
        "prices",
        "detail",
        "details",
        "data",
        "list",
        "catalog",
        "catalogue",
        "look",
        "final",
    }
)
_QUESTION_SUBJECTS = frozenset({"who", "what", "which"})
_NON_MONEY_FOLLOWERS = frozenset(
    {
        "user",
        "users",
        "visitor",
        "visitors",
        "view",
        "views",
        "follower",
        "followers",
        "download",
        "downloads",
        "item",
        "items",
        "product",
        "products",
        "page",
        "pages",
    }
)
_RELATIVE_DATE_HINTS = re.compile(
    r"\b(?:next|this|coming|last|tomorrow|tonight|today|friday|monday|tuesday|"
    r"wednesday|thursday|saturday|sunday|week|month|quarter|year|end\s+of|"
    r"festival|holiday|meeting|soon|later|asap)\b",
    re.IGNORECASE,
)
_EXPLICIT_DATE_HINTS = re.compile(
    rf"(?:\d{{4}}-\d{{2}}-\d{{2}}|\d{{1,2}}[/-]\d{{1,2}}[/-]\d{{2,4}}|"
    rf"{_MONTH_PATTERN}\s+\d{{1,2}}|\d{{1,2}}(?:st|nd|rd|th)?\s+{_MONTH_PATTERN}|"
    rf"\b{_NUMBER_WORD}\s+(?:working\s+|business\s+)?(?:days?|weeks?|months?)\b)",
    re.IGNORECASE,
)
_DURATION_ONLY_RE = re.compile(
    rf"^{_NUMBER_WORD}\s+(?:working\s+|business\s+)?(?:days?|weeks?|months?)$",
    re.IGNORECASE,
)
_GENERIC_DATE_NOISE = frozenset(
    {"daily", "weekly", "monthly", "annual", "annually", "yearly", "day", "the day"}
)
_CURRENCY_HINT_RE = re.compile(
    rf"(?:{_CURRENCY_PREFIX}|{_CURRENCY_SUFFIX})", re.IGNORECASE
)
_MAX_RESP_SPAN_CHARS = 80


@dataclass(frozen=True)
class _RawHit:
    priority: int
    start: int
    end: int
    category: str
    summary: str
    is_ambiguous: bool = False
    risk_reason: str | None = None


@lru_cache(maxsize=1)
def get_nlp() -> Language:
    """Load configured spaCy pipeline lazily."""
    return spacy.load(get_settings().spacy_model)


def _trim_bounds(text: str, start: int, end: int) -> tuple[int, int] | None:
    while start < end and text[start] in _LEADING_TRIM:
        start += 1
    while end > start and text[end - 1] in _TRAILING_TRIM:
        end -= 1
    if start >= end:
        return None
    return start, end


def _is_valid_page_list(phrase: str) -> bool:
    stripped = re.sub(r"\bpages?\b", "", phrase, flags=re.IGNORECASE)
    tokens = re.findall(r"[A-Za-z]+", stripped.lower())
    if not tokens:
        return False
    return not any(tok in _NON_PAGE_WORDS for tok in tokens)


def _span_is_noun_like(doc: Doc, start: int, end: int) -> bool:
    tokens = [tok for tok in doc if tok.idx < end and tok.idx + len(tok.text) > start]
    return bool(tokens) and any(
        tok.pos_ in {"NOUN", "PROPN", "ADJ"} for tok in tokens
    )


def _find_subject_token(verb: Token) -> Token | None:
    for child in verb.children:
        if child.dep_ in {"nsubj", "nsubjpass"}:
            return child
    if verb.dep_ == "xcomp" and verb.head != verb:
        for child in verb.head.children:
            if child.dep_ in {"nsubj", "nsubjpass"}:
                return child
    return None


def _collect_responsibility_hits(text: str, doc: Doc) -> list[_RawHit]:
    hits: list[_RawHit] = []
    if text.strip().endswith("?"):
        return hits

    for match in _ALREADY_HAVE_RE.finditer(text):
        bounds = _trim_bounds(text, match.start(), match.end())
        if bounds is not None:
            start, end = bounds
            hits.append(
                _RawHit(
                    priority=4,
                    start=start,
                    end=end,
                    category="responsibility",
                    summary=f"Client-supplied asset: {text[start:end]}",
                )
            )

    for token in doc:
        lemma = token.lemma_.lower()
        if lemma not in _RESP_VERBS and lemma not in _APPROVAL_VERBS:
            continue

        subj = _find_subject_token(token)
        if subj is None or subj.lower_ in _QUESTION_SUBJECTS:
            continue

        is_approval = lemma in _APPROVAL_VERBS
        has_sign_off = lemma == "sign" and any(
            child.lower_ == "off" for child in token.children
        )
        obj_tokens = [
            child
            for child in token.children
            if child.dep_ in {"dobj", "pobj", "attr", "oprd"}
        ]
        if not obj_tokens:
            for child in token.children:
                if child.dep_ == "prep":
                    obj_tokens.extend(gc for gc in child.children if gc.dep_ == "pobj")

        matches_object = any(
            obj.lemma_.lower() in _RESP_OBJECTS
            or obj.lower_ in _RESP_OBJECTS
            for obj in obj_tokens
        )
        if not (has_sign_off or (is_approval and obj_tokens) or matches_object):
            continue

        subj_tokens = [
            tok for tok in subj.subtree if tok.i <= subj.i and subj.i - tok.i <= 4
        ]
        end_candidates = [token.idx + len(token.text)]
        for child in token.children:
            if child.dep_ in {"prt", "dobj", "prep"}:
                end_candidates.extend(
                    tok.idx + len(tok.text) for tok in child.subtree
                )

        raw_start = min(tok.idx for tok in subj_tokens)
        raw_end = max(end_candidates)
        if raw_end - raw_start > _MAX_RESP_SPAN_CHARS:
            continue

        bounds = _trim_bounds(text, raw_start, raw_end)
        if bounds is None:
            continue
        start, end = bounds
        label = "Approval responsibility" if is_approval else "Responsibility"
        hits.append(
            _RawHit(
                priority=3,
                start=start,
                end=end,
                category="responsibility",
                summary=f"{label}: {text[start:end]}",
            )
        )

    return hits


def _collect_entity_hits(text: str, doc: Doc) -> list[_RawHit]:
    hits: list[_RawHit] = []
    for ent in doc.ents:
        bounds = _trim_bounds(text, ent.start_char, ent.end_char)
        if bounds is None:
            continue
        start, end = bounds
        phrase = text[start:end]
        lower = phrase.lower()

        if ent.label_ == "DATE":
            if lower in _GENERIC_DATE_NOISE or not re.search(r"[A-Za-z0-9]", phrase):
                continue
            if re.fullmatch(r"\d{1,3}", phrase):
                continue
            if _DURATION_ONLY_RE.fullmatch(phrase):
                hits.append(
                    _RawHit(
                        priority=3,
                        start=start,
                        end=end,
                        category="timeline",
                        summary=f"Stated duration: {phrase}",
                    )
                )
            elif _EXPLICIT_DATE_HINTS.search(phrase):
                hits.append(
                    _RawHit(
                        priority=3,
                        start=start,
                        end=end,
                        category="timeline",
                        summary=f"Target date: {phrase}",
                    )
                )
            elif _RELATIVE_DATE_HINTS.search(phrase):
                hits.append(
                    _RawHit(
                        priority=3,
                        start=start,
                        end=end,
                        category="timeline",
                        summary=f"Relative/floating deadline: {phrase}",
                        is_ambiguous=True,
                        risk_reason=(
                            "Relative or event-anchored date has no concrete "
                            "calendar date."
                        ),
                    )
                )

        elif ent.label_ == "MONEY" and re.search(r"\d", phrase):
            next_tok_idx = ent.end
            if (
                next_tok_idx < len(doc)
                and doc[next_tok_idx].lemma_.lower() in _NON_MONEY_FOLLOWERS
            ):
                continue
            has_currency = bool(_CURRENCY_HINT_RE.search(phrase))
            if has_currency:
                hits.append(
                    _RawHit(
                        priority=3,
                        start=start,
                        end=end,
                        category="budget",
                        summary=f"Budget stated: {phrase}",
                    )
                )
            else:
                hits.append(
                    _RawHit(
                        priority=2,
                        start=start,
                        end=end,
                        category="budget",
                        summary=f"Budget stated (currency missing): {phrase}",
                        is_ambiguous=True,
                        risk_reason="Currency is not specified for this budget amount.",
                    )
                )

    return hits


def _overlaps(start: int, end: int, intervals: list[tuple[int, int]]) -> bool:
    return any(
        start < used_end and end > used_start for used_start, used_end in intervals
    )


def _extract_from_segment(
    segment: CleanedSegment,
    doc: Doc,
) -> list[CandidateRequirement]:
    text = segment.text
    if not text.strip():
        return []

    hits: list[_RawHit] = []

    for match in _EXPLICIT_PAGE_LABEL_RE.finditer(text):
        bounds = _trim_bounds(text, match.start(), match.end())
        if bounds is not None:
            start, end = bounds
            hits.append(
                _RawHit(
                    priority=5,
                    start=start,
                    end=end,
                    category="deliverable",
                    summary=f"Explicit pages: {text[start:end]}",
                )
            )

    for match in _EXPLICIT_PAGE_LIST_RE.finditer(text):
        bounds = _trim_bounds(text, match.start(), match.end())
        if bounds is None:
            continue
        start, end = bounds
        phrase = text[start:end]
        if _is_valid_page_list(phrase):
            hits.append(
                _RawHit(
                    priority=5,
                    start=start,
                    end=end,
                    category="deliverable",
                    summary=f"Explicit pages: {phrase}",
                )
            )

    for rule in _RULES:
        for match in rule.regex.finditer(text):
            bounds = _trim_bounds(text, match.start(), match.end())
            if bounds is None:
                continue
            start, end = bounds
            if rule.noun_only_pos and not _span_is_noun_like(doc, start, end):
                continue
            phrase = text[start:end]
            hits.append(
                _RawHit(
                    priority=rule.priority,
                    start=start,
                    end=end,
                    category=rule.category,
                    summary=f"{rule.label}: {phrase}",
                    is_ambiguous=rule.is_ambiguous,
                    risk_reason=rule.risk_reason,
                )
            )

    hits.extend(_collect_responsibility_hits(text, doc))
    hits.extend(_collect_entity_hits(text, doc))

    hits.sort(key=lambda item: (-item.priority, -(item.end - item.start), item.start))

    used_intervals: list[tuple[int, int]] = []
    selected: list[_RawHit] = []
    for hit in hits:
        if _overlaps(hit.start, hit.end, used_intervals):
            continue
        used_intervals.append((hit.start, hit.end))
        selected.append(hit)

    selected.sort(key=lambda item: (item.start, item.end))

    return [
        CandidateRequirement(
            category=hit.category,
            summary=hit.summary,
            phrase=text[hit.start : hit.end],
            raw_start=segment.raw_start + hit.start,
            raw_end=segment.raw_start + hit.end,
            sender=segment.sender,
            timestamp=segment.timestamp,
            is_ambiguous=hit.is_ambiguous,
            risk_reason=hit.risk_reason,
        )
        for hit in selected
    ]


def extract_candidates(segments: list[CleanedSegment]) -> list[CandidateRequirement]:
    """Extract explicit deliverables, dates, budgets, and constraints using spaCy.

    Owner: Track 1 — Rajarshi.
    """
    if not segments:
        return []

    nlp = get_nlp()
    docs = nlp.pipe([segment.text for segment in segments])

    candidates: list[CandidateRequirement] = []
    for segment, doc in zip(segments, docs, strict=True):
        candidates.extend(_extract_from_segment(segment, doc))
    return candidates
