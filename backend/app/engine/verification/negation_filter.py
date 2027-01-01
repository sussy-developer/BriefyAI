import re
from collections.abc import Sequence
from dataclasses import replace

from spacy.tokens import Doc, Token

from app.engine.cleaning.thread_cleaner import CleanedSegment
from app.engine.extraction.nlp_pipeline import CandidateRequirement, get_nlp

_EXCLUDABLE_CATEGORIES = frozenset(
    {"deliverable", "feature", "technology", "constraint", "style"}
)
_NOMINAL_POS = frozenset({"NOUN", "PROPN", "PRON", "ADJ", "NUM"})

_LINE_OR_HARD_SEP_RE = re.compile(r"[\r\n;]+|[.!?]+(?=\s|$)")
_SAFE_COMMA_SPLIT_RE = re.compile(
    r",\s+(?=(?:but|however|actually|also)\b|"
    r"and\s+(?:we|i|you|they|he|she|it|no|not|skip|don['\u2019]t|do\s+not|"
    r"add|include|build|create|make|keep|maybe|might|probably)\b|"
    r"(?:we|i|you|they)\s+(?:need|want|have|will|should|can|must|already|"
    r"don['\u2019]t|do\s+not|are|['\u2019]re)\b|"
    r"(?:add|include|build|create|keep|make|skip|remove|drop|exclude|avoid)\s+)",
    re.IGNORECASE,
)

_LEADING_NO_CONSTRAINT_RE = re.compile(r"^no\s+", re.IGNORECASE)
_CORRELATIVE_NOT_ONLY_RE = re.compile(
    r"\bnot\s+(?:only|just|merely)\b",
    re.IGNORECASE,
)

_EXCLUSION_VERBS = frozenset(
    {
        "skip",
        "exclude",
        "omit",
        "remove",
        "drop",
        "avoid",
        "cancel",
        "scrap",
        "forgo",
        "ditch",
    }
)

_PRE_PHRASE_EXCLUSION_RE = re.compile(
    r"(?:(?<![A-Za-z0-9])(?:no|without|w/o|not|never|skip|skipping|exclude|"
    r"excluding|omit|remove|drop|avoid|instead\s+of|rather\s+than|"
    r"no\s+need\s+for|not\s+interested\s+in|hold\s+off\s+on|leave\s+out|"
    r"left\s+out)\s+"
    r"(?:(?:a|an|the|any|our|my|this|that)\s+)?)$",
    re.IGNORECASE,
)

_COORDINATED_EXCLUSION_RE = re.compile(
    r"(?<![A-Za-z0-9])(?:no|without|w/o|skip|exclude|omit|remove|drop|avoid|"
    r"do\s+not\s+need|don['\u2019]t\s+need|do\s+not\s+want|don['\u2019]t\s+want|"
    r"not\s+needed|not\s+required)\b[^.!?;\r\n]{0,45}?\b(?:or|nor)\s+"
    r"(?:(?:a|an|the|any)\s+)?$",
    re.IGNORECASE,
)

_HEDGE_CUE_RE = re.compile(
    r"\b(?:maybe|perhaps|probably|possibly|potentially|hopefully|ideally|"
    r"eventually|optional(?:ly)?|might|could|would\s+be\s+nice|"
    r"nice\s+to\s+have|if\s+(?:possible|needed|required|time\s+permits|"
    r"budget\s+allows|we\s+have\s+time|feasible)|"
    r"not\s+sure(?:\s+(?:if|whether|about))?|"
    r"unsure(?:\s+(?:if|whether|about))?|"
    r"don['\u2019]t\s+know\s+(?:if|whether)|"
    r"thinking\s+(?:of|about)|considering|"
    r"in\s+phase\s*2|phase\s*2|for\s+v2|future\s+(?:update|version|release)|"
    r"down\s+the\s+line|later)\b|"
    r"\bmay\b(?!\s+\d)",
    re.IGNORECASE,
)

_CLAUSE_NEGATION_RE = re.compile(
    r"\b(?:not|n['\u2019]t|no|never|without|skip|exclude|omit|remove|drop|avoid)\b|"
    r"(?<![A-Za-z0-9])w/o(?![A-Za-z0-9])",
    re.IGNORECASE,
)


