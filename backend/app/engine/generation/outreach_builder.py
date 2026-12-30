from app.schemas.common import OutreachTone
from app.schemas.response import BlockerQuestion, FindingItem


def build_outreach_questions(
    findings: list[FindingItem],
    max_questions: int = 5,
) -> tuple[list[BlockerQuestion], dict[OutreachTone, str]]:
    """Generate 3–5 prioritized multiple-choice Blocker questions across 3 copyable tones.

    Owner: Track 2 — Parnavo Goswami.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
