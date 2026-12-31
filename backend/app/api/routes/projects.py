from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_pipeline, get_repository
from app.db.repository import ProjectRepository
from app.engine.pipeline import BriefPipeline
from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse

router = APIRouter(prefix="/projects", tags=["projects"])


@router.post("/analyze", response_model=AnalyzeResponse, status_code=status.HTTP_201_CREATED)
def analyze_project_request(
    payload: AnalyzeRequest,
    pipeline: Annotated[BriefPipeline, Depends(get_pipeline)],
    repo: Annotated[ProjectRepository, Depends(get_repository)],
) -> AnalyzeResponse:
    """Analyze a raw client request via the Quote-or-Block pipeline (Round 2 stub)."""
    try:
        result = pipeline.analyze(payload)
        repo.save_analysis(result)
        return result
    except NotImplementedError as exc:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=str(exc)) from exc


@router.get("", response_model=list[dict[str, str | int | None]])
def list_projects(
    repo: Annotated[ProjectRepository, Depends(get_repository)],
) -> list[dict[str, str | int | None]]:
    """List saved projects without loading their complete analyses."""
    return repo.list_projects()


@router.get("/{project_id}", response_model=AnalyzeResponse)
def get_project_brief(
    project_id: str,
    repo: Annotated[ProjectRepository, Depends(get_repository)],
) -> AnalyzeResponse:
    """Retrieve a persisted project brief by ID (Round 2 stub)."""
    try:
        project = repo.get_project(project_id)
    except NotImplementedError as exc:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=str(exc)) from exc
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project
