from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment or .env."""

    app_name: str = "BriefReady API"
    app_version: str = "0.1.0"
    api_prefix: str = "/api"
    debug: bool = True

    sqlite_db_path: Path = Path("briefready.db")
    spacy_model: str = "en_core_web_sm"
    whisper_model: str = "base"
    max_audio_upload_bytes: int = 25 * 1024 * 1024
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
