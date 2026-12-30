from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient) -> None:
    """Verify FastAPI skeleton responds cleanly on /api/health."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "BriefReady API"
