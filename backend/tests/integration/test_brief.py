from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import get_repository
from app.db.connection import init_db
from app.db.repository import ProjectRepository
from app.engine.risk.decision_debt import CONFLICT_PENALTY, CRITICAL_MISSING_PENALTY
from app.main import create_app
from app.schemas.common import ExportFormat, OutreachTone, ScopeStatus
from app.schemas.response import AnalyzeResponse, ExportResponse


@pytest.fixture
def client(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    db_path = tmp_path / "test_brief.db"
    init_db(db_path)
    monkeypatch.chdir(tmp_path)

    app = create_app()
    app.dependency_overrides[get_repository] = lambda: ProjectRepository(
        db_path=db_path
    )

    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _create_project(
    client: TestClient,
    raw_text: str,
    project_name: str = "Demo Brief",
) -> AnalyzeResponse:
    resp = client.post(
        "/api/projects/analyze",
        json={"raw_text": raw_text, "project_name": project_name},
    )
    assert resp.status_code == 201
    return AnalyzeResponse.model_validate(resp.json())


def test_patch_item_updates_status_summary_and_reduces_decision_debt(
    client: TestClient,
) -> None:
    created = _create_project(client, "Build a modern website quickly.")
    deadline_item = next(
        item for item in created.brief.missing_items if item.id.endswith(":gap-deadline")
    )

    patch_resp = client.patch(
        f"/api/projects/{created.project_id}/items/{deadline_item.id}",
        json={
            "status": ScopeStatus.CONFIRMED.value,
            "summary": "Target launch deadline: 2027-02-15 (client confirmed)",
        },
    )

    assert patch_resp.status_code == 200
    updated = AnalyzeResponse.model_validate(patch_resp.json())
    assert (
        created.decision_debt.score - updated.decision_debt.score
        == CRITICAL_MISSING_PENALTY
    )
    assert updated.decision_debt.blocker_count == created.decision_debt.blocker_count - 1
    assert any(
        item.id == deadline_item.id
        and item.summary == "Target launch deadline: 2027-02-15 (client confirmed)"
        for item in updated.brief.confirmed_items
    )
    assert all(item.id != deadline_item.id for item in updated.brief.missing_items)

    # Confirm persistence across GET /projects/{id} and GET /projects.
    fetched = AnalyzeResponse.model_validate(
        client.get(f"/api/projects/{created.project_id}").json()
    )
    assert fetched == updated
    listed = client.get("/api/projects").json()
    assert listed[0]["decision_debt_score"] == updated.decision_debt.score


def test_patch_item_resolving_conflict_clears_conflict_flag_and_lowers_debt(
    client: TestClient,
) -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the online store minimal, no animations.\r\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations to every section.\r\n"
        "[11:20, 29/12] Rohan: Budget is ₹50,000, launch on 2027-02-01. "
        "Razorpay checkout, GST invoicing, shipping zones, 15 products, return flow. "
        "We already have the logo. My co-founder needs to sign off."
    )
    created = _create_project(client, raw, project_name="Conflict Store")
    conflict_item = next(
        item for item in created.brief.unclear_items if item.is_conflict
    )

    patch_resp = client.patch(
        f"/api/projects/{created.project_id}/items/{conflict_item.id}",
        json={"status": ScopeStatus.CONFIRMED.value},
    )

    assert patch_resp.status_code == 200
    updated = AnalyzeResponse.model_validate(patch_resp.json())
    resolved = next(
        item for item in updated.brief.confirmed_items if item.id == conflict_item.id
    )
    assert resolved.is_conflict is False
    assert (
        created.decision_debt.score - updated.decision_debt.score == CONFLICT_PENALTY
    )
    assert updated.decision_debt.blocker_count == created.decision_debt.blocker_count - 1


@pytest.mark.parametrize("body", [{}, {"summary": "   "}])
def test_patch_item_rejects_empty_or_blank_payload(
    client: TestClient,
    body: dict[str, str],
) -> None:
    created = _create_project(client, "Build a modern website quickly.")
    item_id = created.brief.missing_items[0].id

    resp = client.patch(
        f"/api/projects/{created.project_id}/items/{item_id}",
        json=body,
    )

    assert resp.status_code == 422


def test_patch_item_returns_404_for_unknown_project_or_item(
    client: TestClient,
) -> None:
    created = _create_project(client, "Build a modern website quickly.")

    missing_proj = client.patch(
        "/api/projects/unknown-proj/items/unknown-item",
        json={"status": ScopeStatus.CONFIRMED.value},
    )
    assert missing_proj.status_code == 404
    assert missing_proj.json() == {"detail": "Project not found"}

    missing_item = client.patch(
        f"/api/projects/{created.project_id}/items/does-not-exist",
        json={"status": ScopeStatus.CONFIRMED.value},
    )
    assert missing_item.status_code == 404
    assert missing_item.json() == {"detail": "Finding item not found"}


