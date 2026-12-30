from app.engine.extraction.nlp_pipeline import CandidateRequirement


def filter_negations_and_hedges(
    candidates: list[CandidateRequirement],
) -> list[CandidateRequirement]:
    """Use spaCy dependency parsing to exclude negated clauses and flag hedged requirements.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
