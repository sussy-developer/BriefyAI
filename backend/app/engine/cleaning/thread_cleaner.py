import re
from dataclasses import dataclass

_TRIM_CHARS = " \t\u200e\u200f\ufeff"

_WHATSAPP_TS = (
    r"(?:\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?"
    r"(?:,\s*\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?)?"
    r"|\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?,?\s+"
    r"\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)"
)

_BRACKETED_WA_RE = re.compile(
    rf"^\[(?P<ts>{_WHATSAPP_TS})\]\s*"
    r"(?:(?P<sender>[^:\r\n]{1,60}?):(?:\s+|$))?(?P<body>.*)$"
)

_DASH_WA_RE = re.compile(
    rf"^(?P<ts>{_WHATSAPP_TS})\s*[-–—]\s*"
    r"(?:(?P<sender>[^:\r\n]{1,60}?):(?:\s+|$))?(?P<body>.*)$"
)

_WA_MEDIA_RE = re.compile(
    r"^(?:<(?:media|image|video|audio|sticker|document|gif)\s+omitted>|"
    r"(?:image|video|audio|sticker|document|gif)\s+omitted|"
    r"this message was deleted|you deleted this message|"
    r"missed (?:voice|video) call|waiting for this message\.?|"
    r"null)$",
    re.IGNORECASE,
)

_WA_SYSTEM_RE = re.compile(
    r"(?:messages and calls are end-to-end encrypted|"
    r"created group|added .+|removed .+|"
    r"joined using this group(?:'s|’s) invite link|"
    r"changed the subject|changed this group(?:'s|’s) icon|"
    r"changed their phone number|"
    r"\bleft$)",
    re.IGNORECASE,
)

_EMAIL_ATTRIBUTION_RE = re.compile(r"^on\s+.+\s+wrote:\s*$", re.IGNORECASE)
_FORWARDED_MARKER_RE = re.compile(r"^-{2,}\s*forwarded message\s*-{2,}$", re.IGNORECASE)
_ORIGINAL_MSG_RE = re.compile(r"^-{2,}\s*original message\s*-{2,}$", re.IGNORECASE)
_SIG_DELIMITER_RE = re.compile(r"^--\s*$")
_DIVIDER_RE = re.compile(r"^(?:-{3,}|_{3,})$")

_EMAIL_META_HEADER_RE = re.compile(
    r"^(?P<name>from|to|cc|bcc|reply-to|date|sent):\s*(?P<value>.+)$",
    re.IGNORECASE,
)
_EMAIL_SUBJECT_RE = re.compile(r"^subject:\s*(?P<body>.+)$", re.IGNORECASE)
_EMAIL_DATE_VALUE_RE = re.compile(
    r"(?:\d{1,2}:\d{2}|"
    r"\b(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|"
    r"jul|aug|sep|oct|nov|dec)\w*\b.*\d)",
    re.IGNORECASE,
)

_FOOTER_RE = re.compile(
    r"^(?:sent from my (?:iphone|ipad|android|galaxy|pixel|phone|mobile|"
    r"mac|outlook|mail)\b.*|"
    r"get outlook for (?:ios|android)\b.*|"
    r"this email(?:\s+and any (?:attachments|files).*)?\s+(?:is|are) confidential\b.*|"
    r"confidentiality notice:.*|"
    r"please consider the environment before printing.*)$",
    re.IGNORECASE,
)

_GREETING_RE = re.compile(
    r"^(?:hi|hii+|hello|hey|yo|good\s+(?:morning|afternoon|evening)|namaste)"
    r"(?:\s+(?:bro|bhai|vai|sir|ma'am|mam|team|there|all|everyone|friend|boss))?"
    r"[!.,\s]*$",
    re.IGNORECASE,
)

