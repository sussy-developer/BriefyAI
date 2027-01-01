import {
  ChevronLeft,
  Home,
  Menu,
  PanelLeftOpen,
  Plus,
  Printer,
  Search,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion } from "../../lib/motion";
import { PROJECT_ARCHETYPES } from "../../types/api";
import type { DecisionDebtSummary, ProjectArchetype } from "../../types/api";
import { DotArrowButton } from "../ui/DotArrowButton";

export type ApiHealthStatus = "checking" | "online" | "offline";

const ARCHETYPE_LABELS: Record<ProjectArchetype, string> = {
  website: "Website",
  ecommerce: "E-commerce",
  app: "Web / Mobile App",
  redesign: "Redesign / Bug Fix",
};

interface HeaderProps {
  view: "hub" | "workspace";
  onBackToLanding?: () => void;
  onBackToHub: () => void;
  onNewProject: () => void;
  onOpenMobileMenu: () => void;
  desktopSidebarHidden: boolean;
  onShowDesktopSidebar: () => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  projectTitle: string;
  onProjectTitleChange: (title: string) => void;
  onProjectTitleCommit: (title: string) => void;
  isSavingTitle: boolean;
  archetypeOverride: ProjectArchetype | null;
  detectedArchetype: ProjectArchetype | null;
  onArchetypeOverrideChange: (archetype: ProjectArchetype | null) => void;
  decisionDebt: DecisionDebtSummary | null;
  healthStatus?: ApiHealthStatus;
  onPrintBrief?: () => void;
}

