import { useCallback, useEffect, useMemo, useState } from "react";

import { Header } from "./components/layout/Header";
import type { ApiHealthStatus } from "./components/layout/Header";
import { BriefEditorPanel } from "./features/brief/BriefEditorPanel";
import { OutreachComposer } from "./features/brief/OutreachComposer";
import { SourceEvidenceViewer } from "./features/evidence/SourceEvidenceViewer";
import { ScopeFindingsPanel } from "./features/findings/ScopeFindingsPanel";
import type { WorkspaceTab } from "./features/findings/ScopeFindingsPanel";
import { RequestInputPanel } from "./features/ingest/RequestInputPanel";
import {
  ApiError,
  analyzeProject,
  exportBrief,
  getHealth,
  getProject,
  listProjects,
  updateBrief,
  updateFindingItem,
} from "./lib/briefApi";
import { PROJECT_ARCHETYPES } from "./types/api";
import type {
  AnalyzeResponse,
  BriefUpdateRequest,
  ExportFormat,
  ItemUpdateRequest,
  OutreachTone,
  ProjectArchetype,
  ProjectSummary,
} from "./types/api";

const ARCHETYPE_LABELS: Record<ProjectArchetype, string> = {
  website: "Website",
  ecommerce: "E-commerce",
  app: "App",
  redesign: "Redesign",
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function formatError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function debtBadgeTone(score: number): string {
  if (score >= 50) {
    return "bg-rose-50 text-rose-700 ring-rose-200";
  }
  if (score >= 20) {
    return "bg-amber-50 text-amber-800 ring-amber-200";
  }
  return "bg-emerald-50 text-emerald-700 ring-emerald-200";
}

async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!copied) {
    throw new Error("Clipboard copy was blocked by the browser.");
  }
}

function triggerFileDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [view, setView] = useState<"hub" | "workspace">("hub");
  const [healthStatus, setHealthStatus] = useState<ApiHealthStatus>("checking");

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState<boolean>(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [archetypeFilter, setArchetypeFilter] = useState<
    "all" | ProjectArchetype
  >("all");

  const [activeAnalysis, setActiveAnalysis] = useState<AnalyzeResponse | null>(
    null,
  );
  const [initialDebtScore, setInitialDebtScore] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("firewall");
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [selectedTone, setSelectedTone] = useState<OutreachTone>("whatsapp");

  const [rawText, setRawText] = useState<string>("");
  const [projectTitle, setProjectTitle] = useState<string>("");
  const [archetypeOverride, setArchetypeOverride] =
    useState<ProjectArchetype | null>(null);
  const [voiceNoteMode, setVoiceNoteMode] = useState<boolean>(false);
  const [hinglishPackEnabled, setHinglishPackEnabled] = useState<boolean>(true);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isLoadingProject, setIsLoadingProject] = useState<boolean>(false);
  const [isSavingTitle, setIsSavingTitle] = useState<boolean>(false);
  const [isSavingBrief, setIsSavingBrief] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshHealth = useCallback(async (signal?: AbortSignal) => {
    setHealthStatus("checking");
    try {
      await getHealth(signal);
      setHealthStatus("online");
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }
      setHealthStatus("offline");
    }
  }, []);

  const refreshProjects = useCallback(async (signal?: AbortSignal) => {
    setIsLoadingProjects(true);
    setProjectsError(null);
    try {
      const data = await listProjects(signal);
      setProjects(data);
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }
      setProjectsError(
        formatError(error, "Could not load saved projects from the backend."),
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoadingProjects(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshHealth(controller.signal);
    void refreshProjects(controller.signal);
    return () => controller.abort();
  }, [refreshHealth, refreshProjects]);

  const filteredProjects = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return projects.filter((proj) => {
      if (archetypeFilter !== "all" && proj.archetype !== archetypeFilter) {
        return false;
      }
      if (!needle) {
        return true;
      }
      const titleMatch = (proj.name ?? "").toLowerCase().includes(needle);
      const clientMatch = (proj.client_name ?? "")
        .toLowerCase()
        .includes(needle);
      const archMatch = proj.archetype.toLowerCase().includes(needle);
      return titleMatch || clientMatch || archMatch;
    });
  }, [projects, searchQuery, archetypeFilter]);

  const anchoredFindings = useMemo(() => {
    if (!activeAnalysis) {
      return [];
    }
    return [
      ...activeAnalysis.brief.unclear_items,
      ...activeAnalysis.brief.confirmed_items,
    ];
  }, [activeAnalysis]);

  const handleOpenNewProject = () => {
    setActiveAnalysis(null);
    setInitialDebtScore(null);
    setActiveTab("firewall");
    setActiveFindingId(null);
    setRawText("");
    setProjectTitle("");
    setArchetypeOverride(null);
    setVoiceNoteMode(false);
    setHinglishPackEnabled(true);
    setWorkspaceError(null);
    setView("workspace");
  };

  const handleOpenProject = async (summary: ProjectSummary) => {
    setView("workspace");
    setIsLoadingProject(true);
    setWorkspaceError(null);
    setActiveFindingId(null);
    setActiveTab("firewall");
    setArchetypeOverride(null);
    try {
      const loaded = await getProject(summary.id);
      setActiveAnalysis(loaded);
      setInitialDebtScore(loaded.decision_debt.score);
      setRawText(loaded.raw_text);
      setProjectTitle(loaded.brief.title);
    } catch (error) {
      setWorkspaceError(
        formatError(error, "Could not load the selected project brief."),
      );
    } finally {
      setIsLoadingProject(false);
    }
  };

  const handleAnalyze = async () => {
    if (!rawText.trim()) {
      setWorkspaceError("Paste a client request before running analysis.");
      return;
    }

    setIsAnalyzing(true);
    setWorkspaceError(null);
    setActiveFindingId(null);

    try {
      const result = await analyzeProject({
        raw_text: rawText,
        project_name: projectTitle.trim() || null,
        archetype_override: archetypeOverride,
        voice_note_mode: voiceNoteMode,
        hinglish_pack_enabled: hinglishPackEnabled,
      });
      setActiveAnalysis(result);
      setInitialDebtScore(result.decision_debt.score);
      setActiveTab("firewall");
      setRawText(result.raw_text);
      setProjectTitle(result.brief.title);
      setHealthStatus("online");
      showToast(
        `Analyzed brief — Decision Debt ${result.decision_debt.score}/100`,
      );
      void refreshProjects();
    } catch (error) {
      setWorkspaceError(
        formatError(error, "Analysis failed. Verify the backend is running."),
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTitleCommit = async (nextTitle: string) => {
    if (!activeAnalysis) {
      return;
    }
    const trimmed = nextTitle.trim();
    if (!trimmed) {
      setProjectTitle(activeAnalysis.brief.title);
      return;
    }
    if (trimmed === activeAnalysis.brief.title) {
      return;
    }

    setIsSavingTitle(true);
    try {
      const updated = await updateBrief(activeAnalysis.project_id, {
        title: trimmed,
      });
      setActiveAnalysis(updated);
      setProjectTitle(updated.brief.title);
      setProjects((prev) =>
        prev.map((item) =>
          item.id === updated.project_id
            ? { ...item, name: updated.brief.title }
            : item,
        ),
      );
      showToast("Brief title saved.");
    } catch (error) {
      setProjectTitle(activeAnalysis.brief.title);
      setWorkspaceError(
        formatError(error, "Could not save the updated brief title."),
      );
    } finally {
      setIsSavingTitle(false);
    }
  };

  const handleSaveBrief = async (payload: BriefUpdateRequest) => {
    if (!activeAnalysis) {
      return;
    }
    setIsSavingBrief(true);
    setWorkspaceError(null);
    try {
      const updated = await updateBrief(activeAnalysis.project_id, payload);
      setActiveAnalysis(updated);
      setProjectTitle(updated.brief.title);
      setProjects((prev) =>
        prev.map((proj) =>
          proj.id === updated.project_id
            ? { ...proj, name: updated.brief.title }
            : proj,
        ),
      );
      showToast("Brief changes saved.");
    } catch (error) {
      setWorkspaceError(
        formatError(error, "Could not save brief edits to SQLite."),
      );
    } finally {
      setIsSavingBrief(false);
    }
  };

  const handleExportBrief = async (
    format: ExportFormat,
    tone: OutreachTone,
    action: "copy" | "download",
  ) => {
    if (!activeAnalysis) {
      return;
    }
    setIsExporting(true);
    setWorkspaceError(null);
    try {
      const exported = await exportBrief(activeAnalysis.project_id, {
        format,
        tone,
      });
      if (action === "copy") {
        await copyTextToClipboard(exported.content);
        showToast(`Copied ${exported.filename} to clipboard.`);
      } else {
        triggerFileDownload(exported.filename, exported.content);
        showToast(`Downloaded ${exported.filename}.`);
      }
    } catch (error) {
      setWorkspaceError(formatError(error, "Could not export brief."));
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyOutreach = async (text: string, toneLabel: string) => {
    try {
      await copyTextToClipboard(text);
      showToast(`Copied ${toneLabel} outreach message.`);
    } catch (error) {
      setWorkspaceError(
        formatError(error, "Could not copy message to clipboard."),
      );
    }
  };

  const handleUpdateFindingItem = async (
    itemId: string,
    payload: ItemUpdateRequest,
  ) => {
    if (!activeAnalysis) {
      return;
    }
    const prevScore = activeAnalysis.decision_debt.score;
    setSavingItemId(itemId);
    setWorkspaceError(null);
    try {
      const updated = await updateFindingItem(
        activeAnalysis.project_id,
        itemId,
        payload,
      );
      setActiveAnalysis(updated);
      setProjects((prev) =>
        prev.map((proj) =>
          proj.id === updated.project_id
            ? { ...proj, decision_debt_score: updated.decision_debt.score }
            : proj,
        ),
      );
      const nextScore = updated.decision_debt.score;
      if (nextScore !== prevScore) {
        showToast(`Finding updated — Decision Debt ${prevScore} → ${nextScore}`);
      } else {
        showToast("Finding updated.");
      }
    } catch (error) {
      setWorkspaceError(
        formatError(error, "Could not save the finding override."),
      );
    } finally {
      setSavingItemId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        view={view}
        healthStatus={healthStatus}
        onRetryHealth={() => {
          void refreshHealth();
          void refreshProjects();
        }}
        onBackToHub={() => {
          setView("hub");
          void refreshProjects();
        }}
        onNewProject={handleOpenNewProject}
        projectTitle={projectTitle}
        onProjectTitleChange={setProjectTitle}
        onProjectTitleCommit={(title) => {
          void handleTitleCommit(title);
        }}
        isSavingTitle={isSavingTitle}
        archetypeOverride={archetypeOverride}
        detectedArchetype={activeAnalysis?.archetype ?? null}
        onArchetypeOverrideChange={setArchetypeOverride}
        decisionDebt={activeAnalysis?.decision_debt ?? null}
      />

      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      {view === "hub" ? (
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Project Scope Hub
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Turn messy client messages into quote-verified briefs,
                deliverables checklists, and low-friction clarification
                questions.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenNewProject}
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              + Analyze New Request
            </button>
          </div>

          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              aria-label="Search saved projects"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search saved briefs by title or archetype..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 sm:max-w-sm"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", ...PROJECT_ARCHETYPES] as const).map((option) => {
                const active = archetypeFilter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setArchetypeFilter(option)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {option === "all" ? "All" : ARCHETYPE_LABELS[option]}
                  </button>
                );
              })}
            </div>
          </div>

          {projectsError && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <span>{projectsError}</span>
              <button
                type="button"
                onClick={() => {
                  void refreshHealth();
                  void refreshProjects();
                }}
                className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          )}

          {isLoadingProjects ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="h-4 w-2/3 rounded bg-slate-200" />
                  <div className="mt-3 h-3 w-1/3 rounded bg-slate-100" />
                  <div className="mt-8 h-6 w-1/2 rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                {projects.length === 0
                  ? "No analyzed projects yet"
                  : "No matching projects"}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                {projects.length === 0
                  ? "Paste a messy WhatsApp chat, email, or voice-note transcript to run BriefReady's Quote-or-Block audit."
                  : "Try clearing your search or switching the archetype filter."}
              </p>
              <button
                type="button"
                onClick={handleOpenNewProject}
                className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Start First Scope Audit
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((proj) => {
                const health = Math.max(0, 100 - proj.decision_debt_score);
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      void handleOpenProject(proj);
                    }}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-indigo-300 hover:shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                          {proj.name || "Untitled Project Brief"}
                        </h3>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {ARCHETYPE_LABELS[proj.archetype]}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        Saved {formatTimestamp(proj.created_at)}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${debtBadgeTone(proj.decision_debt_score)}`}
                      >
                        Debt {proj.decision_debt_score}/100 · Health {health}
                      </span>
                      <span className="text-xs font-medium text-indigo-600 transition group-hover:translate-x-0.5">
                        Open →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      ) : (
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              {activeAnalysis && (
                <SourceEvidenceViewer
                  rawText={activeAnalysis.raw_text}
                  findings={anchoredFindings}
                  activeFindingId={activeFindingId}
                  onSelectFinding={setActiveFindingId}
                />
              )}

              <RequestInputPanel
                rawText={rawText}
                onRawTextChange={(nextText) => {
                  setRawText(nextText);
                  setWorkspaceError(null);
                }}
                voiceNoteMode={voiceNoteMode}
                onVoiceNoteModeChange={setVoiceNoteMode}
                hinglishPackEnabled={hinglishPackEnabled}
                onHinglishPackEnabledChange={setHinglishPackEnabled}
                onApplyPreset={(preset) => {
                  setProjectTitle(preset.projectName);
                  setRawText(preset.rawText);
                  setVoiceNoteMode(preset.voiceNoteMode);
                  setHinglishPackEnabled(preset.hinglishPackEnabled);
                  setArchetypeOverride(null);
                  setActiveFindingId(null);
                  setWorkspaceError(null);
                }}
                onAnalyze={() => {
                  void handleAnalyze();
                }}
                isAnalyzing={isAnalyzing}
                activeSpan={null}
                onClearActiveSpan={() => setActiveFindingId(null)}
                hasAnalysis={activeAnalysis !== null}
                errorMessage={workspaceError}
              />
            </div>

            <div className="lg:col-span-7">
              {isLoadingProject ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Loading saved brief from SQLite…
                </div>
              ) : activeAnalysis === null ? (
                <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
                  <h2 className="text-base font-semibold text-slate-900">
                    Ready to Audit Client Scope
                  </h2>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                    Paste a client request on the left (or click a sample
                    preset) and press <strong>Analyze Request</strong>. Every
                    confirmed or unclear finding will link directly back to its
                    exact verbatim quote.
                  </p>
                </section>
              ) : (
                <ScopeFindingsPanel
                  analysis={activeAnalysis}
                  initialDebtScore={initialDebtScore}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  activeFindingId={activeFindingId}
                  onSelectFinding={setActiveFindingId}
                  savingItemId={savingItemId}
                  onUpdateFindingItem={handleUpdateFindingItem}
                  briefTabContent={
                    <BriefEditorPanel
                      analysis={activeAnalysis}
                      selectedTone={selectedTone}
                      onToneChange={setSelectedTone}
                      isSavingBrief={isSavingBrief}
                      onSaveBrief={handleSaveBrief}
                      isExporting={isExporting}
                      onExportBrief={handleExportBrief}
                    />
                  }
                  questionsTabContent={
                    <OutreachComposer
                      questions={activeAnalysis.questions}
                      outreachByTone={activeAnalysis.outreach_by_tone}
                      selectedTone={selectedTone}
                      onToneChange={setSelectedTone}
                      onCopyOutreach={handleCopyOutreach}
                    />
                  }
                />
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
