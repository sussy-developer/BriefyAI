from app.engine.extraction.nlp_pipeline import CandidateRequirement
from app.schemas.response import FindingItem


def verify_candidates(
    raw_text: str,
    candidates: list[CandidateRequirement],
) -> list[FindingItem]:
    """Enforce the deterministic Quote-or-Block Verification Gate.

    Every Confirmed or Unclear item must match an exact verbatim substring and character offset
    in `raw_text` (verified via exact indexing / RapidFuzz alignment). Unanchored candidates are
    blocked and downgraded to Missing / To be confirmed.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
