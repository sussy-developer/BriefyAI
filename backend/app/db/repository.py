from app.schemas.response import AnalyzeResponse


class ProjectRepository:
    """SQLite persistence repository template (Track 3 — Moulick)."""

    def save_analysis(self, result: AnalyzeResponse) -> None:
        """Persist analyzed project, messages, requirements, evidence spans, and open decisions."""
        raise NotImplementedError("Implement during Round 2 build window.")

    def get_project(self, project_id: str) -> AnalyzeResponse | None:
        """Fetch a persisted project brief by ID."""
        raise NotImplementedError("Implement during Round 2 build window.")

    def list_projects(self) -> list[dict[str, str | int]]:
        """List saved project summaries."""
        raise NotImplementedError("Implement during Round 2 build window.")
