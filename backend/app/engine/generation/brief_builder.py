from app.schemas.common import ProjectArchetype
from app.schemas.response import BriefDocument, FindingItem


def build_brief(
    project_name: str | None,
    archetype: ProjectArchetype,
    findings: list[FindingItem],
) -> BriefDocument:
    """Assemble TBC-guarded editable brief and deliverables checklist from verified findings.

    Owner: Track 2 / Track 3 — Parnavo Goswami & Moulick.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
