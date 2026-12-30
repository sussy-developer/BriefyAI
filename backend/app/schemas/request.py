from pydantic import BaseModel, Field

from app.schemas.common import ExportFormat, OutreachTone, ProjectArchetype, ScopeStatus


class AnalyzeRequest(BaseModel):
    """Incoming messy client request payload."""

    raw_text: str = Field(min_length=1, max_length=50_000)
    project_name: str | None = Field(default=None, max_length=160)
    client_name: str | None = Field(default=None, max_length=160)
    archetype_override: ProjectArchetype | None = None
    voice_note_mode: bool = False
    hinglish_pack_enabled: bool = True


class ItemUpdateRequest(BaseModel):
    """Human-in-the-loop edit or status override for a single finding."""

    status: ScopeStatus | None = None
    summary: str | None = Field(default=None, max_length=500)


class BriefUpdateRequest(BaseModel):
    """Manual edit to the generated brief sections or deliverables."""

    title: str | None = None
    summary: str | None = None
    deliverables: list[str] | None = None


class ExportRequest(BaseModel):
    """Brief export payload."""

    format: ExportFormat = ExportFormat.MARKDOWN
    tone: OutreachTone = OutreachTone.WHATSAPP
