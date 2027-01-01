from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.api.routes import brief, health, projects
from app.core.config import get_settings
from app.db.connection import init_db
from app.engine.extraction.nlp_pipeline import get_nlp


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ensure SQLite schema is initialized and spaCy model is warm at startup."""
    init_db()
    get_nlp()
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        lifespan=lifespan,
    )

    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router, prefix=settings.api_prefix)
    app.include_router(projects.router, prefix=settings.api_prefix)
    app.include_router(brief.router, prefix=settings.api_prefix)
    return app


app = create_app()
