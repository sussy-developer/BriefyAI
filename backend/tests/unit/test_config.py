from app.core.config import Settings


def test_settings_parses_comma_separated_cors_origins() -> None:
    settings = Settings(
        cors_origins="https://briefready.vercel.app/, http://localhost:5173 ",  # type: ignore[arg-type]
    )
    assert settings.cors_origins == [
        "https://briefready.vercel.app",
        "http://localhost:5173",
    ]


def test_settings_parses_json_cors_origins() -> None:
    settings = Settings(
        cors_origins='["https://briefready.vercel.app/","http://127.0.0.1:5173"]',  # type: ignore[arg-type]
    )
    assert settings.cors_origins == [
        "https://briefready.vercel.app",
        "http://127.0.0.1:5173",
    ]


def test_settings_accepts_cors_origin_regex() -> None:
    settings = Settings(cors_origin_regex=r"https://.*\.vercel\.app")
    assert settings.cors_origin_regex == r"https://.*\.vercel\.app"
