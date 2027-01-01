import re
from dataclasses import dataclass

from rapidfuzz import fuzz

from app.engine.extraction.nlp_pipeline import CandidateRequirement
from app.schemas.common import ScopeStatus, TextSpan
from app.schemas.response import FindingItem

_FUZZY_SCORE_CUTOFF = 90.0
_MIN_FUZZY_LEN = 6
_MIN_TOKEN_RATIO = 80.0

_DIGIT_GROUP_RE = re.compile(r"\d+")
_SEPARATOR_FOLD_RE = re.compile(r"[\s-]+")
_OUTER_PUNCT = ".,;:!?\"'()[]{}"

_DEFAULT_UNCLEAR_REASON = "Ambiguous wording requires clarification before quoting."
_BLOCKED_REASON = (
    "Blocked by Quote Gate: no verbatim match found in original request."
)


@dataclass(frozen=True)
class _VerifiedDraft:
    category: str
    summary: str
    status: ScopeStatus
    evidence: TextSpan | None
    risk_reason: str | None


def _trim_span(raw_text: str, start: int, end: int) -> tuple[int, int] | None:
    """Trim outer whitespace while keeping indices anchored inside raw_text."""
    while start < end and raw_text[start].isspace():
        start += 1
    while end > start and raw_text[end - 1].isspace():
        end -= 1
    if start >= end:
        return None
    return start, end


def _expand_hyphen_edges(raw_text: str, start: int, end: int) -> tuple[int, int]:
    """Expand partial alignments that stop at an internal hyphen boundary."""
    if (
        (raw_text[start] == "-" and start > 0 and raw_text[start - 1].isalnum())
        or (
            start >= 2
            and raw_text[start - 1] == "-"
            and raw_text[start - 2].isalnum()
        )
    ):
        while start > 0 and (
            raw_text[start - 1].isalnum()
            or (
                raw_text[start - 1] == "-"
                and start >= 2
                and raw_text[start - 2].isalnum()
            )
        ):
            start -= 1

    if (
        (
            raw_text[end - 1] == "-"
            and end < len(raw_text)
            and raw_text[end].isalnum()
        )
        or (
            end + 1 < len(raw_text)
            and raw_text[end] == "-"
            and raw_text[end + 1].isalnum()
        )
    ):
        while end < len(raw_text) and (
            raw_text[end].isalnum()
            or (
                raw_text[end] == "-"
                and end + 1 < len(raw_text)
                and raw_text[end + 1].isalnum()
            )
        ):
            end += 1

    return start, end


def _has_word_boundaries(raw_text: str, start: int, end: int) -> bool:
    """Ensure alphanumeric edges do not cut into surrounding words."""
    if start > 0 and raw_text[start].isalnum() and raw_text[start - 1].isalnum():
        return False
    return not (
        end < len(raw_text)
        and raw_text[end - 1].isalnum()
        and raw_text[end].isalnum()
    )


def _find_exact_occurrences(haystack: str, needle: str) -> list[int]:
    positions: list[int] = []
    pos = haystack.find(needle)
    while pos != -1:
        positions.append(pos)
        pos = haystack.find(needle, pos + 1)
    return positions


def _fold_separators(text: str) -> str:
    return _SEPARATOR_FOLD_RE.sub("", text).lower()


def _clean_tokens(text: str) -> list[str]:
    tokens: list[str] = []
    for raw_tok in text.split():
        cleaned = raw_tok.strip(_OUTER_PUNCT).lower()
        if cleaned:
            tokens.append(cleaned)
    return tokens


def _fuzzy_match_is_safe(needle: str, matched: str) -> bool:
    """Guard RapidFuzz recovery against digit edits and single-word swaps."""
    if _DIGIT_GROUP_RE.findall(needle) != _DIGIT_GROUP_RE.findall(matched):
        return False

    if _fold_separators(needle) == _fold_separators(matched):
        return True

    needle_tokens = _clean_tokens(needle)
    matched_tokens = _clean_tokens(matched)
    if not needle_tokens or len(needle_tokens) != len(matched_tokens):
        return False

    return all(
        fuzz.ratio(n_tok, m_tok) >= _MIN_TOKEN_RATIO
        for n_tok, m_tok in zip(needle_tokens, matched_tokens, strict=True)
    )


