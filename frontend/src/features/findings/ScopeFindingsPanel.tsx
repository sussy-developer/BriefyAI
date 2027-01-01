import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { SCOPE_STATUSES } from "../../types/api";
import type {
  AnalyzeResponse,
  FindingItem,
  ItemUpdateRequest,
  ScopeStatus,
} from "../../types/api";

export type WorkspaceTab = "firewall" | "conflicts" | "brief" | "questions";

type FirewallFilter = "all" | "confirmed" | "unclear" | "missing";

const STATUS_LABELS: Record<ScopeStatus, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
};

interface ScopeFindingsPanelProps {
  analysis: AnalyzeResponse;
  initialDebtScore: number | null;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  activeFindingId: string | null;
  onSelectFinding: (findingId: string | null) => void;
  savingItemId: string | null;
  onUpdateFindingItem: (
    itemId: string,
    payload: ItemUpdateRequest,
  ) => Promise<void>;
  briefTabContent?: ReactNode;
  questionsTabContent?: ReactNode;
}

function statusBadgeStyle(item: FindingItem): string {
  if (item.is_conflict) {
    return "bg-rose-100 text-rose-800 ring-rose-200";
  }
  if (item.status === "confirmed" && item.category === "exclusion") {
    return "bg-slate-200 text-slate-800 ring-slate-300";
  }
  if (item.status === "confirmed") {
    return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  }
  if (item.status === "unclear") {
    return "bg-amber-50 text-amber-800 ring-amber-200";
  }
  return "bg-rose-50 text-rose-700 ring-rose-200";
}

function statusBadgeLabel(item: FindingItem): string {
  if (item.is_conflict) {
    return "Conflict";
  }
  if (item.status === "confirmed" && item.category === "exclusion") {
    return "Excluded";
  }
  return STATUS_LABELS[item.status];
}

