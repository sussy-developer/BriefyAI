import uuid

from app.engine.cleaning.thread_cleaner import clean_thread
from app.engine.cleaning.voice_segmenter import segment_voice_transcript
from app.engine.extraction.nlp_pipeline import extract_candidates
from app.engine.extraction.shorthand_pack import detect_informal_shorthand
from app.engine.generation.brief_builder import build_brief
from app.engine.generation.outreach_builder import build_outreach_questions
from app.engine.playbooks.archetypes import (
    audit_missing_decisions,
    detect_archetype,
)
from app.engine.risk.conflict_detector import detect_conflicts
from app.engine.risk.decision_debt import score_decision_debt
from app.engine.verification.negation_filter import filter_negations_and_hedges
from app.engine.verification.quote_gate import verify_candidates
from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse


class BriefPipeline:
    """End-to-end orchestration linking Cleaning -> Extraction -> Verification -> Risk -> Generation."""

    def analyze(self, payload: AnalyzeRequest) -> AnalyzeResponse:
        """Execute the full deterministic Quote-or-Block pipeline."""
        project_id = str(uuid.uuid4())
        raw_text = payload.raw_text

        # 1. Clean chat/email noise and optionally segment run-on voice transcripts.
        segments = clean_thread(raw_text)
        if payload.voice_note_mode:
            segments = segment_voice_transcript(segments)

        # 2. Extract explicit requirements plus informal/regional shorthand cues.
        candidates = [
            *extract_candidates(segments),
            *detect_informal_shorthand(
                segments,
                hinglish_enabled=payload.hinglish_pack_enabled,
            ),
        ]

        # 3. Tag clause-scoped negations/hedges and enforce Quote-or-Block verification.
        filtered = filter_negations_and_hedges(
            candidates,
            raw_text=raw_text,
            segments=segments,
        )
        verified = verify_candidates(raw_text, filtered)

        # 4. Infer project archetype (respecting manual override) and audit missing traps.
        archetype_source = (
            "\n".join(seg.text for seg in segments) if segments else raw_text
        )
        archetype = payload.archetype_override or detect_archetype(archetype_source)
        missing = audit_missing_decisions(archetype, verified)

        # 5. Detect cross-turn contradictions, score Decision Debt, and build outreach.
        all_findings = detect_conflicts([*verified, *missing])
        decision_debt = score_decision_debt(all_findings)
        questions, outreach_by_tone = build_outreach_questions(all_findings)

        # 6. Namespace IDs per project for SQLite global PRIMARY KEY uniqueness.
        scoped_findings = [
            item.model_copy(update={"id": f"{project_id}:{item.id}"})
            for item in all_findings
        ]
        scoped_questions = [
            question.model_copy(update={"id": f"{project_id}:{question.id}"})
            for question in questions
        ]

        # 7. Assemble TBC-guarded BriefDocument and return top-level contract.
        brief = build_brief(payload.project_name, archetype, scoped_findings)

        return AnalyzeResponse(
            project_id=project_id,
            raw_text=raw_text,
            archetype=archetype,
            brief=brief,
            decision_debt=decision_debt,
            questions=scoped_questions,
            outreach_by_tone=outreach_by_tone,
        )