def _locate_span(
    raw_text: str,
    candidate: CandidateRequirement,
) -> tuple[int, int] | None:
    """Locate a verified verbatim [start, end) span in raw_text or return None."""
    if not raw_text or not candidate.phrase.strip():
        return None

    # Tier 1: exact offset match against immutable raw_text.
    if (
        0 <= candidate.raw_start < candidate.raw_end <= len(raw_text)
        and raw_text[candidate.raw_start : candidate.raw_end] == candidate.phrase
    ):
        return _trim_span(raw_text, candidate.raw_start, candidate.raw_end)

    trimmed_phrase = candidate.phrase.strip()
    target_start = max(0, candidate.raw_start)

    # Tier 2a: exact-case substring recovery (word-boundary guarded).
    exact_hits = [
        (pos, pos + len(trimmed_phrase))
        for pos in _find_exact_occurrences(raw_text, trimmed_phrase)
        if _has_word_boundaries(raw_text, pos, pos + len(trimmed_phrase))
    ]
    if exact_hits:
        return min(exact_hits, key=lambda span: abs(span[0] - target_start))

    # Tier 2b: case-insensitive exact substring recovery (safe-length only).
    lower_raw = raw_text.lower()
    lower_phrase = trimmed_phrase.lower()
    if len(lower_raw) == len(raw_text) and len(lower_phrase) == len(trimmed_phrase):
        ci_hits = [
            (pos, pos + len(trimmed_phrase))
            for pos in _find_exact_occurrences(lower_raw, lower_phrase)
            if _has_word_boundaries(raw_text, pos, pos + len(trimmed_phrase))
        ]
        if ci_hits:
            return min(ci_hits, key=lambda span: abs(span[0] - target_start))

    # Tier 3: strictly guarded RapidFuzz alignment for minor typos / hyphenation.
    if len(trimmed_phrase) < _MIN_FUZZY_LEN:
        return None

    alignment = fuzz.partial_ratio_alignment(
        trimmed_phrase,
        raw_text,
        score_cutoff=_FUZZY_SCORE_CUTOFF,
    )
    if alignment is None:
        return None

    trimmed_span = _trim_span(raw_text, alignment.dest_start, alignment.dest_end)
    if trimmed_span is None:
        return None

    start, end = _expand_hyphen_edges(raw_text, *trimmed_span)
    if not _has_word_boundaries(raw_text, start, end):
        return None

    matched_text = raw_text[start:end]
    if not _fuzzy_match_is_safe(trimmed_phrase, matched_text):
        return None

    return start, end


def _merge_draft(existing: _VerifiedDraft, incoming: _VerifiedDraft) -> _VerifiedDraft:
    """Resolve duplicate findings conservatively (UNCLEAR beats CONFIRMED)."""
    if existing.status == incoming.status:
        risk_reason = existing.risk_reason or incoming.risk_reason
        summary = (
            existing.summary
            if len(existing.summary) >= len(incoming.summary)
            else incoming.summary
        )
        return _VerifiedDraft(
            category=existing.category,
            summary=summary,
            status=existing.status,
            evidence=existing.evidence,
            risk_reason=risk_reason,
        )
    if incoming.status == ScopeStatus.UNCLEAR:
        return incoming
    return existing


def verify_candidates(
    raw_text: str,
    candidates: list[CandidateRequirement],
) -> list[FindingItem]:
    """Enforce the deterministic Quote-or-Block Verification Gate.

    Every Confirmed or Unclear item must match an exact verbatim substring and
    character offset in `raw_text` (verified via exact indexing / RapidFuzz
    alignment). Unanchored candidates are blocked and downgraded to Missing /
    To be confirmed.

    Owner: Track 2 — Parnavo Goswami.
    """
    if not candidates:
        return []

    anchored: dict[tuple[str, int, int], _VerifiedDraft] = {}
    missing: dict[tuple[str, str], _VerifiedDraft] = {}

    for candidate in candidates:
        span_bounds = _locate_span(raw_text, candidate)
        if span_bounds is None:
            reason = (
                f"{candidate.risk_reason} {_BLOCKED_REASON}"
                if candidate.risk_reason
                else _BLOCKED_REASON
            )
            draft = _VerifiedDraft(
                category=candidate.category,
                summary=candidate.summary,
                status=ScopeStatus.MISSING,
                evidence=None,
                risk_reason=reason,
            )
            miss_key = (draft.category, draft.summary.strip().lower())
            if miss_key not in missing:
                missing[miss_key] = draft
            continue

        start, end = span_bounds
        evidence = TextSpan(
            start=start,
            end=end,
            quote=raw_text[start:end],
            sender=candidate.sender,
            timestamp=candidate.timestamp,
        )
        if candidate.is_ambiguous:
            status = ScopeStatus.UNCLEAR
            risk_reason = candidate.risk_reason or _DEFAULT_UNCLEAR_REASON
        else:
            status = ScopeStatus.CONFIRMED
            risk_reason = candidate.risk_reason

        draft = _VerifiedDraft(
            category=candidate.category,
            summary=candidate.summary,
            status=status,
            evidence=evidence,
            risk_reason=risk_reason,
        )
        anchor_key = (draft.category, start, end)
        if anchor_key in anchored:
            anchored[anchor_key] = _merge_draft(anchored[anchor_key], draft)
        else:
            anchored[anchor_key] = draft

    ordered_anchored = sorted(
        anchored.values(),
        key=lambda item: (
            item.evidence.start if item.evidence is not None else 0,
            item.evidence.end if item.evidence is not None else 0,
            item.category,
        ),
    )
    ordered = [*ordered_anchored, *missing.values()]

    return [
        FindingItem(
            id=f"req-{idx:03d}",
            category=draft.category,
            summary=draft.summary,
            status=draft.status,
            evidence=draft.evidence,
            risk_reason=draft.risk_reason,
            is_conflict=False,
        )
        for idx, draft in enumerate(ordered, start=1)
    ]
