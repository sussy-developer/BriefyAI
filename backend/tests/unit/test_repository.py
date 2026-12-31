import sqlite3

import pytest

from app.db.connection import init_db
from app.db.repository import ProjectRepository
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


@pytest.fixture
def sample_result() -> AnalyzeResponse:
    raw_text = "Build a website with three pages."

    return AnalyzeResponse(
        project_id="project-test-001",
        raw_text=raw_text,
        archetype=ProjectArchetype.WEBSITE,
        brief=BriefDocument(
            title="Client Website",
            archetype=ProjectArchetype.WEBSITE,
            confirmed_items=[
                FindingItem(
                    id="finding-001",
                    category="pages",
                    summary="The website needs three pages.",
                    status=ScopeStatus.CONFIRMED,
                    evidence=TextSpan(
                        start=0,
                        end=len(raw_text),
                        quote=raw_text,
                    ),
                )
            ],
            unclear_items=[],
            missing_items=[
                FindingItem(
                    id="finding-002",
                    category="deadline",
                    summary="The delivery deadline is not specified.",
                    status=ScopeStatus.MISSING,
                )
            ],
            deliverables=["Three-page website"],
        ),
        decision_debt=DecisionDebtSummary(
            score=25,
            blocker_count=1,
            top_risks=["Delivery deadline is unknown"],
        ),
        questions=[
            BlockerQuestion(
                id="question-001",
                prompt="When is the delivery deadline?",
                options=["Within two weeks", "Within one month"],
                priority=1,
            )
        ],
        outreach_by_tone={
            OutreachTone.WHATSAPP: "Could you confirm the deadline?",
            OutreachTone.EMAIL: "Please confirm the expected delivery deadline.",
        },
    )


@pytest.fixture
def repository(tmp_path):
    db_path = tmp_path / "briefready.db"
    init_db(db_path)
    return ProjectRepository(db_path)


def test_save_and_get_project(repository, sample_result):
    repository.save_analysis(sample_result)

    saved = repository.get_project(sample_result.project_id)

    assert saved == sample_result


def test_get_project_returns_none_for_unknown_id(repository):
    assert repository.get_project("does-not-exist") is None


def test_list_projects(repository, sample_result):
    repository.save_analysis(sample_result)

    projects = repository.list_projects()

    assert len(projects) == 1
    assert projects[0]["id"] == sample_result.project_id
    assert projects[0]["name"] == sample_result.brief.title
    assert projects[0]["archetype"] == "website"
    assert projects[0]["decision_debt_score"] == 25


def test_duplicate_project_save_rolls_back(repository, sample_result):
    repository.save_analysis(sample_result)

    with pytest.raises(sqlite3.IntegrityError):
        repository.save_analysis(sample_result)

    projects = repository.list_projects()
    assert len(projects) == 1
