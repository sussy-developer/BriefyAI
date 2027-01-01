import re
from dataclasses import dataclass

from app.engine.cleaning.thread_cleaner import CleanedSegment
from app.engine.extraction.nlp_pipeline import CandidateRequirement


@dataclass(frozen=True)
class _ShorthandPattern:
    """Internal regex rule describing one ambiguous shorthand cue."""

    pattern_id: str
    category: str
    summary: str
    regex: re.Pattern[str]
    risk_reason: str
    regional: bool = False
    priority: int = 1


_BRAND_TOKEN = r"[A-Za-z0-9](?:[A-Za-z0-9&.-]*[A-Za-z0-9])?"

_PATTERNS: tuple[_ShorthandPattern, ...] = (
    # --- Core timeline / urgency shorthand ---
    _ShorthandPattern(
        pattern_id="core_plz_asap",
        category="timeline",
        summary="Urgent turnaround requested without a concrete deadline",
        regex=re.compile(
            r"(?<![A-Za-z0-9])(?:plz|pls|please)\s+"
            r"(?:asap|urgent(?:ly)?)(?![A-Za-z0-9])",
            re.IGNORECASE,
        ),
        risk_reason="Informal urgency shorthand omits an exact date and timezone.",
        priority=3,
    ),
    _ShorthandPattern(
        pattern_id="core_as_soon_as_possible",
        category="timeline",
        summary="Open-ended urgency without a delivery date",
        regex=re.compile(r"\bas\s+soon\s+as\s+possible\b", re.IGNORECASE),
        risk_reason="Does not specify a calendar date or milestone schedule.",
        priority=3,
    ),
    _ShorthandPattern(
        pattern_id="core_asap",
        category="timeline",
        summary="Deadline expressed as ASAP",
        regex=re.compile(r"\ba\.?s\.?a\.?p\.?\b", re.IGNORECASE),
        risk_reason="ASAP sets no concrete launch date or review buffer.",
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="core_eod_eow",
        category="timeline",
        summary="Relative acronym deadline (EOD/EOW/COB)",
        regex=re.compile(r"\b(?:by\s+)?(?:eod|eow|cob)\b", re.IGNORECASE),
        risk_reason="Relative deadline acronym omits the exact date and timezone.",
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="core_urgency_word",
        category="timeline",
        summary="Vague speed or urgency wording",
        regex=re.compile(
            r"\b(?:urgent|urgently|quickly|quick\s+turnaround|"
            r"fast\s+delivery|very\s+fast|super\s+fast|right\s+away|"
            r"soon(?:est)?)\b",
            re.IGNORECASE,
        ),
        risk_reason="Subjective speed wording does not establish a firm deadline.",
        priority=1,
    ),
    # --- Core budget / commercial ambiguity ---
    _ShorthandPattern(
        pattern_id="core_budget_vague",
        category="budget",
        summary="Unquantified budget constraint",
        regex=re.compile(
            r"\b(?:budget\s+(?:is\s+)?(?:tight|low|limited|small|flexible|"
            r"open|tbd|negotiable)|tight\s+budget|low\s+budget|limited\s+budget|"
            r"flexible\s+budget|budget[\s-]+friendly|best\s+(?:price|rate|quote)|"
            r"reasonable\s+(?:price|rate|budget)|"
            r"cheap(?:est)?(?:\s+(?:possible|option|solution))?)\b",
            re.IGNORECASE,
        ),
        risk_reason="No numeric budget range or currency is specified.",
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="core_affordable",
        category="budget",
        summary="Subjective pricing term without a numeric range",
        regex=re.compile(
            r"\b(?:affordable|cheap|cheapest|inexpensive)\b",
            re.IGNORECASE,
        ),
        risk_reason="Affordability depends on an unstated budget and currency.",
        priority=1,
    ),
    # --- Core vague style / subjective design words ---
    _ShorthandPattern(
        pattern_id="core_vague_style",
        category="style",
        summary="Subjective design or quality adjective",
        regex=re.compile(
            r"\b(?:modern|simple|clean|minimal(?:ist)?|sleek|professional|"
            r"user[\s-]+friendly|attractive|catchy|aesthetic|premium|classy|"
            r"fancy|trendy|cool|nice[\s-]+looking|good[\s-]+looking|"
            r"eye[\s-]+catching)\b",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Subjective visual/UX wording needs concrete examples or acceptance cues."
        ),
        priority=1,
    ),
    # --- Core reference / cloning cues ---
    _ShorthandPattern(
        pattern_id="core_basic_site_like",
        category="reference",
        summary="Unscoped reference comparison",
        regex=re.compile(
            r"\b(?:basic|simple|modern)\s+(?:site|website|store|app|page)\s+"
            rf"like\s+{_BRAND_TOKEN}",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Does not specify which features or layouts should match the reference."
        ),
        priority=3,
    ),
    _ShorthandPattern(
        pattern_id="core_exact_clone",
        category="reference",
        summary="Exact-clone or copy request",
        regex=re.compile(
            r"\b(?:exact\s+copy|exact\s+clone|pixel[\s-]+for[\s-]+pixel|"
            rf"copy[\s-]+paste|clone\s+of\s+{_BRAND_TOKEN})\b",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Cloning language creates brand, copyright, and hidden feature-scope risk."
        ),
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="core_similar_to",
        category="reference",
        summary="External brand or style reference",
        regex=re.compile(
            r"\b(?:similar\s+to|inspired\s+by|just\s+like|feels?\s+like|"
            rf"looks?\s+like|vibe\s+(?:of|like))\s+{_BRAND_TOKEN}",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Clarify whether the reference applies to layout, tone, or functionality."
        ),
        priority=2,
    ),
    # --- Core scope catch-alls & effort minimizers ---
    _ShorthandPattern(
        pattern_id="core_effort_minimizer",
        category="scope",
        summary="Effort-minimizing phrasing",
        regex=re.compile(
            r"\b(?:just\s+a\s+(?:quick|small|simple)\s+"
            r"(?:change|fix|tweak|update)|"
            r"quick\s+(?:tweak|fix|change|update|favor|job|task)|"
            r"small\s+(?:tweak|fix|change|update|task)|"
            r"minor\s+changes?|"
            r"(?:should\s+)?only\s+takes?\s+(?:an?\s+)?"
            r"(?:hour|couple\s+(?:of\s+)?hours|few\s+(?:minutes|hours)|day))\b",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Understates likely effort until exact deliverables and edge cases are set."
        ),
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="core_open_ended_scope",
        category="scope",
        summary="Open-ended scope catch-all",
        regex=re.compile(
            r"(?<![A-Za-z0-9])(?:etc\.?|and\s+more|and\s+all|and\s+so\s+on|"
            r"and\s+other\s+(?:tasks?|things?|features?|pages?|stuff)|"
            r"things?\s+like\s+that|stuff\s+like\s+that|all\s+in\s+one|"
            r"end[\s-]+to[\s-]+end|a\s+to\s+z|full\s+package|"
            r"complete\s+solution)(?![A-Za-z0-9])",
            re.IGNORECASE,
        ),
        risk_reason="Leaves the final list of included items undefined.",
        priority=2,
    ),
    # --- Core approval / definition-of-done vagueness ---
    _ShorthandPattern(
        pattern_id="core_approval_vagueness",
        category="approval",
        summary="Undefined approval or revision boundary",
        regex=re.compile(
            r"\b(?:i(?:'|\u2019)?ll\s+know\s+it\s+when\s+i\s+see\s+it|"
            r"know\s+it\s+when\s+i\s+see\s+it|up\s+to\s+you|you\s+decide|"
            r"your\s+(?:call|wish|choice)|use\s+your\s+(?:own\s+)?judgment|"
            r"whatever\s+works|surprise\s+me|unlimited\s+revisions?)\b",
            re.IGNORECASE,
        ),
        risk_reason="No objective sign-off criterion or revision cap is established.",
        priority=3,
    ),
    # --- Regional / Hinglish / Benglish pack ---
    _ShorthandPattern(
        pattern_id="regional_urgency_phrase",
        category="timeline",
        summary="Regional urgency phrasing without a concrete date",
        regex=re.compile(
            r"\b(?:urgent\s+(?:hai|h|ahe|ache|chahiye)|"
            r"jaldi\s+(?:se|ban(?:a|ao|iye)|chahiye|kar(?:o|do|e))|"
            r"khub\s+taratari|ekdom\s+taratari|abhi\s+chahiye|"
            r"turant\s+chahiye|aaj\s+(?:hi|ke\s+aaj)\s+chahiye|"
            r"jitna\s+jaldi\s+ho\s+sake)\b",
            re.IGNORECASE,
        ),
        risk_reason="Urgency cue provides no firm delivery date or milestone.",
        regional=True,
        priority=3,
    ),
    _ShorthandPattern(
        pattern_id="regional_urgency_word",
        category="timeline",
        summary="Regional urgency shorthand",
        regex=re.compile(
            r"\b(?:jaldi|turant|taratari|fatafat|ekhuni)\b",
            re.IGNORECASE,
        ),
        risk_reason="Expresses urgency without stating an exact deadline.",
        regional=True,
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="regional_budget",
        category="budget",
        summary="Regional unquantified budget cue",
        regex=re.compile(
            r"\b(?:budget\s+(?:tight|kam|kom)(?:\s+(?:hai|h|ache|ahe))?|"
            r"(?:kam|kom)\s+budget(?:\s+(?:mein|me|e))?|"
            r"sasta(?:\s+(?:mein|me))?|saste\s+(?:mein|me)|"
            r"thoda\s+adjust\s+kar\s*(?:lo|lena|dijiye)|"
            r"kom\s+takay?)\b",
            re.IGNORECASE,
        ),
        risk_reason="Signals budget pressure without naming an amount or currency.",
        regional=True,
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="regional_ref_clone",
        category="reference",
        summary="Regional brand-similarity reference",
        regex=re.compile(
            r"\b(?!(?:amar|tomar|tar|amader|tomader|tader|ei|oi|se|"
            r"aaj|aj|kal|ekhon|age|pore|ek)\b)"
            r"[A-Za-z0-9][A-Za-z0-9&.-]{1,25}\s+"
            r"(?:er\s+moto|ki\s+tarah|jais[ae])"
            r"(?:\s+same\s*(?:to|2)\s*same)?\b",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Unclear whether this asks for loose inspiration or an exact clone."
        ),
        regional=True,
        priority=3,
    ),
    _ShorthandPattern(
        pattern_id="regional_same_to_same",
        category="reference",
        summary="Exact-copy shorthand ('same to same')",
        regex=re.compile(r"\bsame\s*(?:to|2)\s*same\b", re.IGNORECASE),
        risk_reason="Does not clarify which elements can or cannot be copied verbatim.",
        regional=True,
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="regional_scope_catchall",
        category="scope",
        summary="Regional open-ended or minimizing scope phrase",
        regex=re.compile(
            r"\b(?:sab\s+kuch|sobkichu|shobkichu|baaki\s+sab|baki\s+shob|"
            r"jo\s+bhi\s+(?:chahiye|lagega|lagbe)|chhota\s+(?:sa\s+)?kaam|"
            r"choto\s+kaaj|simple\s+sa|basic\s+sa|bas\s+thoda\s+sa)\b",
            re.IGNORECASE,
        ),
        risk_reason="Leaves concrete deliverables and scope boundaries unspecified.",
        regional=True,
        priority=2,
    ),
    _ShorthandPattern(
        pattern_id="regional_approval_deferral",
        category="approval",
        summary="Regional deferred decision cue",
        regex=re.compile(
            r"\b(?:aap\s+dekh\s+lo|apne\s+hisab\s+se|tumi\s+dekhe\s+nao|"
            r"nije\s+dekhe\s+nao|aapki\s+marzi|tomar\s+iccha(?:\s+moto)?)\b",
            re.IGNORECASE,
        ),
        risk_reason=(
            "Defers choices to the builder without explicit sign-off criteria."
        ),
        regional=True,
        priority=2,
    ),
)


