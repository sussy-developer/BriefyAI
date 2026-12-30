from dataclasses import dataclass


@dataclass(frozen=True)
class CleanedSegment:
    """Preserves cleaned clause text plus provenance and original raw offsets."""

    text: str
    raw_start: int
    raw_end: int
    sender: str | None = None
    timestamp: str | None = None


def clean_thread(raw_text: str) -> list[CleanedSegment]:
    """Strip WhatsApp export headers, quoted email replies, and footers while preserving provenance.

    Owner: Track 1 — Rajarshi.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
