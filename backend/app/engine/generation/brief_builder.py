import re

from app.schemas.common import ProjectArchetype, ScopeStatus
from app.schemas.response import BriefDocument, FindingItem

_DEFAULT_TITLES: dict[ProjectArchetype, str] = {
    ProjectArchetype.WEBSITE: "Website Project Brief (Draft)",
    ProjectArchetype.ECOMMERCE: "E-commerce Project Brief (Draft)",
    ProjectArchetype.APP: "Application Project Brief (Draft)",
    ProjectArchetype.REDESIGN: "Redesign / Bug Fix Brief (Draft)",
}

_SUMMARY_PREFIX_RE = re.compile(
    r"^(?:deliverable|explicit\s+pages|page\s+count|feature|"
    r"technology\s+reference|technology|constraint|"
    r"client-supplied\s+asset|approval\s+responsibility|"
    r"responsibility|target\s+date|stated\s+duration|"
    r"relative/floating\s+deadline|budget\s+stated(?:\s*\(currency\s+missing\))?|"
    r"performance/quality\s+target)\s*:\s*",
    re.IGNORECASE,
)

_CONFIRMED_DELIVERABLE_CATEGORIES = frozenset(
    {"deliverable", "feature", "technology"}
)
_UNCLEAR_DELIVERABLE_CATEGORIES = frozenset(
    {"deliverable", "feature", "technology", "style", "reference"}
)
_MISSING_DELIVERABLE_CATEGORIES = frozenset(
    {"deliverable", "feature", "technology", "timeline", "responsibility", "approval"}
)


def _resolve_title(
    project_name: str | None,
    archetype: ProjectArchetype,
) -> str:
    if project_name is not None and project_name.strip():
        return project_name.strip()
    return _DEFAULT_TITLES[archetype]


def _capitalize_label(text: str) -> str:
    """Uppercase leading character while preserving camelCase tokens like iOS."""
    if not text:
        return text
    if text[0].islower() and not (len(text) > 1 and text[1].isupper()):
        return text[0].upper() + text[1:]
    return text


def _clean_item_label(finding: FindingItem, *, include_quote_hint: bool) -> str:
    label = _SUMMARY_PREFIX_RE.sub("", finding.summary.strip()).strip()
    if not label:
        label = finding.summary.strip()
    label = _capitalize_label(label)

    if include_quote_hint and finding.evidence is not None:
        quote = finding.evidence.quote.strip()
        if quote and quote.lower() not in label.lower():
            return f'{label} ("{quote}")'
    return label


def _append_unique(entries: list[str], seen: set[str], value: str) -> None:
    key = value.strip().lower()
    if key and key not in seen:
        seen.add(key)
        entries.append(value)


def _build_deliverables_checklist(
    confirmed_items: list[FindingItem],
    unclear_items: list[FindingItem],
    missing_items: list[FindingItem],
) -> list[str]:
    deliverables: list[str] = []
    seen: set[str] = set()

    for item in confirmed_items:
        if item.category not in _CONFIRMED_DELIVERABLE_CATEGORIES:
            continue
        label = _clean_item_label(item, include_quote_hint=False)
        _append_unique(deliverables, seen, f"{label} (Confirmed)")

    for item in unclear_items:
        if item.category not in _UNCLEAR_DELIVERABLE_CATEGORIES:
            continue
        label = _clean_item_label(item, include_quote_hint=True)
        suffix = (
            "(To be confirmed — conflict)"
            if item.is_conflict
            else "(To be confirmed)"
        )
        _append_unique(deliverables, seen, f"{label} {suffix}")

    for item in missing_items:
        if item.category not in _MISSING_DELIVERABLE_CATEGORIES:
            continue
        label = _clean_item_label(item, include_quote_hint=False)
        _append_unique(deliverables, seen, f"{label} (To be confirmed)")

    return deliverables


def build_brief(
    project_name: str | None,
    archetype: ProjectArchetype,
    findings: list[FindingItem],
) -> BriefDocument:
    """Assemble TBC-guarded editable brief and deliverables checklist from verified findings.

    Owner: Track 2 / Track 3 — Parnavo Goswami & Moulick.
    """
    title = _resolve_title(project_name, archetype)
    if not findings:
        return BriefDocument(
            title=title,
            archetype=archetype,
            confirmed_items=[],
            unclear_items=[],
            missing_items=[],
            deliverables=[],
        )

    confirmed_items: list[FindingItem] = []
    unclear_conflicts: list[FindingItem] = []
    unclear_other: list[FindingItem] = []
    missing_items: list[FindingItem] = []

    for item in findings:
        if item.is_conflict:
            safe_item = (
                item.model_copy(update={"status": ScopeStatus.UNCLEAR})
                if item.status != ScopeStatus.UNCLEAR
                else item
            )
            unclear_conflicts.append(safe_item)
        elif item.status == ScopeStatus.CONFIRMED:
            confirmed_items.append(item)
        elif item.status == ScopeStatus.UNCLEAR:
            unclear_other.append(item)
        else:
            missing_items.append(item)

    unclear_items = [*unclear_conflicts, *unclear_other]
    deliverables = _build_deliverables_checklist(
        confirmed_items,
        unclear_items,
        missing_items,
    )

    return BriefDocument(
        title=title,
        archetype=archetype,
        confirmed_items=confirmed_items,
        unclear_items=unclear_items,
        missing_items=missing_items,
        deliverables=deliverables,
    )