def test_patch_brief_updates_title_and_deliverables_and_syncs_list(
    client: TestClient,
) -> None:
    created = _create_project(client, "Build a modern website quickly.", "Old Title")

    patch_resp = client.patch(
        f"/api/projects/{created.project_id}/brief",
        json={
            "title": "  Rohan T-Shirt Launch Brief  ",
            "deliverables": [
                "Home, Shop, Contact pages (Confirmed)",
                "  ",
                "Payment gateway (To be confirmed)",
            ],
        },
    )

    assert patch_resp.status_code == 200
    updated = AnalyzeResponse.model_validate(patch_resp.json())
    assert updated.brief.title == "Rohan T-Shirt Launch Brief"
    assert updated.brief.deliverables == [
        "Home, Shop, Contact pages (Confirmed)",
        "Payment gateway (To be confirmed)",
    ]

    listed = client.get("/api/projects").json()
    assert listed[0]["name"] == "Rohan T-Shirt Launch Brief"


def test_patch_brief_rejects_invalid_payload_and_unknown_project(
    client: TestClient,
) -> None:
    created = _create_project(client, "Build a modern website quickly.")

    assert (
        client.patch(f"/api/projects/{created.project_id}/brief", json={}).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/projects/{created.project_id}/brief",
            json={"title": "   "},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            "/api/projects/unknown-proj/brief",
            json={"title": "Valid Title"},
        ).status_code
        == 404
    )


def test_export_brief_markdown_and_plain_text_respects_format_and_tone(
    client: TestClient,
) -> None:
    raw = "Build an ecommerce website with Razorpay in two weeks."
    created = _create_project(client, raw, project_name="Rohan Store Brief")

    md_resp = client.post(
        f"/api/projects/{created.project_id}/export",
        json={
            "format": ExportFormat.MARKDOWN.value,
            "tone": OutreachTone.WHATSAPP.value,
        },
    )
    assert md_resp.status_code == 200
    md_export = ExportResponse.model_validate(md_resp.json())
    assert md_export.filename == "rohan-store-brief.md"
    assert "# Rohan Store Brief" in md_export.content
    assert "- [x] Ecommerce website (Confirmed)" in md_export.content
    assert "## Client Questions (Whatsapp)" in md_export.content
    assert created.outreach_by_tone[OutreachTone.WHATSAPP] in md_export.content
    assert raw in md_export.content

    txt_resp = client.post(
        f"/api/projects/{created.project_id}/export",
        json={
            "format": ExportFormat.PLAIN_TEXT.value,
            "tone": OutreachTone.FORMAL.value,
        },
    )
    assert txt_resp.status_code == 200
    txt_export = ExportResponse.model_validate(txt_resp.json())
    assert txt_export.filename == "rohan-store-brief.txt"
    assert "CONFIRMED REQUIREMENTS" in txt_export.content
    assert "[x] Ecommerce website (Confirmed)" in txt_export.content
    assert "CLIENT QUESTIONS (FORMAL)" in txt_export.content
    assert created.outreach_by_tone[OutreachTone.FORMAL] in txt_export.content


def test_export_brief_returns_404_for_unknown_project(client: TestClient) -> None:
    resp = client.post(
        "/api/projects/unknown-proj/export",
        json={"format": ExportFormat.MARKDOWN.value},
    )
    assert resp.status_code == 404
    assert resp.json() == {"detail": "Project not found"}


def test_patch_item_on_high_debt_hinglish_conflict_visibly_lowers_score(
    client: TestClient,
) -> None:
    raw = (
        "[11:18, 29/12] Rohan: Keep the online store minimal, no animations.\n"
        "[11:19, 29/12] Rohan: Actually, add smooth animations.\n"
        "[11:20, 29/12] Rohan: urgent hai plz asap, budget tight ache."
    )
    created = _create_project(client, raw, project_name="Hinglish High Debt")
    conflict_item = next(
        item for item in created.brief.unclear_items if item.is_conflict
    )

    patch_resp = client.patch(
        f"/api/projects/{created.project_id}/items/{conflict_item.id}",
        json={"status": ScopeStatus.CONFIRMED.value},
    )

    assert patch_resp.status_code == 200
    updated = AnalyzeResponse.model_validate(patch_resp.json())
    assert 80 < created.decision_debt.score < 100
    assert updated.decision_debt.score < created.decision_debt.score
    assert updated.decision_debt.blocker_count == created.decision_debt.blocker_count - 1