export function Header({
  view,
  onBackToLanding,
  onBackToHub,
  onNewProject,
  onOpenMobileMenu,
  desktopSidebarHidden,
  onShowDesktopSidebar,
  searchQuery,
  onSearchQueryChange,
  projectTitle,
  onProjectTitleChange,
  onProjectTitleCommit,
  isSavingTitle,
  archetypeOverride,
  detectedArchetype,
  onArchetypeOverrideChange,
  decisionDebt,
  healthStatus,
  onPrintBrief,
}: HeaderProps) {
  const showSidebarBtnRef = useRef<HTMLButtonElement | null>(null);

  const healthScore =
    decisionDebt !== null ? Math.max(0, 100 - decisionDebt.score) : null;

  useEffect(() => {
    if (!desktopSidebarHidden || !showSidebarBtnRef.current || prefersReducedMotion()) {
      return;
    }
    const tween = gsap.fromTo(
      showSidebarBtnRef.current,
      { opacity: 0, x: -10 },
      {
        opacity: 1,
        x: 0,
        duration: 0.28,
        ease: MOTION_EASE.expo,
        clearProps: "transform,opacity",
      },
    );
    return () => {
      tween.kill();
    };
  }, [desktopSidebarHidden]);

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
    }
  };

  const debtTone: "danger" | "warn" | "good" | undefined =
    decisionDebt === null
      ? undefined
      : decisionDebt.score >= 50
        ? "danger"
        : decisionDebt.score >= 20
          ? "warn"
          : "good";

  const debtDotClass =
    decisionDebt === null
      ? "bg-slate-400"
      : decisionDebt.score >= 50
        ? "bg-rose-500"
        : decisionDebt.score >= 20
          ? "bg-amber-400"
          : "bg-emerald-500";

  return (
    <header className="no-print sticky top-0 z-30 border-b-2 border-[#141418]/15 bg-[#F5F7FB]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="studio-btn-trigger lg:hidden"
          >
            <span className="studio-btn-surface h-9 w-9 !p-0">
              <Menu className="h-4 w-4" />
            </span>
          </button>

          {desktopSidebarHidden && (
            <button
              ref={showSidebarBtnRef}
              type="button"
              onClick={onShowDesktopSidebar}
              aria-label="Show side panel"
              title="Show side panel"
              className="studio-btn-trigger hidden lg:inline-block"
            >
              <span className="studio-btn-surface">
                <PanelLeftOpen className="h-4 w-4" />
                <span>Sidebar</span>
              </span>
            </button>
          )}

          {view === "hub" ? (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {onBackToLanding && (
                <button
                  type="button"
                  onClick={onBackToLanding}
                  aria-label="Back to landing page"
                  className="studio-btn-trigger shrink-0"
                >
                  <span className="studio-btn-surface">
                    <Home className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Home</span>
                  </span>
                </button>
              )}
              <div className="relative w-full max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 h-4 w-4 -translate-y-1/2 text-[#141418]" />
                <input
                  type="search"
                  aria-label="Search saved projects"
                  value={searchQuery}
                  onChange={(event) => onSearchQueryChange(event.target.value)}
                  placeholder="Search saved briefs by title or playbook…"
                  className="studio-search-input w-full rounded-full py-2 pr-4 pl-10 text-[13px] font-medium text-[#141418] placeholder:font-normal placeholder:text-[#6C7382]"
                />
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={onBackToHub}
                className="studio-btn-trigger shrink-0"
              >
                <span className="studio-btn-surface">
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Briefs</span>
                </span>
              </button>

              <div className="relative flex min-w-0 flex-1 items-center">
                <input
                  type="text"
                  aria-label="Project brief title"
                  value={projectTitle}
                  onChange={(event) => onProjectTitleChange(event.target.value)}
                  onBlur={() => onProjectTitleCommit(projectTitle)}
                  onKeyDown={handleTitleKeyDown}
                  placeholder="Untitled Project Brief"
                  maxLength={160}
                  className="w-full max-w-sm truncate rounded-xl border-2 border-transparent bg-transparent px-2.5 py-1.5 text-sm font-bold text-[#141418] transition hover:border-[#141418] hover:bg-white focus:border-[#141418] focus:bg-white focus:shadow-[3px_3px_0_#4c8bf5,6px_6px_0_#6e56cf] focus:outline-none"
                />
                {isSavingTitle && (
                  <span className="ml-2 shrink-0 text-xs text-[#6C7382]">
                    Saving…
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {view === "workspace" && (
            <>
              <select
                name="project_archetype"
                aria-label="Project archetype playbook"
                value={archetypeOverride ?? "auto"}
                onChange={(event) => {
                  const value = event.target.value;
                  onArchetypeOverrideChange(
                    value === "auto" ? null : (value as ProjectArchetype),
                  );
                }}
                className="studio-select"
              >
                <option value="auto">
                  {detectedArchetype
                    ? `Playbook: Auto (${ARCHETYPE_LABELS[detectedArchetype]})`
                    : "Playbook: Auto-detect"}
                </option>
                {PROJECT_ARCHETYPES.map((arch) => (
                  <option key={arch} value={arch}>
                    Playbook: {ARCHETYPE_LABELS[arch]}
                  </option>
                ))}
              </select>

              {healthStatus && (
                <div
                  className="studio-status-pill hidden sm:inline-flex"
                  title={
                    healthStatus === "online"
                      ? "Backend API is online and responding"
                      : healthStatus === "offline"
                        ? "Backend API is unreachable"
                        : "Checking backend API status..."
                  }
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full border border-[#141418] ${
                      healthStatus === "online"
                        ? "bg-emerald-500"
                        : healthStatus === "offline"
                          ? "bg-rose-500"
                          : "bg-amber-400 animate-pulse"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {healthStatus === "online"
                      ? "API Online"
                      : healthStatus === "offline"
                        ? "API Offline"
                        : "Checking API"}
                  </span>
                </div>
              )}

              {decisionDebt !== null && healthScore !== null && (
                <div
                  data-tone={debtTone}
                  className="studio-status-pill"
                  title={`Decision Debt: ${decisionDebt.score}/100 (${decisionDebt.blocker_count} blockers). Higher health means fewer unresolved blockers.`}
                >
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-[#141418] ${debtDotClass}`}
                    aria-hidden="true"
                  />
                  <span>Health {healthScore}%</span>
                  <span className="text-[#141418]/45">/</span>
                  <span>Debt {decisionDebt.score}</span>
                </div>
              )}

              {onPrintBrief && decisionDebt !== null && (
                <button
                  type="button"
                  onClick={onPrintBrief}
                  aria-label="Print brief as PDF"
                  className="studio-btn-trigger"
                >
                  <span className="studio-btn-surface">
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden md:inline">Print PDF</span>
                  </span>
                </button>
              )}
            </>
          )}

          {view === "hub" ? (
            <DotArrowButton label="New Scope Audit" onClick={onNewProject} />
          ) : (
            <button
              type="button"
              onClick={onNewProject}
              className="studio-btn-trigger"
            >
              <span className="studio-btn-surface">
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Audit</span>
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
