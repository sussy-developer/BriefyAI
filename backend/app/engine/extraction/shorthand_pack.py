from app.engine.cleaning.thread_cleaner import CleanedSegment
from app.engine.extraction.nlp_pipeline import CandidateRequirement


def detect_informal_shorthand(
    segments: list[CleanedSegment],
    hinglish_enabled: bool = True,
) -> list[CandidateRequirement]:
    """Detect informal business chat and South Asian/Hinglish shorthand patterns.

    Owner: Track 1 — Rajarshi.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
