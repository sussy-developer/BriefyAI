from pydantic import BaseModel, Field

from app.schemas.common import (
    ExportFormat,
    OutreachTone,
    ProjectArchetype,
    ScopeStatus,
    TextSpan,
)


class FindingItem(BaseModel):
    """Verified, unclear, or missing scope item."""

    id: str
    category: str
    summary: str
    status: ScopeStatus
    evidence: TextSpan | None = None
    risk_reason: str | None = None
    is_conflict: bool = False


class BlockerQuestion(BaseModel):
    """Prioritized low-friction MCQ question for the client."""

    id: str
    prompt: str
    options: list[str] = Field(default_factory=list)
    priority: int = Field(ge=1, le=5)


class DecisionDebtSummary(BaseModel):
    """Score summarizing unresolved blockers before quoting."""

    score: int = Field(ge=0, le=100)
    blocker_count: int = Field(ge=0)
    top_risks: list[str] = Field(default_factory=list)


class BriefDocument(BaseModel):
    """TBC-guarded editable brief and deliverables checklist."""

    title: str
    archetype: ProjectArchetype
    confirmed_items: list[FindingItem] = Field(default_factory=list)
    unclear_items: list[FindingItem] = Field(default_factory=list)
    missing_items: list[FindingItem] = Field(default_factory=list)
    deliverables: list[str] = Field(default_factory=list)


class AnalyzeResponse(BaseModel):
    """Top-level response contract returned by POST /api/analyze."""

    project_id: str
    raw_text: str
    archetype: ProjectArchetype
    brief: BriefDocument
    decision_debt: DecisionDebtSummary
    questions: list[BlockerQuestion] = Field(default_factory=list)
    outreach_by_tone: dict[OutreachTone, str] = Field(default_factory=dict)


class ExportResponse(BaseModel):
    """Formatted brief export payload ready to copy or download."""

    project_id: str
    format: ExportFormat
    tone: OutreachTone
    filename: str
    content: str


class AudioTranscriptionResponse(BaseModel):
    """Speech-to-text transcription output ready for Quote-or-Block scoping."""

    transcript: str = Field(min_length=1)
    duration_seconds: float = Field(ge=0.0)
    detected_language: str | None = None
    filename: str | None = None
    model: str
