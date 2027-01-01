import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_repository
from app.db.repository import (
    FindingNotFoundError,
    ProjectNotFoundError,
    ProjectRepository,
)
from app.schemas.common import ExportFormat, OutreachTone
from app.schemas.request import BriefUpdateRequest, ExportRequest, ItemUpdateRequest
from app.schemas.response import AnalyzeResponse, ExportResponse, FindingItem

router = APIRouter(prefix="/projects/{project_id}", tags=["brief"])

_SLUG_RE = re.compile(r"[^a-z0-9]+")


def _build_export_filename(title: str, export_format: ExportFormat) -> str:
    slug = _SLUG_RE.sub("-", title.lower()).strip("-") or "project-brief"
    ext = "md" if export_format == ExportFormat.MARKDOWN else "txt"
    return f"{slug[:60]}.{ext}"


def _format_finding_md(item: FindingItem) -> str:
    prefix = "[CONFLICT] " if item.is_conflict else ""
    line = f"- **{prefix}{item.category.title()}:** {item.summary}"
    if item.evidence is not None:
        line += f' — *"{item.evidence.quote}"*'
    if item.risk_reason:
        line += f" ({item.risk_reason})"
    return line


def _format_finding_txt(item: FindingItem) -> str:
    prefix = "[CONFLICT] " if item.is_conflict else ""
    line = f"- {prefix}{item.category.title()}: {item.summary}"
    if item.evidence is not None:
        line += f' — "{item.evidence.quote}"'
    if item.risk_reason:
        line += f" ({item.risk_reason})"
    return line


def _render_markdown(analysis: AnalyzeResponse, tone: OutreachTone) -> str:
    brief = analysis.brief
    debt = analysis.decision_debt
    lines = [
        f"# {brief.title}",
        "",
        f"- **Archetype:** {brief.archetype.value}",
        f"- **Decision Debt Score:** {debt.score}/100 ({debt.blocker_count} blockers)",
    ]

    if debt.top_risks:
        lines.append("- **Top Risks:** " + "; ".join(debt.top_risks))

    lines.extend(["", "## Confirmed Requirements"])
    if brief.confirmed_items:
        lines.extend(_format_finding_md(item) for item in brief.confirmed_items)
    else:
        lines.append("- None confirmed yet.")

    lines.extend(["", "## Unclear / Conflicting Items"])
    if brief.unclear_items:
        lines.extend(_format_finding_md(item) for item in brief.unclear_items)
    else:
        lines.append("- None flagged.")

    lines.extend(["", "## Missing Decisions (To Be Confirmed)"])
    if brief.missing_items:
        lines.extend(_format_finding_md(item) for item in brief.missing_items)
    else:
        lines.append("- No missing decisions detected.")

    lines.extend(["", "## Deliverables Checklist"])
    if brief.deliverables:
        for entry in brief.deliverables:
            checked = "x" if "(Confirmed)" in entry else " "
            lines.append(f"- [{checked}] {entry}")
    else:
        lines.append("- [ ] To be confirmed")

    outreach_text = analysis.outreach_by_tone.get(tone, "").strip()
    lines.extend(["", f"## Client Questions ({tone.value.title()})"])
    if outreach_text:
        lines.append(outreach_text)
    else:
        lines.append("No open client questions.")

    lines.extend(
        [
            "",
            "## Original Client Request",
            "```text",
            analysis.raw_text,
            "```",
        ]
    )
    return "\n".join(lines)


def _render_plain_text(analysis: AnalyzeResponse, tone: OutreachTone) -> str:
    brief = analysis.brief
    debt = analysis.decision_debt
    lines = [
        brief.title,
        "=" * len(brief.title),
        f"Archetype: {brief.archetype.value}",
        f"Decision Debt Score: {debt.score}/100 ({debt.blocker_count} blockers)",
    ]

    if debt.top_risks:
        lines.append("Top Risks: " + "; ".join(debt.top_risks))

    lines.extend(["", "CONFIRMED REQUIREMENTS"])
    if brief.confirmed_items:
        lines.extend(_format_finding_txt(item) for item in brief.confirmed_items)
    else:
        lines.append("- None confirmed yet.")

    lines.extend(["", "UNCLEAR / CONFLICTING ITEMS"])
    if brief.unclear_items:
        lines.extend(_format_finding_txt(item) for item in brief.unclear_items)
    else:
        lines.append("- None flagged.")

    lines.extend(["", "MISSING DECISIONS (TO BE CONFIRMED)"])
    if brief.missing_items:
        lines.extend(_format_finding_txt(item) for item in brief.missing_items)
    else:
        lines.append("- No missing decisions detected.")

    lines.extend(["", "DELIVERABLES CHECKLIST"])
    if brief.deliverables:
        for entry in brief.deliverables:
            mark = "x" if "(Confirmed)" in entry else " "
            lines.append(f"[{mark}] {entry}")
    else:
        lines.append("[ ] To be confirmed")

    outreach_text = analysis.outreach_by_tone.get(tone, "").strip()
    lines.extend(["", f"CLIENT QUESTIONS ({tone.value.upper()})"])
    lines.append(outreach_text or "No open client questions.")

    lines.extend(["", "ORIGINAL CLIENT REQUEST", analysis.raw_text])
    return "\n".join(lines)


@router.patch("/items/{item_id}", response_model=AnalyzeResponse)
def update_finding_item(
    project_id: str,
    item_id: str,
    payload: ItemUpdateRequest,
    repo: Annotated[ProjectRepository, Depends(get_repository)],
) -> AnalyzeResponse:
    """Apply a human override to a finding's status or summary and rescore debt."""
    if payload.status is None and payload.summary is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one of 'status' or 'summary' to update.",
        )
    if payload.summary is not None and not payload.summary.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Summary cannot be empty or whitespace-only.",
        )

    try:
        return repo.update_finding_item(
            project_id,
            item_id,
            status=payload.status,
            summary=payload.summary,
        )
    except ProjectNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        ) from exc
    except FindingNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Finding item not found",
        ) from exc


@router.patch("/brief", response_model=AnalyzeResponse)
def update_brief_content(
    project_id: str,
    payload: BriefUpdateRequest,
    repo: Annotated[ProjectRepository, Depends(get_repository)],
) -> AnalyzeResponse:
    """Persist manual edits to a saved brief's title or deliverables."""
    if payload.title is None and payload.deliverables is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one of 'title' or 'deliverables' to update.",
        )
    if payload.title is not None and not payload.title.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Brief title cannot be empty or whitespace-only.",
        )

    try:
        return repo.update_brief_content(
            project_id,
            title=payload.title,
            deliverables=payload.deliverables,
        )
    except ProjectNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        ) from exc


@router.post("/export", response_model=ExportResponse)
def export_brief(
    project_id: str,
    payload: ExportRequest,
    repo: Annotated[ProjectRepository, Depends(get_repository)],
) -> ExportResponse:
    """Export a saved brief in Markdown or Plain Text format."""
    analysis = repo.get_project(project_id)
    if analysis is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    content = (
        _render_markdown(analysis, payload.tone)
        if payload.format == ExportFormat.MARKDOWN
        else _render_plain_text(analysis, payload.tone)
    )
    return ExportResponse(
        project_id=analysis.project_id,
        format=payload.format,
        tone=payload.tone,
        filename=_build_export_filename(analysis.brief.title, payload.format),
        content=content,
    )
