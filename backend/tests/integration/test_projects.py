import time
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import get_pipeline, get_repository
from app.db.connection import init_db
from app.db.repository import ProjectRepository
from app.main import create_app
from app.schemas.common import (
    OutreachTone,
    ProjectArchetype,
    ScopeStatus,
    TextSpan,
)
from app.schemas.request import AnalyzeRequest
from app.schemas.response import (
    AnalyzeResponse,
    BlockerQuestion,
    BriefDocument,
    DecisionDebtSummary,
    FindingItem,
)

EXPECTED_SUMMARY_KEYS = {
    "id",
    "name",
    "client_name",
    "archetype",
    "decision_debt_score",
    "created_at",
}
DEFAULT_RAW_TEXT = "  Build a modern website quickly with a contact form.  "


def _make_span(raw_text: str, quote: str) -> TextSpan:
    start = raw_text.index(quote)
    return TextSpan(
        start=start,
        end=start + len(quote),
        quote=quote,
    )


def _build_sample_analysis(
    project_id: str = "proj-1",
    raw_text: str = DEFAULT_RAW_TEXT,
    title: str = "Sample Website Brief",
    score: int = 45,
) -> AnalyzeResponse:
    confirmed = FindingItem(
        id=f"{project_id}-req-1",
        category="deliverable",
        summary="Website with a contact form",
        status=ScopeStatus.CONFIRMED,
        evidence=_make_span(raw_text, "website"),
        risk_reason=None,
        is_conflict=False,
    )
    unclear = FindingItem(
        id=f"{project_id}-req-2",
        category="style",
        summary="Modern design direction",
        status=ScopeStatus.UNCLEAR,
        evidence=_make_span(raw_text, "modern"),
        risk_reason="Subjective term without visual references.",
        is_conflict=False,
    )
    missing = FindingItem(
        id=f"{project_id}-req-3",
        category="timeline",
        summary="Target launch deadline",
        status=ScopeStatus.MISSING,
        evidence=None,
        risk_reason="No concrete delivery date specified.",
        is_conflict=False,
    )
    brief = BriefDocument(
        title=title,
        archetype=ProjectArchetype.WEBSITE,
        confirmed_items=[confirmed],
        unclear_items=[unclear],
        missing_items=[missing],
        deliverables=[
            "Website (Confirmed)",
            "Contact form (Confirmed)",
            "Deadline (To be confirmed)",
        ],
    )
    debt = DecisionDebtSummary(
        score=score,
        blocker_count=1,
        top_risks=["Missing launch deadline", "Subjective term: modern"],
    )
    question = BlockerQuestion(
        id=f"{project_id}-q-1",
        prompt="What concrete launch date are you targeting?",
        options=["1 week", "2-4 weeks", "Flexible"],
        priority=1,
    )
    return AnalyzeResponse(
        project_id=project_id,
        raw_text=raw_text,
        archetype=ProjectArchetype.WEBSITE,
        brief=brief,
        decision_debt=debt,
        questions=[question],
        outreach_by_tone={
            OutreachTone.WHATSAPP: "Hi! Could you confirm your target launch date?",
            OutreachTone.EMAIL: "Hello, could you share your target launch date?",
            OutreachTone.FORMAL: "Please confirm the target delivery deadline.",
        },
    )


class StaticPipeline:
    """Test double that returns a fixed valid AnalyzeResponse."""

    def __init__(self, response: AnalyzeResponse) -> None:
        self._response = response

    def analyze(self, payload: AnalyzeRequest) -> AnalyzeResponse:
        del payload
        return self._response


class NotImplementedPipeline:
    """Test double simulating an unimplemented NLP pipeline."""

    def analyze(self, payload: AnalyzeRequest) -> AnalyzeResponse:
        del payload
        raise NotImplementedError("BriefReady pipeline is not yet implemented.")


class SpyRepository(ProjectRepository):
    """Repository wrapper counting save_analysis invocations."""

    def __init__(self, db_path: Path) -> None:
        super().__init__(db_path=db_path)
        self.save_calls = 0

    def save_analysis(self, result: AnalyzeResponse) -> None:
        self.save_calls += 1
        super().save_analysis(result)


