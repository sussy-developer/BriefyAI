from app.db.repository import ProjectRepository
from app.engine.pipeline import BriefPipeline


def get_repository() -> ProjectRepository:
    """Provide SQLite repository dependency."""
    return ProjectRepository()


def get_pipeline() -> BriefPipeline:
    """Provide BriefReady intelligence pipeline dependency."""
    return BriefPipeline()