_SIGNOFF_RE = re.compile(
    r"^(?:thanks?(?:\s+a\s+lot|\s+so\s+much|\s+in\s+advance)?|"
    r"thank\s+you(?:\s+so\s+much|\s+in\s+advance)?|"
    r"(?:warm|best|kind|many)?\s*regards|"
    r"thanks\s*(?:&|and)\s*regards|"
    r"cheers|best|sincerely|yours\s+(?:truly|sincerely|faithfully))"
    r"[!.,\s]*$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class CleanedSegment:
    """Preserves cleaned clause text plus provenance and original raw offsets."""

    text: str
    raw_start: int
    raw_end: int
    sender: str | None = None
    timestamp: str | None = None


def _iter_lines(raw_text: str) -> list[tuple[int, int]]:
    """Return (start, end) character bounds per line without altering raw offsets."""
    lines: list[tuple[int, int]] = []
    pos = 0
    length = len(raw_text)
    while pos < length:
        nl_n = raw_text.find("\n", pos)
        nl_r = raw_text.find("\r", pos)
        if nl_n == -1 and nl_r == -1:
            lines.append((pos, length))
            break
        if nl_r != -1 and (nl_n == -1 or nl_r < nl_n):
            end = nl_r
            has_crlf = nl_r + 1 < length and raw_text[nl_r + 1] == "\n"
            next_pos = nl_r + 2 if has_crlf else nl_r + 1
        else:
            end = nl_n
            next_pos = nl_n + 1
        lines.append((pos, end))
        pos = next_pos
    return lines


def _trim_span(raw_text: str, start: int, end: int) -> tuple[int, int] | None:
    """Trim outer whitespace and invisible marks while preserving original indices."""
    while start < end and raw_text[start] in _TRIM_CHARS:
        start += 1
    while end > start and raw_text[end - 1] in _TRIM_CHARS:
        end -= 1
    if start >= end:
        return None
    return start, end


def _is_email_meta_header(name: str, value: str, in_header_block: bool) -> bool:
    """Guard header stripping so plain sentences like 'From: scratch' survive."""
    if in_header_block:
        return True
    lower = name.lower()
    if lower in {"from", "to", "cc", "bcc", "reply-to"}:
        return "@" in value
    return bool(_EMAIL_DATE_VALUE_RE.search(value))


def _is_boilerplate_text(text: str) -> bool:
    """Return True if a standalone trimmed line carries no requirement content."""
    return bool(
        _WA_MEDIA_RE.match(text)
        or _FOOTER_RE.match(text)
        or _GREETING_RE.match(text)
        or _SIGNOFF_RE.match(text)
        or _DIVIDER_RE.match(text)
    )


def _match_whatsapp_line(line: str) -> re.Match[str] | None:
    """Match bracketed or dash-style WhatsApp lines, ignoring non-WA time ranges."""
    bracket_match = _BRACKETED_WA_RE.match(line)
    if bracket_match is not None:
        return bracket_match

    dash_match = _DASH_WA_RE.match(line)
    if dash_match is None:
        return None
    if dash_match.group("sender") is not None:
        return dash_match
    if _WA_SYSTEM_RE.search(dash_match.group("body")):
        return dash_match
    return None


def _parse_sender_value(value: str) -> str | None:
    """Extract display name or address from an email From header value."""
    name_part = value.split("<", 1)[0].strip().strip('"')
    cleaned = name_part or value.strip()
    return cleaned or None


def clean_thread(raw_text: str) -> list[CleanedSegment]:
    """Strip WhatsApp headers, quoted replies, and footers while preserving provenance.

    Owner: Track 1 — Rajarshi.
    """
    if not raw_text:
        return []

    segments: list[CleanedSegment] = []
    current_sender: str | None = None
    current_timestamp: str | None = None
    in_header_block = False

    for line_start, line_end in _iter_lines(raw_text):
        trimmed = _trim_span(raw_text, line_start, line_end)
        if trimmed is None:
            in_header_block = False
            continue

        span_start, span_end = trimmed
        line = raw_text[span_start:span_end]

        if _ORIGINAL_MSG_RE.match(line) or _SIG_DELIMITER_RE.match(line):
            if segments:
                break
            in_header_block = _ORIGINAL_MSG_RE.match(line) is not None
            continue

        if _FORWARDED_MARKER_RE.match(line):
            current_sender = None
            current_timestamp = None
            in_header_block = True
            continue

        if _EMAIL_ATTRIBUTION_RE.match(line):
            current_sender = None
            current_timestamp = None
            in_header_block = False
            continue

        if line.startswith(">"):
            in_header_block = False
            continue

        wa_match = _match_whatsapp_line(line)
        if wa_match is not None:
            in_header_block = False
            current_timestamp = wa_match.group("ts").strip()
            raw_sender = wa_match.group("sender")
            current_sender = raw_sender.strip() if raw_sender else None

            body_span = _trim_span(
                raw_text,
                span_start + wa_match.start("body"),
                span_start + wa_match.end("body"),
            )
            if body_span is None:
                continue

            body_text = raw_text[body_span[0] : body_span[1]]
            if current_sender is None and _WA_SYSTEM_RE.search(body_text):
                continue
            if _is_boilerplate_text(body_text):
                continue

            segments.append(
                CleanedSegment(
                    text=body_text,
                    raw_start=body_span[0],
                    raw_end=body_span[1],
                    sender=current_sender,
                    timestamp=current_timestamp,
                )
            )
            continue

        meta_match = _EMAIL_META_HEADER_RE.match(line)
        if meta_match is not None and _is_email_meta_header(
            meta_match.group("name"),
            meta_match.group("value"),
            in_header_block,
        ):
            header_name = meta_match.group("name").lower()
            header_value = meta_match.group("value").strip()
            if header_name == "from":
                current_sender = _parse_sender_value(header_value)
            elif header_name in {"date", "sent"}:
                current_timestamp = header_value or None
            in_header_block = True
            continue

        subject_match = _EMAIL_SUBJECT_RE.match(line)
        if subject_match is not None:
            subj_span = _trim_span(
                raw_text,
                span_start + subject_match.start("body"),
                span_start + subject_match.end("body"),
            )
            if subj_span is not None:
                subj_text = raw_text[subj_span[0] : subj_span[1]]
                if not _is_boilerplate_text(subj_text):
                    segments.append(
                        CleanedSegment(
                            text=subj_text,
                            raw_start=subj_span[0],
                            raw_end=subj_span[1],
                            sender=current_sender,
                            timestamp=current_timestamp,
                        )
                    )
            continue

        in_header_block = False
        if _is_boilerplate_text(line):
            continue

        segments.append(
            CleanedSegment(
                text=line,
                raw_start=span_start,
                raw_end=span_end,
                sender=current_sender,
                timestamp=current_timestamp,
            )
        )

    return segments
