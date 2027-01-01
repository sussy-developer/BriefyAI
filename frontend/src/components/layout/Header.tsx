import type { KeyboardEvent } from "react";

import { PROJECT_ARCHETYPES } from "../../types/api";
import type { DecisionDebtSummary, ProjectArchetype } from "../../types/api";

export type ApiHealthStatus = "checking" | "online" | "offline";

const ARCHETYPE_LABELS: Record<ProjectArchetype, string> = {
  website: "Website",
  ecommerce: "E-commerce",
  app: "Web / Mobile App",
  redesign: "Redesign / Bug Fix",
};

interface HeaderProps {
  view: "hub" | "workspace";
  healthStatus: ApiHealthStatus;
  onRetryHealth: () => void;
  onBackToHub: () => void;
  onNewProject: () => void;
  projectTitle: string;
  onProjectTitleChange: (title: string) => void;
  onProjectTitleCommit: (title: string) => void;
  isSavingTitle: boolean;
  archetypeOverride: ProjectArchetype | null;
  detectedArchetype: ProjectArchetype | null;
  onArchetypeOverrideChange: (archetype: ProjectArchetype | null) => void;
  decisionDebt: DecisionDebtSummary | null;
}

export function Header({
  view,
  healthStatus,
  onRetryHealth,
  onBackToHub,
  onNewProject,
  projectTitle,
  onProjectTitleChange,
  onProjectTitleCommit,
  isSavingTitle,
  archetypeOverride,
  detectedArchetype,
  onArchetypeOverrideChange,
  decisionDebt,
}: HeaderProps) {
  const healthScore =
    decisionDebt !== null ? Math.max(0, 100 - decisionDebt.score) : null;

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
    }
  };

  const statusPillClass =
    healthStatus === "online"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : healthStatus === "offline"
        ? "bg-rose-50 text-rose-700 ring-rose-200"
        : "bg-slate-100 text-slate-600 ring-slate-200";

  const statusDotClass =
    healthStatus === "online"
      ? "bg-emerald-500"
      : healthStatus === "offline"
        ? "bg-rose-500"
        : "bg-slate-400 animate-pulse";

  const statusText =
    healthStatus === "online"
      ? "Local API Online · Private"
      : healthStatus === "offline"
        ? "Backend Offline"
        : "Checking API...";

  const debtPillClass =
    decisionDebt === null
      ? ""
      : decisionDebt.score >= 50
        ? "bg-rose-50 text-rose-700 ring-rose-200"
        : decisionDebt.score >= 20
          ? "bg-amber-50 text-amber-800 ring-amber-200"
          : "bg-emerald-50 text-emerald-700 ring-emerald-200";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackToHub}
            className="flex items-center gap-2 rounded-lg text-left focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-sm">
              BR
            </span>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              BriefReady
            </span>
          </button>

          {view === "workspace" && (
            <>
              <span className="text-slate-300">/</span>
              <button
                type="button"
                onClick={onBackToHub}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                ← Projects
              </button>
              <div className="relative flex min-w-0 items-center">
                <input
                  type="text"
                  aria-label="Project brief title"
                  value={projectTitle}
                  onChange={(event) => onProjectTitleChange(event.target.value)}
                  onBlur={() => onProjectTitleCommit(projectTitle)}
                  onKeyDown={handleTitleKeyDown}
                  placeholder="Untitled Project Brief"
                  maxLength={160}
                  className="w-48 truncate rounded-md border border-transparent bg-slate-50 px-2.5 py-1 text-sm font-medium text-slate-900 transition hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 sm:w-64"
                />
                {isSavingTitle && (
                  <span className="ml-2 text-xs text-slate-400">Saving…</span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {view === "workspace" && (
            <>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <span className="hidden sm:inline">Playbook:</span>
                <select
                  aria-label="Project archetype playbook"
                  value={archetypeOverride ?? "auto"}
                  onChange={(event) => {
                    const value = event.target.value;
                    onArchetypeOverrideChange(
                      value === "auto" ? null : (value as ProjectArchetype),
                    );
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 shadow-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="auto">
                    {detectedArchetype
                      ? `Auto (${ARCHETYPE_LABELS[detectedArchetype]})`
                      : "Auto-detect"}
                  </option>
                  {PROJECT_ARCHETYPES.map((arch) => (
                    <option key={arch} value={arch}>
                      {ARCHETYPE_LABELS[arch]}
                    </option>
                  ))}
                </select>
              </label>

              {decisionDebt !== null && healthScore !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${debtPillClass}`}
                  title={`Decision Debt: ${decisionDebt.score}/100 (${decisionDebt.blocker_count} blockers). Higher health means fewer unresolved blockers.`}
                >
                  <span>Debt {decisionDebt.score}/100</span>
                  <span className="opacity-50">·</span>
                  <span>Health {healthScore}/100</span>
                </div>
              )}
            </>
          )}

          {view === "hub" && (
            <button
              type="button"
              onClick={onNewProject}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1"
            >
              + New Scope Audit
            </button>
          )}

          <button
            type="button"
            onClick={onRetryHealth}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition hover:opacity-85 ${statusPillClass}`}
            title="Click to re-check FastAPI backend health"
          >
            <span className={`h-2 w-2 rounded-full ${statusDotClass}`} />
            <span>{statusText}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
