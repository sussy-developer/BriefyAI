import re

from app.engine.cleaning.thread_cleaner import CleanedSegment

_TRIM_WHITESPACE = " \t\r\n\u200e\u200f\ufeff"
_TRIM_SEP = _TRIM_WHITESPACE + ",;-\u2013\u2014"

_WORD_RE = re.compile(r"[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?")
_PREV_WORD_RE = re.compile(r"([A-Za-z0-9']+)\s*$")
_LIST_MARKER_RE = re.compile(r"^\d{1,2}$")
_SENTENCE_END_RE = re.compile(r"[.!?]+(?=\s+[A-Za-z0-9\"'(\[])")

_ABBREVIATIONS = frozenset(
    {
        "mr",
        "mrs",
        "ms",
        "dr",
        "prof",
        "rs",
        "vs",
        "no",
        "st",
        "jr",
        "sr",
        "inc",
        "ltd",
        "co",
        "approx",
        "fig",
        "dept",
        "e.g",
        "i.e",
    }
)

_PIVOT_RE = re.compile(
    r"\b(?:"
    r"on\s+second\s+thought|"
    r"one\s+more\s+thing|"
    r"another\s+thing|"
    r"by\s+the\s+way|"
    r"apart\s+from\s+that|"
    r"besides\s+that|"
    r"on\s+top\s+of\s+that|"
    r"scratch\s+that|"
    r"forget\s+that|"
    r"ignore\s+that|"
    r"never\s+mind|nevermind|"
    r"wait[,\s]+(?:actually|no)|"
    r"no[,\s]+wait|"
    r"oh[,\s]+(?:and|also|wait|yeah)|"
    r"(?:and|so)\s+(?:(?:i|we|you|they)\s+)?also|"
    r"(?:and|so)\s+(?:then|make\s+sure|please|don't|do\s+not)|"
    r"(?:i|we|you|they)\s+also|"
    r"after\s+that|"
    r"next\s+thing|"
    r"btw|"
    r"additionally|"
    r"moreover|"
    r"however|"
    r"actually|"
    r"also|"
    r"plus(?=\s+(?:we|i|you|they|make|keep|add|include|please|need|want|"
    r"don't|do\s+not|it|no)\b)|"
    r"but(?=\s+(?:we|i|you|they|he|she|it|this|that|there|my|our|your|the|"
    r"make|keep|add|include|skip|avoid|remove|use|need|want|please|plz|"
    r"don't|do\s+not|no|not|without|only|first|later|maybe|if)\b)"
    r")\b",
    re.IGNORECASE,
)

_NO_SPLIT_BEFORE_ACTUALLY = frozenset(
    {
        "not",
        "don't",
        "dont",
        "doesn't",
        "doesnt",
        "didn't",
        "didnt",
        "isn't",
        "isnt",
        "aren't",
        "arent",
        "wasn't",
        "wasnt",
        "weren't",
        "werent",
        "won't",
        "wont",
        "can't",
        "cant",
        "couldn't",
        "couldnt",
        "shouldn't",
        "shouldnt",
        "wouldn't",
        "wouldnt",
        "is",
        "are",
        "was",
        "were",
        "be",
        "will",
        "would",
        "can",
        "could",
        "should",
        "may",
        "might",
        "to",
        "that",
        "which",
        "who",
        "very",
        "really",
        "i",
        "we",
        "you",
        "they",
        "he",
        "she",
        "it",
    }
)

_NO_SPLIT_BEFORE_ALSO = frozenset(
    {
        "is",
        "are",
        "was",
        "were",
        "will",
        "would",
        "can",
        "could",
        "should",
        "may",
        "might",
        "must",
        "to",
        "not",
        "don't",
        "doesn't",
        "didn't",
        "that",
        "who",
        "which",
        "and",
        "or",
        "but",
        "i",
        "we",
        "you",
        "they",
        "he",
        "she",
        "it",
    }
)

_NO_SPLIT_BEFORE_BUT = frozenset({"nothing", "anything", "all", "everyone", "nobody"})

_MIN_PIVOT_LEFT_WORDS = 3
_MIN_PIVOT_LEFT_WORDS_AFTER_SEP = 2
_MIN_PIVOT_RIGHT_WORDS = 2


def _word_count(text: str) -> int:
    return len(_WORD_RE.findall(text))


def _has_separator_before(text: str, pos: int) -> bool:
    idx = pos - 1
    while idx >= 0 and text[idx] in _TRIM_WHITESPACE:
        idx -= 1
    return idx >= 0 and text[idx] in ",;-\u2013\u2014"


def _prev_word(text: str, pos: int) -> str | None:
    match = _PREV_WORD_RE.search(text[:pos])
    return match.group(1).lower() if match is not None else None


def _trim_slice(
    text: str,
    start: int,
    end: int,
    *,
    trim_left_sep: bool,
    trim_right_sep: bool,
) -> tuple[int, int] | None:
    left_chars = _TRIM_SEP if trim_left_sep else _TRIM_WHITESPACE
    right_chars = _TRIM_SEP if trim_right_sep else _TRIM_WHITESPACE
    while start < end and text[start] in left_chars:
        start += 1
    while end > start and text[end - 1] in right_chars:
        end -= 1
    if start >= end:
        return None
    return start, end