@pytest.fixture
def isolated_env(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[tuple[TestClient, Path], None, None]:
    db_path = tmp_path / "test_projects.db"
    init_db(db_path)
    monkeypatch.chdir(tmp_path)

    app = create_app()
    app.dependency_overrides[get_repository] = lambda: ProjectRepository(
        db_path=db_path
    )

    try:
        with TestClient(app) as client:
            yield client, db_path
    finally:
        app.dependency_overrides.clear()


def test_list_projects_returns_empty_list(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, _ = isolated_env

    response = client.get("/api/projects")

    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.parametrize("raw_text", ["", "   \n\t  "])
def test_analyze_rejects_empty_and_whitespace_requests(
    isolated_env: tuple[TestClient, Path],
    raw_text: str,
) -> None:
    client, _ = isolated_env

    response = client.post(
        "/api/projects/analyze",
        json={"raw_text": raw_text},
    )

    assert response.status_code == 422
    assert client.get("/api/projects").json() == []


def test_analyze_returns_501_and_does_not_save_when_pipeline_not_implemented(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, db_path = isolated_env
    spy_repo = SpyRepository(db_path=db_path)
    client.app.dependency_overrides[get_pipeline] = NotImplementedPipeline
    client.app.dependency_overrides[get_repository] = lambda: spy_repo

    response = client.post(
        "/api/projects/analyze",
        json={"raw_text": DEFAULT_RAW_TEXT},
    )

    assert response.status_code == 501
    assert spy_repo.save_calls == 0
    assert client.get("/api/projects").json() == []


def test_analyze_persists_and_retrieves_project(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, _ = isolated_env
    expected = _build_sample_analysis()
    client.app.dependency_overrides[get_pipeline] = lambda: StaticPipeline(expected)

    create_resp = client.post(
        "/api/projects/analyze",
        json={
            "raw_text": DEFAULT_RAW_TEXT,
            "project_name": "Sample Website Brief",
        },
    )

    assert create_resp.status_code == 201
    created = AnalyzeResponse.model_validate(create_resp.json())
    assert created.raw_text == DEFAULT_RAW_TEXT
    assert created == expected

    get_resp = client.get(f"/api/projects/{expected.project_id}")
    assert get_resp.status_code == 200
    retrieved = AnalyzeResponse.model_validate(get_resp.json())
    assert retrieved == expected

    list_resp = client.get("/api/projects")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 1
    assert set(items[0].keys()) == EXPECTED_SUMMARY_KEYS
    assert items[0]["id"] == expected.project_id
    assert items[0]["archetype"] == expected.archetype.value
    assert items[0]["decision_debt_score"] == expected.decision_debt.score
    assert items[0]["created_at"] is not None


def test_list_projects_returns_newest_first(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, db_path = isolated_env
    repo = ProjectRepository(db_path=db_path)

    repo.save_analysis(
        _build_sample_analysis(project_id="proj-older", title="Older Brief", score=30)
    )
    time.sleep(0.01)
    repo.save_analysis(
        _build_sample_analysis(project_id="proj-newer", title="Newer Brief", score=70)
    )

    response = client.get("/api/projects")

    assert response.status_code == 200
    items = response.json()
    assert [item["id"] for item in items] == ["proj-newer", "proj-older"]
    assert items[0]["created_at"] >= items[1]["created_at"]


def test_get_project_returns_404_for_unknown_id(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, _ = isolated_env

    response = client.get("/api/projects/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {"detail": "Project not found"}


def test_analyze_live_pipeline_persists_and_retrieves_round_trip(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, _ = isolated_env
    raw = "  Build an ecommerce website with Razorpay in two weeks.  "

    create_resp = client.post(
        "/api/projects/analyze",
        json={"raw_text": raw, "project_name": "Live Pipeline Store"},
    )

    assert create_resp.status_code == 201
    created = AnalyzeResponse.model_validate(create_resp.json())
    assert created.raw_text == raw
    assert created.archetype == ProjectArchetype.ECOMMERCE
    assert created.brief.title == "Live Pipeline Store"
    assert created.brief.confirmed_items
    assert created.brief.missing_items

    get_resp = client.get(f"/api/projects/{created.project_id}")
    assert get_resp.status_code == 200
    retrieved = AnalyzeResponse.model_validate(get_resp.json())
    assert retrieved == created

    list_resp = client.get("/api/projects")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 1
    assert items[0]["id"] == created.project_id
    assert items[0]["archetype"] == ProjectArchetype.ECOMMERCE.value
    assert items[0]["decision_debt_score"] == created.decision_debt.score


def test_analyze_live_pipeline_allows_consecutive_project_saves(
    isolated_env: tuple[TestClient, Path],
) -> None:
    client, _ = isolated_env

    first_resp = client.post(
        "/api/projects/analyze",
        json={"raw_text": "Build a modern website quickly.", "project_name": "Site A"},
    )
    second_resp = client.post(
        "/api/projects/analyze",
        json={"raw_text": "Build a modern website quickly.", "project_name": "Site B"},
    )

    assert first_resp.status_code == 201
    assert second_resp.status_code == 201
    first = AnalyzeResponse.model_validate(first_resp.json())
    second = AnalyzeResponse.model_validate(second_resp.json())
    assert first.project_id != second.project_id

    list_resp = client.get("/api/projects")
    assert list_resp.status_code == 200
    assert {item["id"] for item in list_resp.json()} == {
        first.project_id,
        second.project_id,
    }
