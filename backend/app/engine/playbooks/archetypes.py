from app.schemas.common import ProjectArchetype
from app.schemas.response import FindingItem


def detect_archetype(raw_text: str) -> ProjectArchetype:
    """Infer project archetype (Website, E-commerce, App, Redesign) from request wording.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")


def audit_missing_decisions(
    archetype: ProjectArchetype,
    verified_findings: list[FindingItem],
) -> list[FindingItem]:
    """Inject domain-specific missing-decision traps omitted from the request.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
