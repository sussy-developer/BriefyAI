from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.api.dependencies import get_audio_transcriber, get_pipeline, get_repository
from app.db.repository import ProjectRepository
from app.engine.cleaning.audio_transcriber import (
    AudioEngineUnavailableError,
    AudioTooLargeError,
    AudioTranscriberProtocol,
    AudioTranscriptionError,
    AudioTranscriptionResult,
    AudioUnsupportedError,
)
from app.engine.pipeline import BriefPipeline
from app.schemas.common import ProjectArchetype
from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse, AudioTranscriptionResponse

router = APIRouter(prefix="/projects", tags=["projects"])

_READ_CHUNK_BYTES = 1024 * 1024


def _read_upload_bounded(upload: UploadFile, max_bytes: int) -> bytes:
    """Read an uploaded stream incrementally while rejecting oversized payloads early."""
    chunks: list[bytes] = []
    total = 0
    while chunk := upload.file.read(_READ_CHUNK_BYTES):
        total += len(chunk)
        if total > max_bytes:
            limit_mb = max(1, max_bytes // (1024 * 1024))
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Audio file exceeds the {limit_mb} MB upload limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _transcribe_upload(
    upload: UploadFile,
    transcriber: AudioTranscriberProtocol,
    *,
    language: str | None,
) -> AudioTranscriptionResult:
    try:
        audio_bytes = _read_upload_bounded(upload, transcriber.max_bytes)
        return transcriber.transcribe(
            audio_bytes,
            filename=upload.filename,
            language=language,
        )
    except AudioTooLargeError as exc:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=str(exc),
        ) from exc
    except AudioUnsupportedError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except AudioEngineUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except AudioTranscriptionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    finally:
        upload.file.close()


@router.post("/transcribe", response_model=AudioTranscriptionResponse)
def transcribe_client_audio(
    transcriber: Annotated[AudioTranscriberProtocol, Depends(get_audio_transcriber)],
    file: Annotated[UploadFile, File()],
    language: Annotated[str | None, Form()] = None,
) -> AudioTranscriptionResponse:
    """Decode any audio/video upload locally and return a verbatim transcript."""
    result = _transcribe_upload(file, transcriber, language=language)
    return AudioTranscriptionResponse(
        transcript=result.transcript,
        duration_seconds=result.duration_seconds,
        detected_language=result.detected_language,
        filename=result.filename,
        model=result.model,
    )


@router.post(
    "/analyze-audio",
    response_model=AnalyzeResponse,
    status_code=status.HTTP_201_CREATED,
)
def analyze_client_audio(
    transcriber: Annotated[AudioTranscriberProtocol, Depends(get_audio_transcriber)],
    pipeline: Annotated[BriefPipeline, Depends(get_pipeline)],
    repo: Annotated[ProjectRepository, Depends(get_repository)],
    file: Annotated[UploadFile, File()],
    project_name: Annotated[str | None, Form()] = None,
    client_name: Annotated[str | None, Form()] = None,
    archetype_override: Annotated[ProjectArchetype | None, Form()] = None,
    hinglish_pack_enabled: Annotated[bool, Form()] = True,
    language: Annotated[str | None, Form()] = None,
) -> AnalyzeResponse:
    """Transcribe any uploaded voice clip and run Quote-or-Block scoping."""
    transcription = _transcribe_upload(file, transcriber, language=language)
    payload = AnalyzeRequest(
        raw_text=transcription.transcript,
        project_name=project_name,
        client_name=client_name,
        archetype_override=archetype_override,
        voice_note_mode=True,
        hinglish_pack_enabled=hinglish_pack_enabled,
    )
    try:
        result = pipeline.analyze(payload)
        repo.save_analysis(result)
        return result
    except NotImplementedError as exc:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=str(exc),
        ) from exc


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
