from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.db.connection import init_db
from app.main import app


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    """Provide FastAPI test client backed by a clean temporary SQLite file."""
    init_db(tmp_path / "test_briefready.db")
    return TestClient(app)
