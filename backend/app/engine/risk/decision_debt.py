from app.schemas.common import ScopeStatus
from app.schemas.response import DecisionDebtSummary, FindingItem

# Transparent, heuristic Decision Debt weights (0 = no debt, 100 = max risk).
# Exposed as module constants so tests, docs, and UI breakdowns stay in sync.
CONFLICT_PENALTY = 12
CRITICAL_MISSING_PENALTY = 10
UNCLEAR_PENALTY = 6
MINOR_MISSING_PENALTY = 4
SOFT_CAP_START = 80
SOFT_CAP_HALF_LIFE = 40
MAX_SCORE = 100
MAX_TOP_RISKS = 5

CRITICAL_MISSING_CATEGORIES = frozenset(
    {"timeline", "budget", "deliverable", "responsibility", "approval"}
)
CRITICAL_MISSING_TRAP_IDS = frozenset(
    {
        "gap-ecom-payment-gateway",
        "gap-app-platforms",
        "gap-app-auth",
    }
)


def _is_critical_missing(finding: FindingItem) -> bool:
    return (
        finding.category in CRITICAL_MISSING_CATEGORIES
        or finding.id in CRITICAL_MISSING_TRAP_IDS
    )


def _format_risk_label(prefix: str, finding: FindingItem) -> str:
    summary = finding.summary.strip()
    if finding.evidence is not None:
        quote = finding.evidence.quote.strip()
        if quote and quote.lower() not in summary.lower():
            return f'{prefix}: {summary} ("{quote}")'
    return f"{prefix}: {summary}"


def _scale_raw_score(raw_score: int) -> int:
    """Keep scores linear up to 80 and compress high debt smoothly into 81..100."""
    if raw_score <= SOFT_CAP_START:
        return max(0, raw_score)
    excess = raw_score - SOFT_CAP_START
    headroom = MAX_SCORE - SOFT_CAP_START
    compressed = round(headroom * excess / (excess + SOFT_CAP_HALF_LIFE))
    return min(MAX_SCORE, SOFT_CAP_START + compressed)


def score_decision_debt(findings: list[FindingItem]) -> DecisionDebtSummary:
    """Compute Decision Debt risk score and top blocker risks before quoting.

    Transparent heuristic formula (0 = no unresolved risk, 100 = maximum debt):
    - Conflicted finding (`is_conflict=True`): +12 pts, counts as a blocker.
    - Critical missing decision (timeline, budget, deliverable, responsibility,
      approval, or core domain blocker trap): +10 pts, counts as a blocker.
    - Non-conflict unclear/ambiguous finding: +6 pts.
    - Secondary missing domain detail: +4 pts.
    - Confirmed finding (including confirmed exclusions): 0 pts.
    - Totals up to 80 are exact linear sums; totals above 80 compress smoothly
      into 81..100 via `80 + round(20 * excess / (excess + 40))` so resolving a
      blocker on a high-debt request still produces a visible score drop.

    Owner: Track 2 — Parnavo Goswami.
    """
    if not findings:
        return DecisionDebtSummary(score=0, blocker_count=0, top_risks=[])

    raw_score = 0
    blocker_count = 0
    ranked_risks: list[tuple[int, int, str]] = []

    for idx, finding in enumerate(findings):
        if finding.is_conflict:
            raw_score += CONFLICT_PENALTY
            blocker_count += 1
            ranked_risks.append((0, idx, _format_risk_label("Conflict", finding)))
        elif finding.status == ScopeStatus.MISSING:
            if _is_critical_missing(finding):
                raw_score += CRITICAL_MISSING_PENALTY
                blocker_count += 1
                ranked_risks.append((1, idx, f"Missing: {finding.summary.strip()}"))
            else:
                raw_score += MINOR_MISSING_PENALTY
                ranked_risks.append(
                    (3, idx, f"Missing detail: {finding.summary.strip()}")
                )
        elif finding.status == ScopeStatus.UNCLEAR:
            raw_score += UNCLEAR_PENALTY
            ranked_risks.append((2, idx, _format_risk_label("Unclear", finding)))

    ranked_risks.sort(key=lambda entry: (entry[0], entry[1]))

    top_risks: list[str] = []
    seen_lower: set[str] = set()
    for _, _, label in ranked_risks:
        key = label.lower()
        if key in seen_lower:
            continue
        seen_lower.add(key)
        top_risks.append(label)
        if len(top_risks) >= MAX_TOP_RISKS:
            break

    return DecisionDebtSummary(
        score=_scale_raw_score(raw_score),
        blocker_count=blocker_count,
        top_risks=top_risks,
    )
