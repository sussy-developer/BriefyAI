from app.schemas.response import DecisionDebtSummary, FindingItem


def score_decision_debt(findings: list[FindingItem]) -> DecisionDebtSummary:
    """Compute Decision Debt risk score and top blocker risks before quoting.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