def _split_clause_bounds(
    raw_text: str,
    segments: Sequence[CleanedSegment] | None = None,
) -> list[tuple[int, int]]:
    """Split raw_text (bounded by segments if supplied) into clause intervals."""
    if not raw_text:
        return []

    base_spans: list[tuple[int, int]]
    if segments is not None:
        base_spans = [
            (seg.raw_start, seg.raw_end)
            for seg in segments
            if 0 <= seg.raw_start < seg.raw_end <= len(raw_text)
        ]
    else:
        base_spans = [(0, len(raw_text))]

    hard_spans: list[tuple[int, int]] = []
    for base_start, base_end in base_spans:
        pos = base_start
        for match in _LINE_OR_HARD_SEP_RE.finditer(raw_text, base_start, base_end):
            if match.start() > pos:
                hard_spans.append((pos, match.start()))
            pos = match.end()
        if pos < base_end:
            hard_spans.append((pos, base_end))

    clause_spans: list[tuple[int, int]] = []
    for start, end in hard_spans:
        chunk = raw_text[start:end]
        sub_pos = 0
        for match in _SAFE_COMMA_SPLIT_RE.finditer(chunk):
            if match.start() > sub_pos:
                clause_spans.append((start + sub_pos, start + match.start()))
            sub_pos = match.end()
        if sub_pos < len(chunk):
            clause_spans.append((start + sub_pos, end))

    return clause_spans


def _find_enclosing_clause(
    raw_text: str,
    candidate: CandidateRequirement,
    clause_bounds: list[tuple[int, int]],
) -> tuple[str, int, int] | None:
    """Return (clause_text, rel_start, rel_end) if offsets align cleanly."""
    if (
        candidate.raw_start < 0
        or candidate.raw_end > len(raw_text)
        or candidate.raw_start >= candidate.raw_end
    ):
        return None
    if raw_text[candidate.raw_start : candidate.raw_end] != candidate.phrase:
        return None

    for c_start, c_end in clause_bounds:
        if c_start <= candidate.raw_start and candidate.raw_end <= c_end:
            return (
                raw_text[c_start:c_end],
                candidate.raw_start - c_start,
                candidate.raw_end - c_start,
            )

    return None


def _tokens_in_span(doc: Doc, start: int, end: int) -> list[Token]:
    return [tok for tok in doc if tok.idx < end and tok.idx + len(tok.text) > start]


def _has_correlative_not_only(clause_text: str, rel_start: int) -> bool:
    prefix = clause_text[:rel_start]
    match = _CORRELATIVE_NOT_ONLY_RE.search(prefix)
    return match is not None and (rel_start - match.end()) <= 20


def _verb_is_negated(verb: Token) -> str | None:
    lemma = verb.lemma_.lower()
    if lemma in _EXCLUSION_VERBS:
        return lemma
    if lemma == "leave" and any(c.lower_ == "out" for c in verb.children):
        return "leave out"
    if lemma == "hold" and any(c.lower_ == "off" for c in verb.children):
        return "hold off"
    for child in verb.children:
        if child.dep_ == "neg" and not (
            child.lower_ == "not"
            and child.i + 1 < len(verb.doc)
            and verb.doc[child.i + 1].lower_ in {"only", "just", "merely"}
        ):
            return child.text.lower()
    return None


def _dependency_exclusion_cue(doc: Doc, span_tokens: list[Token]) -> str | None:
    """Walk nominal ancestors to check negation, 'without', or exclusion verbs."""
    for token in span_tokens:
        if any(
            child.dep_ == "det" and child.lower_ == "no" for child in token.children
        ):
            return "no"
        if any(child.dep_ == "neg" and child.i < token.i for child in token.children):
            return "not"

        # Climb nominal heads and nominal coordinations only (do not cross verbs).
        curr: Token = token
        seen: set[int] = set()
        while curr.i not in seen:
            seen.add(curr.i)
            head = curr.head

            if curr.dep_ == "pobj" and head.lower_ in {"without", "w/o"}:
                return head.lower_
            if head == curr:
                if curr.pos_ in {"VERB", "AUX"}:
                    cue = _verb_is_negated(curr)
                    if cue is not None:
                        return cue
                break

            if curr.dep_ == "conj" and head.pos_ in _NOMINAL_POS:
                curr = head
                continue

            if curr.dep_ in {"dobj", "nsubjpass", "nsubj", "attr", "oprd"}:
                if head.pos_ in {"VERB", "AUX"}:
                    cue = _verb_is_negated(head)
                    if cue is not None:
                        return cue
                elif any(
                    child.dep_ == "neg" and child.i < head.i
                    for child in head.children
                ):
                    return "not"
                break

            if curr.dep_ in {"compound", "amod", "nmod", "flat"}:
                curr = head
                continue

            if curr.dep_ == "pobj" and head.dep_ == "prep":
                if head.head.pos_ in {"VERB", "AUX"} and (
                    head.head.lemma_.lower() in _EXCLUSION_VERBS
                ):
                    return head.head.lemma_.lower()
                if head.head.pos_ == "NOUN" and any(
                    c.dep_ == "det" and c.lower_ == "no" for c in head.head.children
                ):
                    return "no"
            break

    return None


def _detect_exclusion_cue(
    clause_text: str,
    rel_start: int,
    rel_end: int,
    doc: Doc,
    span_tokens: list[Token],
) -> str | None:
    """Return the matched exclusion cue string, or None if not negated."""
    prefix = clause_text[:rel_start]

    pre_match = _PRE_PHRASE_EXCLUSION_RE.search(prefix)
    if pre_match is not None and not _has_correlative_not_only(clause_text, rel_start):
        return pre_match.group(0).strip().lower()

    coord_match = _COORDINATED_EXCLUSION_RE.search(prefix)
    if coord_match is not None:
        return coord_match.group(0).split()[0].lower()

    return _dependency_exclusion_cue(doc, span_tokens)


