from dataclasses import dataclass
from functools import lru_cache

import spacy
from spacy.language import Language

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


@lru_cache(maxsize=1)
def get_nlp() -> Language:
    """Load configured spaCy pipeline lazily."""
    return spacy.load(get_settings().spacy_model)


def extract_candidates(segments: list[CleanedSegment]) -> list[CandidateRequirement]:
    """Extract explicit deliverables, dates, budgets, and constraints using spaCy.

    Owner: Track 1 — Rajarshi.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
