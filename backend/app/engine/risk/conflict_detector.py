from app.schemas.response import FindingItem


def detect_conflicts(findings: list[FindingItem]) -> list[FindingItem]:
    """Flag cross-message contradictions across thread turns as Unclear/Conflict.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
