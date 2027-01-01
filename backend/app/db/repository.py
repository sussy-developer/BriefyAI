import json
import uuid
from datetime import UTC, datetime
from pathlib import Path

from app.db.connection import get_connection
from app.engine.generation.outreach_builder import build_outreach_questions
from app.engine.risk.decision_debt import score_decision_debt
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


class ProjectNotFoundError(LookupError):
    """Raised when a requested project ID does not exist."""


class FindingNotFoundError(LookupError):
    """Raised when a finding item ID does not exist for a project."""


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

    @staticmethod
    def _strip_project_prefix(project_id: str, item_id: str) -> str:
        prefix = f"{project_id}:"
        if item_id.startswith(prefix):
            return item_id[len(prefix) :]
        return item_id

    def _load_project_findings(
        self,
        conn,
        project_id: str,
    ) -> list[FindingItem]:
        rows = conn.execute(
            """
            SELECT
                r.id,
                r.category,
                r.summary,
                r.status,
                r.risk_reason,
                r.is_conflict,
                e.start_offset,
                e.end_offset,
                e.verbatim_quote
            FROM requirements AS r
            LEFT JOIN evidence_spans AS e ON e.requirement_id = r.id
            WHERE r.project_id = ?
            ORDER BY r.rowid ASC, e.rowid ASC
            """,
            (project_id,),
        ).fetchall()

        findings: list[FindingItem] = []
        seen_ids: set[str] = set()
        for row in rows:
            req_id = row["id"]
            if req_id in seen_ids:
                continue
            seen_ids.add(req_id)

            evidence: TextSpan | None = None
            if row["verbatim_quote"] is not None:
                evidence = TextSpan(
                    start=row["start_offset"],
                    end=row["end_offset"],
                    quote=row["verbatim_quote"],
                )

            findings.append(
                FindingItem(
                    id=req_id,
                    category=row["category"],
                    summary=row["summary"],
                    status=ScopeStatus(row["status"]),
                    evidence=evidence,
                    risk_reason=row["risk_reason"],
                    is_conflict=bool(row["is_conflict"]),
                )
            )

        return findings

    def update_finding_item(
        self,
        project_id: str,
        item_id: str,
        *,
        status: ScopeStatus | None = None,
        summary: str | None = None,
    ) -> AnalyzeResponse:
        """Persist a human override on one finding and recompute Decision Debt."""
        with get_connection(self.db_path) as conn:
            proj_row = conn.execute(
                "SELECT id FROM projects WHERE id = ?",
                (project_id,),
            ).fetchone()
            if proj_row is None:
                raise ProjectNotFoundError(project_id)

            item_row = conn.execute(
                """
                SELECT id, status, summary, is_conflict
                FROM requirements
                WHERE id = ? AND project_id = ?
                """,
                (item_id, project_id),
            ).fetchone()
            if item_row is None:
                raise FindingNotFoundError(item_id)

            new_status = status.value if status is not None else item_row["status"]
            new_summary = (
                summary.strip() if summary is not None else item_row["summary"]
            )
            new_is_conflict = (
                0
                if status in {ScopeStatus.CONFIRMED, ScopeStatus.MISSING}
                else item_row["is_conflict"]
            )

            conn.execute(
                """
                UPDATE requirements
                SET status = ?, summary = ?, is_conflict = ?
                WHERE id = ? AND project_id = ?
                """,
                (new_status, new_summary, new_is_conflict, item_id, project_id),
            )

            updated_findings = self._load_project_findings(conn, project_id)
            unscoped_findings = [
                item.model_copy(
                    update={"id": self._strip_project_prefix(project_id, item.id)}
                )
                for item in updated_findings
            ]

            decision_debt = score_decision_debt(unscoped_findings)
            questions, outreach_by_tone = build_outreach_questions(unscoped_findings)
            now = datetime.now(UTC).isoformat()

            conn.execute(
                "UPDATE projects SET decision_debt_score = ? WHERE id = ?",
                (decision_debt.score, project_id),
            )
            conn.execute(
                """
                UPDATE brief_documents
                SET blocker_count = ?,
                    top_risks_json = ?,
                    outreach_json = ?,
                    updated_at = ?
                WHERE project_id = ?
                """,
                (
                    decision_debt.blocker_count,
                    json.dumps(decision_debt.top_risks),
                    json.dumps(
                        {tone.value: text for tone, text in outreach_by_tone.items()}
                    ),
                    now,
                    project_id,
                ),
            )
            conn.execute(
                "DELETE FROM open_decisions WHERE project_id = ?",
                (project_id,),
            )
            for question in questions:
                conn.execute(
                    """
                    INSERT INTO open_decisions (
                        id, project_id, prompt, options_json, priority, resolved
                    ) VALUES (?, ?, ?, ?, ?, 0)
                    """,
                    (
                        f"{project_id}:{question.id}",
                        project_id,
                        question.prompt,
                        json.dumps(question.options),
                        question.priority,
                    ),
                )

        updated = self.get_project(project_id)
        if updated is None:
            raise ProjectNotFoundError(project_id)
        return updated

    def update_brief_content(
        self,
        project_id: str,
        *,
        title: str | None = None,
        deliverables: list[str] | None = None,
    ) -> AnalyzeResponse:
        """Persist manual edits to a saved brief's title or deliverables list."""
        with get_connection(self.db_path) as conn:
            brief_row = conn.execute(
                """
                SELECT title, deliverables_json
                FROM brief_documents
                WHERE project_id = ?
                """,
                (project_id,),
            ).fetchone()
            if brief_row is None:
                raise ProjectNotFoundError(project_id)

            new_title = title.strip() if title is not None else brief_row["title"]
            if deliverables is not None:
                cleaned_deliverables = [
                    item.strip() for item in deliverables if item.strip()
                ]
                new_deliverables_json = json.dumps(cleaned_deliverables)
            else:
                new_deliverables_json = brief_row["deliverables_json"]

            now = datetime.now(UTC).isoformat()
            conn.execute(
                """
                UPDATE brief_documents
                SET title = ?, deliverables_json = ?, updated_at = ?
                WHERE project_id = ?
                """,
                (new_title, new_deliverables_json, now, project_id),
            )
            if title is not None:
                conn.execute(
                    "UPDATE projects SET name = ? WHERE id = ?",
                    (new_title, project_id),
                )

        updated = self.get_project(project_id)
        if updated is None:
            raise ProjectNotFoundError(project_id)
        return updated
