import json
import uuid
from datetime import UTC, datetime
from pathlib import Path

from app.db.connection import get_connection
from app.schemas.common import (
    OutreachTone,
    ProjectArchetype,
    ScopeStatus,
    TextSpan,
)
from app.schemas.response import (
    AnalyzeResponse,
    BlockerQuestion,
    BriefDocument,
    DecisionDebtSummary,
    FindingItem,
)


class ProjectRepository:
    """SQLite persistence repository."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path

    def save_analysis(self, result: AnalyzeResponse) -> None:
        now = datetime.now(UTC).isoformat()

        with get_connection(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO projects (
                    id, name, client_name, archetype,
                    decision_debt_score, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    result.project_id,
                    result.brief.title,
                    None,
                    result.archetype.value,
                    result.decision_debt.score,
                    now,
                ),
            )

            conn.execute(
                """
                INSERT INTO messages (
                    id, project_id, raw_text, sender, message_timestamp
                )
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    result.project_id,
                    result.raw_text,
                    None,
                    None,
                ),
            )

            all_items = (
                result.brief.confirmed_items
                + result.brief.unclear_items
                + result.brief.missing_items
            )

            for item in all_items:
                conn.execute(
                    """
                    INSERT INTO requirements (
                        id, project_id, category, summary,
                        status, risk_reason, is_conflict
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        item.id,
                        result.project_id,
                        item.category,
                        item.summary,
                        item.status.value,
                        item.risk_reason,
                        int(item.is_conflict),
                    ),
                )

                if item.evidence is not None:
                    conn.execute(
                        """
                        INSERT INTO evidence_spans (
                            id, requirement_id, start_offset,
                            end_offset, verbatim_quote
                        )
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (
                            str(uuid.uuid4()),
                            item.id,
                            item.evidence.start,
                            item.evidence.end,
                            item.evidence.quote,
                        ),
                    )

            for question in result.questions:
                conn.execute(
                    """
                    INSERT INTO open_decisions (
                        id, project_id, prompt, options_json, priority
                    )
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        question.id,
                        result.project_id,
                        question.prompt,
                        json.dumps(question.options),
                        question.priority,
                    ),
                )

            conn.execute(
                """
                INSERT INTO brief_documents (
                    project_id, title, deliverables_json,
                    blocker_count, top_risks_json,
                    outreach_json, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    result.project_id,
                    result.brief.title,
                    json.dumps(result.brief.deliverables),
                    result.decision_debt.blocker_count,
                    json.dumps(result.decision_debt.top_risks),
                    json.dumps(
                        {
                            tone.value: message
                            for tone, message in result.outreach_by_tone.items()
                        }
                    ),
                    now,
                ),
            )

    def get_project(self, project_id: str) -> AnalyzeResponse | None:
        with get_connection(self.db_path) as conn:
            project = conn.execute(
                "SELECT * FROM projects WHERE id = ?",
                (project_id,),
            ).fetchone()

            if project is None:
                return None

            message = conn.execute(
                """
                SELECT raw_text FROM messages
                WHERE project_id = ?
                ORDER BY rowid
                LIMIT 1
                """,
                (project_id,),
            ).fetchone()

            document = conn.execute(
                "SELECT * FROM brief_documents WHERE project_id = ?",
                (project_id,),
            ).fetchone()

            if message is None or document is None:
                raise ValueError(
                    f"Project {project_id} has incomplete saved analysis data"
                )

            requirement_rows = conn.execute(
                """
                SELECT
                    r.*,
                    e.start_offset,
                    e.end_offset,
                    e.verbatim_quote
                FROM requirements AS r
                LEFT JOIN evidence_spans AS e
                    ON e.requirement_id = r.id
                WHERE r.project_id = ?
                ORDER BY r.rowid
                """,
                (project_id,),
            ).fetchall()

            decision_rows = conn.execute(
                """
                SELECT * FROM open_decisions
                WHERE project_id = ?
                ORDER BY rowid
                """,
                (project_id,),
            ).fetchall()

        items_by_status: dict[ScopeStatus, list[FindingItem]] = {
            status: [] for status in ScopeStatus
        }

        for row in requirement_rows:
            evidence = None
            if row["start_offset"] is not None:
                evidence = TextSpan(
                    start=row["start_offset"],
                    end=row["end_offset"],
                    quote=row["verbatim_quote"],
                )

            item = FindingItem(
                id=row["id"],
                category=row["category"],
                summary=row["summary"],
                status=ScopeStatus(row["status"]),
                evidence=evidence,
                risk_reason=row["risk_reason"],
                is_conflict=bool(row["is_conflict"]),
            )
            items_by_status[item.status].append(item)

        archetype = ProjectArchetype(project["archetype"])

        questions = [
            BlockerQuestion(
                id=row["id"],
                prompt=row["prompt"],
                options=json.loads(row["options_json"]),
                priority=row["priority"],
            )
            for row in decision_rows
        ]

        outreach_data = json.loads(document["outreach_json"])

        return AnalyzeResponse(
            project_id=project_id,
            raw_text=message["raw_text"],
            archetype=archetype,
            brief=BriefDocument(
                title=document["title"],
                archetype=archetype,
                confirmed_items=items_by_status[ScopeStatus.CONFIRMED],
                unclear_items=items_by_status[ScopeStatus.UNCLEAR],
                missing_items=items_by_status[ScopeStatus.MISSING],
                deliverables=json.loads(document["deliverables_json"]),
            ),
            decision_debt=DecisionDebtSummary(
                score=project["decision_debt_score"],
                blocker_count=document["blocker_count"],
                top_risks=json.loads(document["top_risks_json"]),
            ),
            questions=questions,
            outreach_by_tone={
                OutreachTone(tone): message
                for tone, message in outreach_data.items()
            },
        )

    def list_projects(self) -> list[dict[str, str | int | None]]:
        with get_connection(self.db_path) as conn:
            rows = conn.execute(
                """
                SELECT
                    id, name, client_name, archetype,
                    decision_debt_score, created_at
                FROM projects
                ORDER BY created_at DESC
                """
            ).fetchall()

        return [dict(row) for row in rows]
