from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import get_audio_transcriber, get_repository
from app.db.connection import init_db
from app.db.repository import ProjectRepository
from app.engine.cleaning.audio_transcriber import (
    AudioTooLargeError,
    AudioTranscriptionResult,
    AudioUnsupportedError,
)
from app.main import create_app
from app.schemas.common import ProjectArchetype, ScopeStatus
from app.schemas.response import AnalyzeResponse, AudioTranscriptionResponse


class StubAudioTranscriber:
    max_bytes = 1024 * 1024

    def __init__(self, transcript: str = "") -> None:
        self.transcript = transcript
        self.seen_filenames: list[str | None] = []

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str | None = None,
        language: str | None = None,
    ) -> AudioTranscriptionResult:
        self.seen_filenames.append(filename)
        if not audio_bytes:
            raise AudioUnsupportedError("Uploaded audio file is empty.")
        if audio_bytes == b"corrupt":
            raise AudioUnsupportedError("Could not decode a valid audio track.")
        if len(audio_bytes) > self.max_bytes:
            raise AudioTooLargeError("Audio file exceeds the 1 MB upload limit.")
        return AudioTranscriptionResult(
            transcript=self.transcript,
            duration_seconds=8.5,
            detected_language=language or "en",
            filename=filename,
            model="base",
        )


@pytest.fixture
def client_with_db(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    monkeypatch.chdir(tmp_path)
    db_path = tmp_path / "audio_test.db"
    init_db(db_path)

    app = create_app()
    app.dependency_overrides[get_repository] = lambda: ProjectRepository(db_path=db_path)
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


def test_transcribe_endpoint_validates_and_returns_transcript(
    client_with_db: TestClient,
) -> None:
    stub = StubAudioTranscriber(
        "hi we need a mobile booking app with booking calendar and push notifications"
    )
    client_with_db.app.dependency_overrides[get_audio_transcriber] = lambda: stub

    empty_resp = client_with_db.post(
        "/api/projects/transcribe",
        files={"file": ("empty.ogg", b"", "audio/ogg")},
    )
    assert empty_resp.status_code == 422

    bad_resp = client_with_db.post(
        "/api/projects/transcribe",
        files={"file": ("bad.bin", b"corrupt", "application/octet-stream")},
    )
    assert bad_resp.status_code == 422

    ok_resp = client_with_db.post(
        "/api/projects/transcribe",
        files={"file": ("client-note.opus", b"OggS-fake-payload", "audio/opus")},
        data={"language": "auto"},
    )
    assert ok_resp.status_code == 200
    parsed = AudioTranscriptionResponse.model_validate(ok_resp.json())
    assert parsed.transcript.startswith("hi we need a mobile booking app")
    assert parsed.duration_seconds == 8.5
    assert parsed.filename == "client-note.opus"
    assert stub.seen_filenames[-1] == "client-note.opus"


def test_analyze_audio_endpoint_runs_voice_segmentation_and_persists(
    client_with_db: TestClient,
) -> None:
    transcript = (
        "hi we need a mobile booking app with booking calendar and push notifications "
        "also maybe add dark mode later "
        "actually wait no we do not need a blog and launch before next Friday"
    )
    stub = StubAudioTranscriber(transcript)
    client_with_db.app.dependency_overrides[get_audio_transcriber] = lambda: stub

    resp = client_with_db.post(
        "/api/projects/analyze-audio",
        files={"file": ("whatsapp-voice.m4a", b"m4a-audio-bytes", "audio/mp4")},
        data={"project_name": "Audio Booking App"},
    )
    assert resp.status_code == 201
    analyzed = AnalyzeResponse.model_validate(resp.json())
    assert analyzed.raw_text == transcript
    assert analyzed.archetype == ProjectArchetype.APP
    assert analyzed.brief.title == "Audio Booking App"

    confirmed_quotes = {
        item.evidence.quote.lower()
        for item in analyzed.brief.confirmed_items
        if item.evidence is not None
    }
    assert "booking calendar" in confirmed_quotes
    assert "push notifications" in confirmed_quotes
    assert any(
        item.category == "exclusion"
        and item.status == ScopeStatus.CONFIRMED
        and item.evidence is not None
        and item.evidence.quote.lower() == "blog"
        for item in analyzed.brief.confirmed_items
    )

    loaded_resp = client_with_db.get(f"/api/projects/{analyzed.project_id}")
    assert loaded_resp.status_code == 200
    assert AnalyzeResponse.model_validate(loaded_resp.json()) == analyzed
