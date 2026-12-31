import sqlite3

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_app_startup_initializes_database(tmp_path, monkeypatch):
    db_path = tmp_path / "startup" / "briefready.db"

    monkeypatch.setattr(
        get_settings(),
        "sqlite_db_path",
        db_path,
    )

    app = create_app()

    with TestClient(app):
        assert db_path.exists()

        with sqlite3.connect(db_path) as conn:
            tables = conn.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()

    table_names = {row[0] for row in tables}

    assert {
        "projects",
        "messages",
        "requirements",
        "evidence_spans",
        "open_decisions",
        "brief_documents",
    }.issubset(table_names)
