from app.db.repository import ProjectRepository
from app.engine.cleaning.audio_transcriber import (
    AudioTranscriber,
    AudioTranscriberProtocol,
)
from app.engine.pipeline import BriefPipeline


def get_repository() -> ProjectRepository:
    """Provide SQLite repository dependency."""
    return ProjectRepository()


def get_pipeline() -> BriefPipeline:
    """Provide BriefReady intelligence pipeline dependency."""
    return BriefPipeline()


def get_audio_transcriber() -> AudioTranscriberProtocol:
    """Provide local FFmpeg + Whisper transcriber dependency."""
    return AudioTranscriber()
