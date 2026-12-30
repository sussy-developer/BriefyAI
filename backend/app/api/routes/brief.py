from fastapi import APIRouter, HTTPException, status

from app.schemas.request import BriefUpdateRequest, ExportRequest, ItemUpdateRequest

router = APIRouter(prefix="/projects/{project_id}", tags=["brief"])


@router.patch("/items/{item_id}")
def update_finding_item(project_id: str, item_id: str, payload: ItemUpdateRequest) -> dict[str, str]:
    """Human override for a finding's status or summary (Round 2 stub)."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Item override endpoint will be implemented during Round 2.",
    )


@router.patch("/brief")
def update_brief_content(project_id: str, payload: BriefUpdateRequest) -> dict[str, str]:
    """Update editable brief fields or deliverables (Round 2 stub)."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Brief edit endpoint will be implemented during Round 2.",
    )


@router.post("/export")
def export_brief(project_id: str, payload: ExportRequest) -> dict[str, str]:
    """Export brief in Markdown or Plain Text format (Round 2 stub)."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Brief export endpoint will be implemented during Round 2.",
    )
