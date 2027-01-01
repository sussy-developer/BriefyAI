from pathlib import Path

from app.db.repository import ProjectRepository
from app.schemas.common import ProjectArchetype
from scripts.reset_demo_db import DEMO_REQUESTS, reset_database


def test_reset_database_empty_wipes_existing_projects(tmp_path: Path) -> None:
    db_path = tmp_path / "demo_empty.db"
    reset_database(db_path, seed=True)
    repo = ProjectRepository(db_path=db_path)
    assert len(repo.list_projects()) == len(DEMO_REQUESTS)

    cleared = reset_database(db_path, seed=False)

    assert cleared == []
    assert repo.list_projects() == []


def test_reset_database_seed_covers_all_archetypes_and_is_idempotent(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "demo_seed.db"

    first_run = reset_database(db_path, seed=True)
    second_run = reset_database(db_path, seed=True)

    repo = ProjectRepository(db_path=db_path)
    saved = repo.list_projects()

    assert len(first_run) == len(DEMO_REQUESTS)
    assert len(second_run) == len(DEMO_REQUESTS)
    assert len(saved) == len(DEMO_REQUESTS)
    assert {item.archetype for item in second_run} == set(ProjectArchetype)
    assert any(item.decision_debt.score == 0 for item in second_run)
    assert any(
        any(finding.is_conflict for finding in item.brief.unclear_items)
        for item in second_run
    )