export function ScopeFindingsPanel({
  analysis,
  initialDebtScore,
  activeTab,
  onTabChange,
  activeFindingId,
  onSelectFinding,
  savingItemId,
  onUpdateFindingItem,
  briefTabContent,
  questionsTabContent,
}: ScopeFindingsPanelProps) {
  const [filter, setFilter] = useState<FirewallFilter>("all");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [draftSummary, setDraftSummary] = useState<string>("");
  const [draftStatus, setDraftStatus] = useState<ScopeStatus>("confirmed");
  const [editValidationError, setEditValidationError] = useState<string | null>(
    null,
  );

  const { brief, decision_debt: debt } = analysis;
  const healthScore = Math.max(0, 100 - debt.score);
  const debtDelta =
    initialDebtScore !== null ? debt.score - initialDebtScore : 0;

  const conflictItems = useMemo(
    () => brief.unclear_items.filter((item) => item.is_conflict),
    [brief.unclear_items],
  );

  const orderedFindings = useMemo(
    () => [
      ...brief.unclear_items,
      ...brief.missing_items,
      ...brief.confirmed_items,
    ],
    [brief.unclear_items, brief.missing_items, brief.confirmed_items],
  );

  const visibleFindings = useMemo(() => {
    if (filter === "all") {
      return orderedFindings;
    }
    return orderedFindings.filter((item) => item.status === filter);
  }, [orderedFindings, filter]);

  const startEditing = (item: FindingItem) => {
    setEditingItemId(item.id);
    setDraftSummary(item.summary);
    setDraftStatus(item.status);
    setEditValidationError(null);
  };

  const cancelEditing = () => {
    setEditingItemId(null);
    setEditValidationError(null);
  };

  const saveEdit = async (item: FindingItem) => {
    const trimmed = draftSummary.trim();
    if (!trimmed) {
      setEditValidationError("Summary cannot be empty.");
      return;
    }
    const statusChanged = draftStatus !== item.status;
    const summaryChanged = trimmed !== item.summary;
    if (!statusChanged && !summaryChanged) {
      cancelEditing();
      return;
    }

    setEditValidationError(null);
    await onUpdateFindingItem(item.id, {
      status: statusChanged ? draftStatus : undefined,
      summary: summaryChanged ? trimmed : undefined,
    });
    setEditingItemId(null);
  };

  const renderFindingCard = (item: FindingItem, emphasizeConflict = false) => {
    const isSelected = activeFindingId === item.id;
    const isSaving = savingItemId === item.id;
    const isEditing = editingItemId === item.id;

    return (
      <article
        key={item.id}
        className={`rounded-lg border p-3.5 transition ${
          isSelected
            ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
            : emphasizeConflict || item.is_conflict
              ? "border-rose-200 bg-rose-50/30"
              : "border-slate-200 bg-white hover:border-slate-300"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${statusBadgeStyle(item)}`}
            >
              {statusBadgeLabel(item)}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {item.category}
            </span>
            {item.evidence ? (
              <button
                type="button"
                onClick={() => onSelectFinding(isSelected ? null : item.id)}
                className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-100"
              >
                {isSelected ? "Highlighted" : "Locate Quote"} [{item.evidence.start}:
                {item.evidence.end}]
              </button>
            ) : (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                No verbatim quote (Missing)
              </span>
            )}
          </div>

          {!isEditing && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => startEditing(item)}
              className="text-xs font-medium text-slate-600 hover:text-indigo-700 disabled:opacity-50"
            >
              Edit
            </button>
          )}
        </div>

        {isEditing ? (
          <div className="mt-3 space-y-2.5 rounded-md border border-indigo-200 bg-white p-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Summary
              </label>
              <input
                type="text"
                value={draftSummary}
                onChange={(event) => setDraftSummary(event.target.value)}
                maxLength={500}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">
                  Status:
                </span>
                {SCOPE_STATUSES.map((statusOption) => (
                  <button
                    key={statusOption}
                    type="button"
                    onClick={() => setDraftStatus(statusOption)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      draftStatus === statusOption
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {STATUS_LABELS[statusOption]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={isSaving}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    void saveEdit(item);
                  }}
                  className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {isSaving ? "Saving…" : "Save Override"}
                </button>
              </div>
            </div>

            {editValidationError && (
              <p className="text-xs text-rose-600">{editValidationError}</p>
            )}
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm font-medium text-slate-900">
              {item.summary}
            </p>

            {item.evidence && (
              <button
                type="button"
                onClick={() => onSelectFinding(isSelected ? null : item.id)}
                className="mt-1.5 block w-full rounded-md bg-slate-50 px-2.5 py-1.5 text-left font-mono text-xs text-slate-700 ring-1 ring-slate-200/80 transition hover:bg-indigo-50/50 hover:ring-indigo-200"
              >
                &ldquo;{item.evidence.quote}&rdquo;
                {(item.evidence.sender || item.evidence.timestamp) && (
                  <span className="ml-2 font-sans text-[11px] text-slate-500">
                    — {[item.evidence.sender, item.evidence.timestamp].filter(Boolean).join(", ")}
                  </span>
                )}
              </button>
            )}

            {item.risk_reason && (
              <p
                className={`mt-1.5 text-xs ${
                  item.is_conflict ? "font-medium text-rose-700" : "text-slate-600"
                }`}
              >
                {item.risk_reason}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
              {(item.status !== "confirmed" || item.is_conflict) && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    void onUpdateFindingItem(item.id, { status: "confirmed" });
                  }}
                  className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  {isSaving
                    ? "Saving…"
                    : item.is_conflict
                      ? "Confirm This Direction"
                      : "Mark Confirmed"}
                </button>
              )}

              {item.status !== "unclear" && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    void onUpdateFindingItem(item.id, { status: "unclear" });
                  }}
                  className="rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  Mark Unclear
                </button>
              )}

              {item.status !== "missing" && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    void onUpdateFindingItem(item.id, { status: "missing" });
                  }}
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-200 disabled:opacity-50"
                >
                  Mark Missing
                </button>
              )}
            </div>
          </>
        )}
      </article>
    );
  };

  const healthBarColor =
    healthScore >= 80
      ? "bg-emerald-500"
      : healthScore >= 50
        ? "bg-amber-500"
        : "bg-rose-500";

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Decision Debt & Health Summary */}
      <div className="border-b border-slate-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Decision Health &amp; Scope Firewall
            </h2>
            <p className="text-xs text-slate-500">
              Resolve blockers or edit findings below to watch Decision Debt
              recalculate live.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {debtDelta !== 0 && initialDebtScore !== null && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ring-1 ring-inset ${
                  debtDelta < 0
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-amber-50 text-amber-800 ring-amber-200"
                }`}
              >
                Session Debt {initialDebtScore} → {debt.score} (
                {debtDelta > 0 ? `+${debtDelta}` : debtDelta})
              </span>
            )}
            <span className="font-semibold text-slate-800">
              Health {healthScore}/100
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600">
              Debt {debt.score}/100 ({debt.blocker_count}{" "}
              {debt.blocker_count === 1 ? "blocker" : "blockers"})
            </span>
          </div>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${healthBarColor}`}
            style={{ width: `${healthScore}%` }}
          />
        </div>

        {debt.top_risks.length > 0 && (
          <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-200/80">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Top Risks Before Quoting
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
              {debt.top_risks.map((risk) => (
                <li key={risk}>{risk}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Scope audit workspace tabs"
        className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50/70 px-4 pt-2"
      >
        {(
          [
            {
              id: "firewall",
              label: "Scope Firewall",
              count: orderedFindings.length,
            },
            {
              id: "conflicts",
              label: "Conflicts",
              count: conflictItems.length,
            },
            {
              id: "brief",
              label: "Brief & Checklist",
              count: brief.deliverables.length,
            },
            {
              id: "questions",
              label: "Client Questions",
              count: analysis.questions.length,
            },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`-mb-px inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold transition ${
                isActive
                  ? "border-indigo-600 bg-white text-indigo-700"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  tab.id === "conflicts" && tab.count > 0
                    ? "bg-rose-100 text-rose-700"
                    : isActive
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-slate-200/80 text-slate-600"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="p-4">
        {activeTab === "firewall" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${orderedFindings.length})` },
                    {
                      id: "unclear",
                      label: `Unclear / Conflict (${brief.unclear_items.length})`,
                    },
                    {
                      id: "missing",
                      label: `Missing (${brief.missing_items.length})`,
                    },
                    {
                      id: "confirmed",
                      label: `Confirmed (${brief.confirmed_items.length})`,
                    },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                      filter === pill.id
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleFindings.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                No findings in this filter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleFindings.map((item) => renderFindingCard(item))}
              </div>
            )}
          </div>
        )}

        {activeTab === "conflicts" && (
          <div className="space-y-3">
            {conflictItems.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-6 text-center">
                <h3 className="text-sm font-semibold text-emerald-900">
                  No Contradictions Detected
                </h3>
                <p className="mt-1 text-xs text-emerald-700">
                  None of the verified statements in this request contradict
                  each other.
                </p>
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  BriefReady preserves both conflicting statements without
                  picking a winner automatically. Confirm the direction your
                  client agreed to, or click a quote to inspect it in context.
                </p>
                <div className="space-y-2.5">
                  {conflictItems.map((item) => renderFindingCard(item, true))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "brief" &&
          (briefTabContent ?? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {brief.title}
              </h3>
              {brief.deliverables.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No deliverables generated yet.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-800">
                  {brief.deliverables.map((entry) => (
                    <li
                      key={entry}
                      className="rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2"
                    >
                      {entry}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}

        {activeTab === "questions" &&
          (questionsTabContent ?? (
            <div className="space-y-3">
              {analysis.questions.length === 0 ? (
                <p className="text-xs text-emerald-700">
                  No open blocker questions — ready to share the brief and
                  quote.
                </p>
              ) : (
                <ol className="list-decimal space-y-2 pl-5 text-xs text-slate-800">
                  {analysis.questions.map((question) => (
                    <li key={question.id}>
                      <div className="font-medium text-slate-900">
                        {question.prompt}
                      </div>
                      <div className="mt-0.5 text-slate-500">
                        {question.options.join(" · ")}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
      </div>
    </section>
  );
}