def _detect_hedge_cue(clause_text: str, doc: Doc) -> str | None:
    """Return matched hedge/deferral cue while avoiding month-name 'May'."""
    for match in _HEDGE_CUE_RE.finditer(clause_text):
        cue = match.group(0)
        if cue.lower() == "may":
            tokens = _tokens_in_span(doc, match.start(), match.end())
            if tokens and tokens[0].pos_ == "PROPN":
                continue
        return cue.strip().lower()
    return None


def _apply_classification(
    candidate: CandidateRequirement,
    clause_text: str,
    rel_start: int,
    rel_end: int,
    doc: Doc,
) -> CandidateRequirement:
    if candidate.category == "exclusion":
        return candidate

    if (
        candidate.category == "constraint"
        and _LEADING_NO_CONSTRAINT_RE.match(candidate.phrase)
    ):
        return candidate

    span_tokens = _tokens_in_span(doc, rel_start, rel_end)
    hedge_cue = _detect_hedge_cue(clause_text, doc)

    exclusion_cue: str | None = None
    if candidate.category in _EXCLUDABLE_CATEGORIES:
        exclusion_cue = _detect_exclusion_cue(
            clause_text, rel_start, rel_end, doc, span_tokens
        )

    # Hedged negation (e.g. "may not be needed") stays UNCLEAR, never excluded.
    if hedge_cue is not None and exclusion_cue is not None:
        reason = (
            f"Hedged negation detected ('{hedge_cue}' + '{exclusion_cue}'): "
            "confirm whether this item is in scope or excluded."
        )
        return replace(
            candidate,
            is_ambiguous=True,
            risk_reason=candidate.risk_reason or reason,
        )

    if exclusion_cue is not None:
        summary = f"Explicitly excluded ({candidate.category}): {candidate.phrase}"
        reason = f"Explicitly excluded ('{exclusion_cue}') in client request."
        return replace(
            candidate,
            category="exclusion",
            summary=summary,
            is_ambiguous=False,
            risk_reason=reason,
        )

    if hedge_cue is not None:
        reason = (
            f"Hedged or deferred wording ('{hedge_cue}'): "
            "confirm whether required for Phase 1."
        )
        return replace(
            candidate,
            is_ambiguous=True,
            risk_reason=candidate.risk_reason or reason,
        )

    # Handle bare negated clauses in phrase-only fallback mode safely.
    if (
        candidate.category in _EXCLUDABLE_CATEGORIES
        and _CLAUSE_NEGATION_RE.search(clause_text)
        and rel_start == 0
        and rel_end == len(clause_text)
        and _PRE_PHRASE_EXCLUSION_RE.search(candidate.phrase)
    ):
        return replace(
            candidate,
            category="exclusion",
            summary=f"Explicitly excluded ({candidate.category}): {candidate.phrase}",
            is_ambiguous=False,
            risk_reason="Explicitly excluded in client request.",
        )

    return candidate


def filter_negations_and_hedges(
    candidates: list[CandidateRequirement],
    raw_text: str | None = None,
    segments: Sequence[CleanedSegment] | None = None,
) -> list[CandidateRequirement]:
    """Use spaCy dependency parsing to tag negated exclusions and hedged items.

    When `raw_text` is provided, each candidate is analyzed inside its enclosing
    clause via its immutable `[raw_start, raw_end)` offsets (optionally scoped
    by cleaned/segmented `segments` so unpunctuated voice pivots do not leak
    hedges or negations across adjacent clauses). Negated items are retained
    with `category="exclusion"` rather than dropped so conflict detection and
    audit views keep full provenance.

    Owner: Track 2 — Parnavo Goswami.
    """
    if not candidates:
        return []

    clause_bounds = _split_clause_bounds(raw_text, segments) if raw_text else []
    contexts: list[tuple[str, int, int]] = []
    for candidate in candidates:
        enclosing = (
            _find_enclosing_clause(raw_text, candidate, clause_bounds)
            if raw_text
            else None
        )
        if enclosing is not None:
            contexts.append(enclosing)
        else:
            contexts.append((candidate.phrase, 0, len(candidate.phrase)))

    unique_clauses = list(dict.fromkeys(ctx[0] for ctx in contexts))
    nlp = get_nlp()
    doc_by_clause = dict(zip(unique_clauses, nlp.pipe(unique_clauses), strict=True))

    return [
        _apply_classification(
            candidate,
            clause_text,
            rel_start,
            rel_end,
            doc_by_clause[clause_text],
        )
        for candidate, (clause_text, rel_start, rel_end) in zip(
            candidates, contexts, strict=True
        )
    ]