def _is_sentence_boundary(text: str, match: re.Match[str], clause_start: int) -> bool:
    punct = match.group(0)
    if punct == ".":
        token_start = match.start()
        while token_start > clause_start and not text[token_start - 1].isspace():
            token_start -= 1
        token = text[token_start : match.start()].lstrip("\"'([")
        lower_token = token.lower()

        if lower_token in _ABBREVIATIONS:
            return False
        if _LIST_MARKER_RE.match(token) and not text[clause_start:token_start].strip():
            return False

        next_pos = match.end()
        while next_pos < len(text) and text[next_pos].isspace():
            next_pos += 1
        if lower_token == "etc" and next_pos < len(text) and text[next_pos].islower():
            return False

    return True


def _is_valid_pivot_match(text: str, match: re.Match[str]) -> bool:
    start = match.start()
    if start == 0 or _has_separator_before(text, start):
        return True

    phrase = match.group(0).lower()
    prev = _prev_word(text, start)
    if prev is None:
        return False

    if phrase == "actually" and prev in _NO_SPLIT_BEFORE_ACTUALLY:
        return False
    if phrase == "also" and prev in _NO_SPLIT_BEFORE_ALSO:
        return False
    return not (phrase == "but" and prev in _NO_SPLIT_BEFORE_BUT)


def _collect_candidates(text: str) -> list[tuple[int, str]]:
    candidates: list[tuple[int, str]] = []

    for match in _SENTENCE_END_RE.finditer(text):
        next_pos = match.end()
        while next_pos < len(text) and text[next_pos].isspace():
            next_pos += 1
        if next_pos < len(text):
            candidates.append((next_pos, "sentence"))

    for match in _PIVOT_RE.finditer(text):
        if _is_valid_pivot_match(text, match):
            candidates.append((match.start(), "pivot"))

    # Prefer "sentence" over "pivot" when both target the exact same index.
    candidates.sort(key=lambda item: (item[0], 0 if item[1] == "sentence" else 1))
    return candidates


def _find_sentence_punct_match(text: str, split_pos: int) -> re.Match[str] | None:
    for match in _SENTENCE_END_RE.finditer(text):
        next_pos = match.end()
        while next_pos < len(text) and text[next_pos].isspace():
            next_pos += 1
        if next_pos == split_pos:
            return match
    return None


def _split_single_segment(segment: CleanedSegment) -> list[CleanedSegment]:
    text = segment.text
    if not text.strip():
        return []

    candidates = _collect_candidates(text)
    if not candidates:
        return [segment]

    boundaries: list[tuple[int, int, bool, bool]] = []
    clause_start = 0
    prev_was_pivot = False

    for pos, kind in candidates:
        if pos <= clause_start:
            continue

        if kind == "sentence":
            punct_match = _find_sentence_punct_match(text, pos)
            if punct_match is None or not _is_sentence_boundary(
                text, punct_match, clause_start
            ):
                continue

            left_text = text[clause_start:pos]
            right_text = text[pos:]
            if _word_count(left_text) < 1 or _word_count(right_text) < 1:
                continue

            boundaries.append((clause_start, pos, prev_was_pivot, False))
            clause_start = pos
            prev_was_pivot = False
        else:
            min_left = (
                _MIN_PIVOT_LEFT_WORDS_AFTER_SEP
                if _has_separator_before(text, pos)
                else _MIN_PIVOT_LEFT_WORDS
            )
            left_text = text[clause_start:pos]
            right_text = text[pos:]
            if (
                _word_count(left_text) < min_left
                or _word_count(right_text) < _MIN_PIVOT_RIGHT_WORDS
            ):
                continue

            boundaries.append((clause_start, pos, prev_was_pivot, True))
            clause_start = pos
            prev_was_pivot = True

    if not boundaries:
        return [segment]

    boundaries.append((clause_start, len(text), prev_was_pivot, False))

    output: list[CleanedSegment] = []
    for start, end, trim_left_sep, trim_right_sep in boundaries:
        trimmed = _trim_slice(
            text,
            start,
            end,
            trim_left_sep=trim_left_sep,
            trim_right_sep=trim_right_sep,
        )
        if trimmed is None:
            continue
        rel_start, rel_end = trimmed
        output.append(
            CleanedSegment(
                text=text[rel_start:rel_end],
                raw_start=segment.raw_start + rel_start,
                raw_end=segment.raw_start + rel_end,
                sender=segment.sender,
                timestamp=segment.timestamp,
            )
        )

    return output


def segment_voice_transcript(segments: list[CleanedSegment]) -> list[CleanedSegment]:
    """Split run-on voice transcripts on conversational pivots without altering original indices.

    Owner: Track 1 — Rajarshi.
    """
    if not segments:
        return []

    result: list[CleanedSegment] = []
    for segment in segments:
        result.extend(_split_single_segment(segment))
    return result
