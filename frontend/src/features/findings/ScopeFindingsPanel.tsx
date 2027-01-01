import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { HealthRing } from "../../components/ui/HealthRing";
import { Flip, MOTION_EASE, gsap, prefersReducedMotion, runMotion } from "../../lib/motion";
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
    return "bg-rose-100 text-rose-950";
  }
  if (item.status === "confirmed" && item.category === "exclusion") {
    return "bg-slate-200 text-[#141418]";
  }
  if (item.status === "confirmed") {
    return "bg-emerald-100 text-emerald-950";
  }
  if (item.status === "unclear") {
    return "bg-amber-100 text-amber-950";
  }
  return "bg-rose-100 text-rose-950";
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

function findingHeaderTint(item: FindingItem, emphasizeConflict: boolean): string {
  if (emphasizeConflict || item.is_conflict) {
    return "bg-gradient-to-br from-[#FFF4F6] to-[#FFE8EC]";
  }
  if (item.status === "confirmed" && item.category === "exclusion") {
    return "bg-gradient-to-br from-[#F4F6FA] to-[#EAEFF6]";
  }
  if (item.status === "confirmed") {
    return "bg-gradient-to-br from-[#EFFBF5] to-[#E3F7ED]";
  }
  if (item.status === "unclear") {
    return "bg-gradient-to-br from-[#FFF9EE] to-[#FEF0D6]";
  }
  return "bg-gradient-to-br from-[#F5F2FF] to-[#ECE7FE]";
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

  const sectionRef = useRef<HTMLElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const tabRefs = useRef<Partial<Record<WorkspaceTab, HTMLButtonElement | null>>>(
    {},
  );
  const tabPanelRef = useRef<HTMLDivElement | null>(null);
  const findingsListRef = useRef<HTMLDivElement | null>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const hasMountedIndicatorRef = useRef<boolean>(false);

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

  // Panel aperture entrance
  useEffect(() => {
    return runMotion(sectionRef.current, () => {
      gsap.fromTo(
        sectionRef.current,
        { clipPath: "inset(0 0 6% 0 round 16px)", y: 12, opacity: 0 },
        {
          clipPath: "inset(0 0 0% 0 round 16px)",
          y: 0,
          opacity: 1,
          duration: 0.4,
          ease: MOTION_EASE.expo,
          clearProps: "clipPath,transform,opacity",
        },
      );
    });
  }, [analysis.project_id]);

  // Sliding underline indicator
  const moveIndicator = useCallback(
    (animate: boolean) => {
      const indicator = tabIndicatorRef.current;
      const activeBtn = tabRefs.current[activeTab];
      if (!indicator || !activeBtn) {
        return;
      }
      const x = activeBtn.offsetLeft;
      const width = activeBtn.offsetWidth;

      if (!animate || prefersReducedMotion()) {
        gsap.set(indicator, { x, width, opacity: 1 });
        return;
      }
      gsap.to(indicator, {
        x,
        width,
        opacity: 1,
        duration: 0.26,
        ease: MOTION_EASE.expo,
        overwrite: "auto",
      });
    },
    [activeTab],
  );

  useEffect(() => {
    const animate = hasMountedIndicatorRef.current;
    hasMountedIndicatorRef.current = true;
    moveIndicator(animate);

    const handleResize = () => moveIndicator(false);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [moveIndicator, orderedFindings.length, conflictItems.length, brief.deliverables.length, analysis.questions.length]);

  // Tab panel transition
  useEffect(() => {
    const panel = tabPanelRef.current;
    if (!panel || prefersReducedMotion()) {
      return;
    }
    const tween = gsap.fromTo(
      panel,
      { y: 8, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.26,
        ease: MOTION_EASE.expo,
        clearProps: "transform,opacity",
      },
    );
    return () => {
      tween.kill();
    };
  }, [activeTab]);

  // GSAP Flip layout transition when filtering findings
  const handleFilterChange = (nextFilter: FirewallFilter) => {
    if (
      nextFilter !== filter &&
      findingsListRef.current &&
      !prefersReducedMotion()
    ) {
      const cards = findingsListRef.current.querySelectorAll("[data-finding-card]");
      if (cards.length > 0) {
        flipStateRef.current = Flip.getState(cards);
      }
    }
    setFilter(nextFilter);
  };

  useLayoutEffect(() => {
    if (!flipStateRef.current || !findingsListRef.current) {
      return;
    }
    const state = flipStateRef.current;
    flipStateRef.current = null;

    if (prefersReducedMotion()) {
      return;
    }

    const cards = findingsListRef.current.querySelectorAll("[data-finding-card]");
    if (cards.length === 0) {
      return;
    }

    Flip.from(state, {
      targets: cards,
      duration: 0.32,
      ease: MOTION_EASE.expo,
      stagger: 0.018,
      onEnter: (elements) =>
        gsap.fromTo(
          elements,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.28,
            stagger: 0.02,
            ease: MOTION_EASE.expo,
            clearProps: "transform,opacity",
          },
        ),
    });
  }, [filter, visibleFindings.length]);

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
        data-finding-card
        data-flip-id={`finding-${item.id}`}
        key={item.id}
        className="finding-card-shell"
      >
        <div
          data-selected={isSelected}
          data-conflict={emphasizeConflict || item.is_conflict}
          className="finding-card-surface"
        >
          {/* Top tinted header block */}
          <div
            className={`rounded-[10px] px-3.5 py-3 ${findingHeaderTint(item, emphasizeConflict)}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`studio-chip ${statusBadgeStyle(item)}`}>
                  {statusBadgeLabel(item)}
                </span>
                <span className="studio-chip bg-white text-[#141418]">
                  • {item.category}
                </span>
                {item.evidence ? (
                  <button
                    type="button"
                    onClick={() => onSelectFinding(isSelected ? null : item.id)}
                    className="studio-btn-trigger"
                  >
                    <span
                      data-variant={isSelected ? "primary" : undefined}
                      data-size="sm"
                      className="studio-btn-surface tabular-nums font-mono"
                    >
                      {isSelected ? "Highlighted" : "Locate Quote"} [{item.evidence.start}:
                      {item.evidence.end}]
                    </span>
                  </button>
                ) : (
                  <span className="studio-chip bg-white text-[#434956]">
                    Missing from source
                  </span>
                )}
              </div>

              {!isEditing && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => startEditing(item)}
                  className="studio-btn-trigger"
                >
                  <span data-size="sm" className="studio-btn-surface">
                    Edit
                  </span>
                </button>
              )}
            </div>

            {!isEditing && (
              <p className="mt-2.5 text-[15px] leading-snug font-semibold tracking-tight text-[#141418]">
                {item.summary}
              </p>
            )}
          </div>

          {/* Lower white detail & action block */}
          <div className="px-3 py-3">
            {isEditing ? (
              <div className="space-y-3 rounded-xl border-2 border-[#141418] bg-[#FAFBFD] p-3.5 shadow-[3px_3px_0_#141418]">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#141418]">
                    Finding summary
                  </label>
                  <input
                    type="text"
                    value={draftSummary}
                    onChange={(event) => setDraftSummary(event.target.value)}
                    maxLength={500}
                    className="studio-field w-full rounded-xl px-3 py-1.5 text-xs text-[#141418]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#434956]">
                      Status:
                    </span>
                    {SCOPE_STATUSES.map((statusOption) => (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() => setDraftStatus(statusOption)}
                        className="studio-pill-trigger"
                      >
                        <span
                          data-active={draftStatus === statusOption}
                          className="studio-pill-surface !px-2.5 !py-1 !text-[11px]"
                        >
                          {STATUS_LABELS[statusOption]}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cancelEditing}
                      disabled={isSaving}
                      className="studio-btn-trigger"
                    >
                      <span data-size="sm" className="studio-btn-surface">
                        Cancel
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        void saveEdit(item);
                      }}
                      className="studio-btn-trigger"
                    >
                      <span
                        data-variant="primary"
                        data-size="sm"
                        className="studio-btn-surface"
                      >
                        {isSaving ? "Saving…" : "Save Override"}
                      </span>
                    </button>
                  </div>
                </div>

                {editValidationError && (
                  <p className="text-xs text-rose-600">{editValidationError}</p>
                )}
              </div>
            ) : (
              <>
                {item.evidence && (
                  <button
                    type="button"
                    onClick={() => onSelectFinding(isSelected ? null : item.id)}
                    className="block w-full rounded-xl border-2 border-[#141418]/20 bg-[#FAFBFD] px-3 py-2 text-left font-mono text-[11.5px] text-[#1E222B] transition-colors hover:border-[#141418] hover:bg-[#F5F2FF]"
                  >
                    &ldquo;{item.evidence.quote}&rdquo;
                    {(item.evidence.sender || item.evidence.timestamp) && (
                      <span className="ml-2 font-sans text-[11px] text-[#6C7382]">
                        — {[item.evidence.sender, item.evidence.timestamp].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </button>
                )}

                {item.risk_reason && (
                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      item.is_conflict
                        ? "font-medium text-rose-700"
                        : "text-[#6C7382]"
                    }`}
                  >
                    {item.risk_reason}
                  </p>
                )}

                <div
                  className={`flex flex-wrap items-center gap-2 ${
                    item.evidence || item.risk_reason
                      ? "mt-3 border-t border-black/[0.06] pt-3"
                      : ""
                  }`}
                >
                  {(item.status !== "confirmed" || item.is_conflict) && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        void onUpdateFindingItem(item.id, { status: "confirmed" });
                      }}
                      className="studio-btn-trigger"
                    >
                      <span
                        data-variant="confirm"
                        data-size="sm"
                        className="studio-btn-surface"
                      >
                        {isSaving
                          ? "Saving…"
                          : item.is_conflict
                            ? "Confirm This Direction"
                            : "Mark Confirmed"}
                      </span>
                    </button>
                  )}

                  {item.status !== "unclear" && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        void onUpdateFindingItem(item.id, { status: "unclear" });
                      }}
                      className="studio-btn-trigger"
                    >
                      <span
                        data-variant="warn"
                        data-size="sm"
                        className="studio-btn-surface"
                      >
                        Mark Unclear
                      </span>
                    </button>
                  )}

                  {item.status !== "missing" && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        void onUpdateFindingItem(item.id, { status: "missing" });
                      }}
                      className="studio-btn-trigger"
                    >
                      <span
                        data-variant="subtle"
                        data-size="sm"
                        className="studio-btn-surface"
                      >
                        Mark Missing
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      ref={sectionRef}
      className="studio-card overflow-hidden rounded-2xl"
    >
      {/* Decision Health & Radial Summary */}
      <div className="border-b-2 border-[#141418]/15 bg-gradient-to-br from-[#F6F4FF] via-[#F3F7FF] to-[#EAF1FF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <HealthRing score={healthScore} size={64} strokeWidth={5.5} />
            <div>
              <h2 className="text-[16px] font-bold tracking-tight text-[#141418]">
                Decision Health &amp; Scope Firewall
              </h2>
              <p className="mt-0.5 text-xs text-[#434956]">
                Resolve blockers or override findings to recalculate Decision
                Debt live.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {debtDelta !== 0 && initialDebtScore !== null && (
              <span
                data-tone={debtDelta < 0 ? "good" : "warn"}
                className="studio-status-pill"
              >
                Debt {initialDebtScore} → {debt.score} (
                {debtDelta > 0 ? `+${debtDelta}` : debtDelta})
              </span>
            )}
            <span
              data-tone={
                debt.score >= 50 ? "danger" : debt.score >= 20 ? "warn" : "good"
              }
              className="studio-status-pill"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-[#141418] ${
                  debt.score >= 50
                    ? "bg-rose-500"
                    : debt.score >= 20
                      ? "bg-amber-400"
                      : "bg-emerald-500"
                }`}
                aria-hidden="true"
              />
              Debt {debt.score}/100 ({debt.blocker_count}{" "}
              {debt.blocker_count === 1 ? "blocker" : "blockers"})
            </span>
          </div>
        </div>

        {debt.top_risks.length > 0 && (
          <div className="mt-4 rounded-xl border-2 border-[#141418] bg-white px-4 py-3 shadow-[3px_3px_0_#e11d48]">
            <div className="text-xs font-bold text-[#141418]">
              Top risks before quoting
            </div>
            <ul className="mt-1.5 space-y-1 text-xs text-[#434956]">
              {debt.top_risks.map((risk) => (
                <li key={risk} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Single-Row Accessible Tabs with GSAP Sliding Underline */}
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Scope audit workspace tabs"
        className="relative flex flex-nowrap gap-1 overflow-x-auto border-b-2 border-[#141418]/15 bg-white px-5"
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
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`workspace-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`studio-tab inline-flex shrink-0 items-center gap-2 px-3.5 py-3 text-[13px] transition-colors ${
                isActive
                  ? "font-semibold text-[#141418]"
                  : "font-medium text-[#6C7382] hover:text-[#141418]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums rounded-full border-[1.5px] border-[#141418] px-2 py-0.5 text-[10.5px] font-bold transition-colors ${
                  tab.id === "conflicts" && tab.count > 0
                    ? "bg-rose-100 text-rose-900"
                    : isActive
                      ? "bg-[#5b43be] text-white"
                      : "bg-[#EFF2F8] text-[#141418]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}

        <span
          ref={tabIndicatorRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[3px] rounded-full bg-[#5b43be] opacity-0"
        />
      </div>

      {/* Tab Panel Body */}
      <div
        ref={tabPanelRef}
        role="tabpanel"
        aria-labelledby={`workspace-tab-${activeTab}`}
        className="p-5"
      >
        {activeTab === "firewall" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 py-0.5 pl-0.5">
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
              ).map((pill) => {
                const active = filter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleFilterChange(pill.id)}
                    className="studio-pill-trigger"
                  >
                    <span
                      data-active={active}
                      className="studio-pill-surface tabular-nums"
                    >
                      {pill.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {visibleFindings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/[0.12] bg-[#FAFBFD] p-8 text-center text-xs text-[#6C7382]">
                No findings match this filter.
              </div>
            ) : (
              <div ref={findingsListRef} className="space-y-4 pt-2 pr-3 pb-3 pl-1.5">
                {visibleFindings.map((item) => renderFindingCard(item))}
              </div>
            )}
          </div>
        )}

        {activeTab === "conflicts" && (
          <div className="space-y-3">
            {conflictItems.length === 0 ? (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-7 text-center">
                <h3 className="text-[15px] font-semibold text-emerald-950">
                  No Contradictions Detected
                </h3>
                <p className="mt-1 text-xs text-emerald-800">
                  None of the verified statements in this request contradict
                  each other.
                </p>
              </div>
            ) : (
              <>
                <p className="text-xs leading-relaxed text-[#434956]">
                  BriefReady preserves both conflicting statements without
                  picking a winner automatically. Confirm the direction your
                  client agreed to, or click a quote to inspect it in context.
                </p>
                <div className="space-y-4 pt-2 pr-3 pb-3 pl-1.5">
                  {conflictItems.map((item) => renderFindingCard(item, true))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "brief" &&
          (briefTabContent ?? (
            <div className="space-y-3">
              <h3 className="font-display text-lg font-medium text-[#141418]">
                {brief.title}
              </h3>
              {brief.deliverables.length === 0 ? (
                <p className="text-xs text-[#6C7382]">
                  No deliverables generated yet.
                </p>
              ) : (
                <ul className="space-y-2 text-xs text-[#141418]">
                  {brief.deliverables.map((entry) => (
                    <li
                      key={entry}
                      className="rounded-xl border border-black/[0.07] bg-[#FAFBFD] px-3.5 py-2.5"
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
                <ol className="list-decimal space-y-2 pl-5 text-xs text-[#141418]">
                  {analysis.questions.map((question) => (
                    <li key={question.id}>
                      <div className="font-medium text-[#141418]">
                        {question.prompt}
                      </div>
                      <div className="mt-0.5 text-[#6C7382]">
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