def _overlaps(start: int, end: int, intervals: list[tuple[int, int]]) -> bool:
    """Return True if [start, end) intersects any already-accepted interval."""
    return any(start < used_end and end > used_start for used_start, used_end in intervals)


def _detect_in_segment(
    segment: CleanedSegment,
    active_patterns: list[_ShorthandPattern],
) -> list[CandidateRequirement]:
    text = segment.text
    if not text:
        return []

    raw_hits: list[tuple[int, int, int, int, _ShorthandPattern]] = []
    for pattern in active_patterns:
        for match in pattern.regex.finditer(text):
            start, end = match.span()
            if start < end:
                raw_hits.append((pattern.priority, end - start, start, end, pattern))

    # Higher priority first, then longer span, then earlier position.
    raw_hits.sort(key=lambda item: (-item[0], -item[1], item[2]))

    used_intervals: list[tuple[int, int]] = []
    selected: list[tuple[int, int, _ShorthandPattern]] = []
    for _, _, start, end, pattern in raw_hits:
        if _overlaps(start, end, used_intervals):
            continue
        used_intervals.append((start, end))
        selected.append((start, end, pattern))

    # Emit findings in natural reading order.
    selected.sort(key=lambda item: (item[0], item[1]))

    return [
        CandidateRequirement(
            category=pattern.category,
            summary=pattern.summary,
            phrase=text[start:end],
            raw_start=segment.raw_start + start,
            raw_end=segment.raw_start + end,
            sender=segment.sender,
            timestamp=segment.timestamp,
            is_ambiguous=True,
            risk_reason=pattern.risk_reason,
        )
        for start, end, pattern in selected
    ]


def detect_informal_shorthand(
    segments: list[CleanedSegment],
    hinglish_enabled: bool = True,
) -> list[CandidateRequirement]:
    """Detect informal business chat and South Asian/Hinglish shorthand patterns.

    Owner: Track 1 — Rajarshi.
    """
    if not segments:
        return []

    active_patterns = [
        pattern for pattern in _PATTERNS if not pattern.regional or hinglish_enabled
    ]

    findings: list[CandidateRequirement] = []
    for segment in segments:
        findings.extend(_detect_in_segment(segment, active_patterns))
    return findings
