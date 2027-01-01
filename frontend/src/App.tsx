import { ArrowRight, FolderOpen } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { Header } from "./components/layout/Header";
import type { ApiHealthStatus } from "./components/layout/Header";
import { Sidebar } from "./components/layout/Sidebar";
import { CustomCursor } from "./components/ui/CustomCursor";
import { DotArrowButton } from "./components/ui/DotArrowButton";
import { HealthRing } from "./components/ui/HealthRing";
import { PageTransitionCurtain } from "./components/ui/PageTransitionCurtain";
import type { PageTransitionPayload } from "./components/ui/PageTransitionCurtain";
import { PrismVisual } from "./components/ui/PrismVisual";
import { ResizeHandle } from "./components/ui/ResizeHandle";
import { BriefEditorPanel } from "./features/brief/BriefEditorPanel";
import { OutreachComposer } from "./features/brief/OutreachComposer";
import { PrintableBriefSheet } from "./features/brief/PrintableBriefSheet";
import { SourceEvidenceViewer } from "./features/evidence/SourceEvidenceViewer";
import { ScopeFindingsPanel } from "./features/findings/ScopeFindingsPanel";
import type { WorkspaceTab } from "./features/findings/ScopeFindingsPanel";
import { RequestInputPanel } from "./features/ingest/RequestInputPanel";
import { LandingPage } from "./features/landing/LandingPage";
import {
  ApiError,
  analyzeProject,
  exportBrief,
  getHealth,
  getProject,
  listProjects,
  transcribeAudio,
  updateBrief,
  updateFindingItem,
} from "./lib/briefApi";
import { Flip, MOTION_EASE, gsap, prefersReducedMotion, runMotion } from "./lib/motion";
import { useSmoothWheelScroll } from "./lib/useSmoothWheelScroll";
import { PROJECT_ARCHETYPES } from "./types/api";
import type {
  AnalyzeResponse,
  AudioTranscriptionResponse,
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

const ARCHETYPE_BADGE_TONE: Record<ProjectArchetype, string> = {
  website: "bg-[#dce8ff] text-[#141418]",
  ecommerce: "bg-[#EAE4FF] text-[#3F2B96]",
  app: "bg-amber-100 text-amber-950",
  redesign: "bg-emerald-100 text-emerald-950",
};

const ARCHETYPE_PREVIEW_BG: Record<ProjectArchetype, string> = {
  website: "bg-gradient-to-br from-[#F2F7FF] to-[#E6EFFD]",
  ecommerce: "bg-gradient-to-br from-[#F5F2FF] to-[#EAE5FE]",
  app: "bg-gradient-to-br from-[#FFF9EE] to-[#FCEFDC]",
  redesign: "bg-gradient-to-br from-[#EFFBF5] to-[#E2F6EC]",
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
    return "bg-rose-100 text-rose-950";
  }
  if (score >= 20) {
    return "bg-amber-100 text-amber-950";
  }
  return "bg-emerald-100 text-emerald-950";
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

const DEFAULT_SIDEBAR_WIDTH = 240;
const MIN_SIDEBAR_WIDTH = 190;
const MAX_SIDEBAR_WIDTH = 380;

const DEFAULT_WORKSPACE_SPLIT = 42;
const MIN_WORKSPACE_SPLIT = 28;
const MAX_WORKSPACE_SPLIT = 66;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readStoredNumber(
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return clampNumber(parsed, min, max);
  } catch {
    return fallback;
  }
}

type StudioRoute =
  | { view: "landing" }
  | { view: "hub" }
  | { view: "workspace"; projectId: string | null };

function parseStudioHash(hash: string): StudioRoute {
  const normalized = hash.trim();
  if (normalized === "#/studio" || normalized === "#/studio/") {
    return { view: "hub" };
  }
  if (normalized === "#/studio/new" || normalized === "#/studio/new/") {
    return { view: "workspace", projectId: null };
  }
  if (normalized.startsWith("#/studio/projects/")) {
    const rawId = normalized.slice("#/studio/projects/".length).split("?")[0];
    try {
      const decoded = decodeURIComponent(rawId).trim();
      if (decoded) {
        return { view: "workspace", projectId: decoded };
      }
    } catch {
      return { view: "hub" };
    }
    return { view: "hub" };
  }
  return { view: "landing" };
}

function buildStudioHash(route: StudioRoute): string {
  if (route.view === "hub") {
    return "#/studio";
  }
  if (route.view === "workspace") {
    return route.projectId
      ? `#/studio/projects/${encodeURIComponent(route.projectId)}`
      : "#/studio/new";
  }
  return "#/";
}

function routesEqual(a: StudioRoute, b: StudioRoute): boolean {
  if (a.view !== b.view) {
    return false;
  }
  if (a.view === "workspace" && b.view === "workspace") {
    return a.projectId === b.projectId;
  }
  return true;
}

export default function App() {
  const [route, setRoute] = useState<StudioRoute>(() =>
    typeof window === "undefined"
      ? { view: "landing" }
      : parseStudioHash(window.location.hash),
  );
  const view = route.view;
  const [desktopSidebarHidden, setDesktopSidebarHidden] =
    useState<boolean>(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    readStoredNumber(
      "briefready.sidebarWidth",
      DEFAULT_SIDEBAR_WIDTH,
      MIN_SIDEBAR_WIDTH,
      MAX_SIDEBAR_WIDTH,
    ),
  );
  const [isResizingSidebar, setIsResizingSidebar] = useState<boolean>(false);
  const [workspaceLeftRatio, setWorkspaceLeftRatio] = useState<number>(() =>
    readStoredNumber(
      "briefready.workspaceLeftRatio",
      DEFAULT_WORKSPACE_SPLIT,
      MIN_WORKSPACE_SPLIT,
      MAX_WORKSPACE_SPLIT,
    ),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [healthStatus, setHealthStatus] = useState<ApiHealthStatus>("checking");
  const { scrollToY } = useSmoothWheelScroll(true);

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
  const [isTranscribingAudio, setIsTranscribingAudio] =
    useState<boolean>(false);
  const [audioMeta, setAudioMeta] = useState<AudioTranscriptionResponse | null>(
    null,
  );
  const [isLoadingProject, setIsLoadingProject] = useState<boolean>(false);
  const [isSavingTitle, setIsSavingTitle] = useState<boolean>(false);
  const [isSavingBrief, setIsSavingBrief] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pageTransition, setPageTransition] =
    useState<PageTransitionPayload | null>(null);

  const transitionIdRef = useRef<number>(0);
  const hubMainRef = useRef<HTMLElement | null>(null);
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const projectGridRef = useRef<HTMLDivElement | null>(null);
  const gridFlipStateRef = useRef<Flip.FlipState | null>(null);
  const hasPlayedInitialGridRef = useRef<boolean>(false);
  const workspaceMainRef = useRef<HTMLElement | null>(null);
  const workspaceSplitRef = useRef<HTMLDivElement | null>(null);
  const toastRef = useRef<HTMLDivElement | null>(null);
  const justCreatedIdRef = useRef<string | null>(null);

  const navigateRoute = useCallback(
    (next: StudioRoute, { replace = false }: { replace?: boolean } = {}) => {
      setRoute(next);
      if (typeof window !== "undefined") {
        const targetHash = buildStudioHash(next);
        if (window.location.hash !== targetHash) {
          if (replace) {
            window.history.replaceState(null, "", targetHash);
          } else {
            window.history.pushState(null, "", targetHash);
          }
        }
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    },
    [],
  );

  useEffect(() => {
    const syncFromLocation = () => {
      const next = parseStudioHash(window.location.hash);
      setRoute((prev) => (routesEqual(prev, next) ? prev : next));
    };
    window.addEventListener("popstate", syncFromLocation);
    window.addEventListener("hashchange", syncFromLocation);
    return () => {
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("hashchange", syncFromLocation);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("briefready.sidebarWidth", String(Math.round(sidebarWidth)));
    } catch {
      // ignore storage errors
    }
  }, [sidebarWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "briefready.workspaceLeftRatio",
        String(Math.round(workspaceLeftRatio * 10) / 10),
      );
    } catch {
      // ignore storage errors
    }
  }, [workspaceLeftRatio]);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    if (toastRef.current && !prefersReducedMotion()) {
      gsap.fromTo(
        toastRef.current,
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.24,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      );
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

  const hubStats = useMemo(() => {
    if (projects.length === 0) {
      return { total: 0, avgHealth: 100, readyToQuote: 0, needsReview: 0 };
    }
    const healthSum = projects.reduce(
      (sum, proj) => sum + Math.max(0, 100 - proj.decision_debt_score),
      0,
    );
    const readyToQuote = projects.filter(
      (proj) => proj.decision_debt_score < 20,
    ).length;
    return {
      total: projects.length,
      avgHealth: Math.round(healthSum / projects.length),
      readyToQuote,
      needsReview: projects.length - readyToQuote,
    };
  }, [projects]);

  const anchoredFindings = useMemo(() => {
    if (!activeAnalysis) {
      return [];
    }
    return [
      ...activeAnalysis.brief.unclear_items,
      ...activeAnalysis.brief.confirmed_items,
    ];
  }, [activeAnalysis]);

  const captureGridFlip = useCallback(() => {
    if (
      view !== "hub" ||
      !projectGridRef.current ||
      prefersReducedMotion()
    ) {
      return;
    }
    const cards = projectGridRef.current.querySelectorAll("[data-project-card]");
    if (cards.length > 0) {
      gridFlipStateRef.current = Flip.getState(cards);
    }
  }, [view]);

  const handleArchetypeFilterChange = useCallback(
    (nextFilter: "all" | ProjectArchetype) => {
      if (nextFilter !== archetypeFilter) {
        captureGridFlip();
      }
      setArchetypeFilter(nextFilter);
    },
    [archetypeFilter, captureGridFlip],
  );

  const handleSearchQueryChange = useCallback(
    (nextQuery: string) => {
      if (nextQuery !== searchQuery) {
        captureGridFlip();
      }
      setSearchQuery(nextQuery);
    },
    [searchQuery, captureGridFlip],
  );

  // Hub entrance (crisp clip-path + exponential ease)
  useEffect(() => {
    if (view !== "hub") {
      return;
    }
    hasPlayedInitialGridRef.current = false;
    return runMotion(hubMainRef.current, () => {
      const tl = gsap.timeline();
      tl.fromTo(
        "[data-hero-stagger]",
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.38,
          stagger: 0.04,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      ).fromTo(
        "[data-ledger-strip]",
        { clipPath: "inset(0 0 100% 0 round 16px)", opacity: 0 },
        {
          clipPath: "inset(0 0 0% 0 round 16px)",
          opacity: 1,
          duration: 0.36,
          ease: MOTION_EASE.expo,
          clearProps: "clipPath,opacity",
        },
        "-=0.2",
      );
    });
  }, [view]);

  // KPI number count-up
  useEffect(() => {
    if (view !== "hub" || isLoadingProjects || prefersReducedMotion()) {
      return;
    }
    return runMotion(heroSectionRef.current, () => {
      const targets = heroSectionRef.current?.querySelectorAll<HTMLElement>(
        "[data-kpi-value]",
      );
      targets?.forEach((el) => {
        const finalVal = Number(el.dataset.kpiValue ?? "0");
        const suffix = el.dataset.kpiSuffix ?? "";
        const counter = { val: 0 };
        gsap.to(counter, {
          val: finalVal,
          duration: 0.55,
          ease: MOTION_EASE.expo,
          onUpdate: () => {
            el.textContent = `${Math.round(counter.val)}${suffix}`;
          },
        });
      });

      const healthDots = heroSectionRef.current?.querySelectorAll<HTMLElement>(
        '[data-health-dot="active"]',
      );
      if (healthDots && healthDots.length > 0) {
        gsap.fromTo(
          healthDots,
          { scale: 0.25, opacity: 0 },
          {
            scale: 1,
            opacity: 1,
            duration: 0.34,
            stagger: 0.03,
            ease: "back.out(1.6)",
          },
        );
      }
    });
  }, [view, isLoadingProjects, hubStats.total, hubStats.avgHealth, hubStats.readyToQuote, hubStats.needsReview]);

  // GSAP Flip / entrance for Project Grid
  useLayoutEffect(() => {
    if (view !== "hub" || isLoadingProjects || !projectGridRef.current) {
      return;
    }
    if (prefersReducedMotion()) {
      gridFlipStateRef.current = null;
      return;
    }

    const cards = projectGridRef.current.querySelectorAll("[data-project-card]");
    if (gridFlipStateRef.current) {
      const state = gridFlipStateRef.current;
      gridFlipStateRef.current = null;
      if (cards.length > 0) {
        Flip.from(state, {
          targets: cards,
          duration: 0.36,
          ease: MOTION_EASE.expo,
          stagger: 0.02,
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
      }
      return;
    }

    if (!hasPlayedInitialGridRef.current && cards.length > 0) {
      hasPlayedInitialGridRef.current = true;
      return runMotion(projectGridRef.current, () => {
        gsap.fromTo(
          cards,
          { y: 12, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.34,
            stagger: 0.03,
            ease: MOTION_EASE.expo,
            clearProps: "transform,opacity",
          },
        );
      });
    }
  }, [view, isLoadingProjects, archetypeFilter, searchQuery, filteredProjects.length]);

  // Workspace view entrance
  useEffect(() => {
    if (view !== "workspace") {
      return;
    }
    return runMotion(workspaceMainRef.current, () => {
      gsap.fromTo(
        workspaceMainRef.current,
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.34,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      );
    });
  }, [view]);

  const handleOpenNewProject = () => {
    setMobileMenuOpen(false);
    setActiveAnalysis(null);
    setInitialDebtScore(null);
    setActiveTab("firewall");
    setActiveFindingId(null);
    setRawText("");
    setProjectTitle("");
    setArchetypeOverride(null);
    setVoiceNoteMode(false);
    setHinglishPackEnabled(true);
    setAudioMeta(null);
    setWorkspaceError(null);
    navigateRoute({ view: "workspace", projectId: null });
  };

  const handleOpenProject = (summary: ProjectSummary) => {
    setMobileMenuOpen(false);
    navigateRoute({ view: "workspace", projectId: summary.id });
  };

  useEffect(() => {
    if (route.view !== "workspace") {
      return;
    }
    const targetId = route.projectId;
    if (!targetId) {
      setIsLoadingProject(false);
      setActiveAnalysis(null);
      setInitialDebtScore(null);
      return;
    }
    if (justCreatedIdRef.current === targetId) {
      justCreatedIdRef.current = null;
      return;
    }

    const controller = new AbortController();
    setIsLoadingProject(true);
    setWorkspaceError(null);
    setAudioMeta(null);
    setActiveFindingId(null);
    setActiveTab("firewall");
    setArchetypeOverride(null);

    void getProject(targetId, controller.signal)
      .then((loaded) => {
        setActiveAnalysis(loaded);
        setInitialDebtScore(loaded.decision_debt.score);
        setRawText(loaded.raw_text);
        setProjectTitle(loaded.brief.title);
      })
      .catch((error) => {
        if (isAbortError(error)) {
          return;
        }
        setActiveAnalysis(null);
        setWorkspaceError(
          formatError(error, "Could not load the selected project brief."),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingProject(false);
        }
      });

    return () => controller.abort();
  }, [route]);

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
      justCreatedIdRef.current = result.project_id;
      setActiveAnalysis(result);
      setInitialDebtScore(result.decision_debt.score);
      setActiveTab("firewall");
      setRawText(result.raw_text);
      setProjectTitle(result.brief.title);
      setHealthStatus("online");
      navigateRoute({ view: "workspace", projectId: result.project_id });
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

  const handleTranscribeAudio = async (
    audio: Blob | File,
    filename: string,
    language: string,
  ) => {
    setIsTranscribingAudio(true);
    setWorkspaceError(null);
    setAudioMeta(null);
    setActiveFindingId(null);

    try {
      const transcribed = await transcribeAudio(audio, { filename, language });
      setAudioMeta(transcribed);
      setRawText(transcribed.transcript);
      setVoiceNoteMode(true);

      const nextProjectName =
        activeAnalysis && projectTitle.trim() === activeAnalysis.brief.title
          ? null
          : projectTitle.trim() || null;

      setIsAnalyzing(true);
      const result = await analyzeProject({
        raw_text: transcribed.transcript,
        project_name: nextProjectName,
        archetype_override: archetypeOverride,
        voice_note_mode: true,
        hinglish_pack_enabled: hinglishPackEnabled,
      });
      justCreatedIdRef.current = result.project_id;
      setActiveAnalysis(result);
      setInitialDebtScore(result.decision_debt.score);
      setActiveTab("firewall");
      setRawText(result.raw_text);
      setProjectTitle(result.brief.title);
      setHealthStatus("online");
      navigateRoute({ view: "workspace", projectId: result.project_id });
      showToast(
        `Transcribed ${transcribed.duration_seconds.toFixed(1)}s audio — Decision Debt ${result.decision_debt.score}/100`,
      );
      void refreshProjects();
    } catch (error) {
      setWorkspaceError(
        formatError(
          error,
          "Audio transcription failed. Check the file format or backend server.",
        ),
      );
    } finally {
      setIsTranscribingAudio(false);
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

  const baseDocTitleRef = useRef<string | null>(null);

  const handlePrintBrief = useCallback(() => {
    if (!activeAnalysis || typeof window === "undefined") {
      return;
    }
    if (baseDocTitleRef.current === null) {
      baseDocTitleRef.current = document.title;
    }
    const cleanTitle = activeAnalysis.brief.title.trim() || "Project Brief";
    document.title = `BriefReady - ${cleanTitle}`;

    const restoreTitle = () => {
      if (baseDocTitleRef.current !== null) {
        document.title = baseDocTitleRef.current;
      }
    };
    window.addEventListener("afterprint", restoreTitle, { once: true });
    window.print();
  }, [activeAnalysis]);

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

  const triggerPageTransition = useCallback(
    (payload: Omit<PageTransitionPayload, "id">) => {
      if (transitionIdRef.current !== 0 && pageTransition !== null) {
        return;
      }
      const nextId = transitionIdRef.current + 1;
      transitionIdRef.current = nextId;
      setPageTransition({
        ...payload,
        id: nextId,
      });
    },
    [pageTransition],
  );

  const handleTransitionComplete = useCallback(() => {
    setPageTransition(null);
  }, []);

  if (view === "landing") {
    return (
      <>
        <CustomCursor />
        <PageTransitionCurtain
          request={pageTransition}
          onComplete={handleTransitionComplete}
        />
        <LandingPage
          projectCount={projects.length}
          avgHealth={hubStats.avgHealth}
          onScrollToY={scrollToY}
          onOpenStudio={() => {
            triggerPageTransition({
              eyebrow: "ENTERING STUDIO",
              title: "SCOPE STUDIO",
              subtitle: "Zero login • Loading saved briefs & readiness ledger",
              accent: "iris",
              onMidpoint: () => {
                navigateRoute({ view: "hub" });
                void refreshProjects();
              },
            });
          }}
          onStartBlankAudit={() => {
            triggerPageTransition({
              eyebrow: "BLANK WORKSPACE",
              title: "NEW AUDIT",
              subtitle: "Quote-or-Block • Ready for chat text or voice note",
              accent: "sky",
              onMidpoint: () => {
                handleOpenNewProject();
              },
            });
          }}
        />
      </>
    );
  }

  return (
    <>
      <CustomCursor />
      <PageTransitionCurtain
        request={pageTransition}
        onComplete={handleTransitionComplete}
      />
      <div className="flex min-h-screen bg-[#F5F7FB] text-[#141418] print:min-h-0 print:bg-white">
        <Sidebar
          view={view}
          healthStatus={healthStatus}
          onRetryHealth={() => {
            void refreshHealth();
            void refreshProjects();
          }}
          onSelectLanding={() => {
            triggerPageTransition({
              eyebrow: "RETURNING HOME",
              title: "BRIEFREADY",
              subtitle: "Open-source local-first overview",
              accent: "iris",
              onMidpoint: () => {
                navigateRoute({ view: "landing" });
              },
            });
          }}
        onSelectHub={() => {
          navigateRoute({ view: "hub" });
          void refreshProjects();
        }}
        onNewProject={handleOpenNewProject}
        archetypeFilter={archetypeFilter}
        onArchetypeFilterChange={handleArchetypeFilterChange}
        projects={projects}
        activeProjectId={activeAnalysis?.project_id ?? null}
        onOpenProject={handleOpenProject}
        desktopHidden={desktopSidebarHidden}
        desktopWidth={sidebarWidth}
        isResizingDesktop={isResizingSidebar}
        onToggleDesktopHidden={() => setDesktopSidebarHidden((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {!desktopSidebarHidden && (
        <ResizeHandle
          ariaLabel="Resize side panel"
          valueNow={sidebarWidth}
          valueMin={MIN_SIDEBAR_WIDTH}
          valueMax={MAX_SIDEBAR_WIDTH}
          onDragStart={() => setIsResizingSidebar(true)}
          onDragDelta={(deltaPx) =>
            setSidebarWidth((prev) =>
              clampNumber(prev + deltaPx, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH),
            )
          }
          onDragEnd={() => setIsResizingSidebar(false)}
          onKeyStep={(dir, large) =>
            setSidebarWidth((prev) =>
              clampNumber(
                prev + dir * (large ? 32 : 12),
                MIN_SIDEBAR_WIDTH,
                MAX_SIDEBAR_WIDTH,
              ),
            )
          }
          onReset={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
          className="no-print lg:sticky lg:top-0 lg:h-screen -ml-1.5 z-20"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          view={view}
          healthStatus={healthStatus}
          onBackToLanding={() => navigateRoute({ view: "landing" })}
          onBackToHub={() => {
            navigateRoute({ view: "hub" });
            void refreshProjects();
          }}
          onNewProject={handleOpenNewProject}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          desktopSidebarHidden={desktopSidebarHidden}
          onShowDesktopSidebar={() => setDesktopSidebarHidden(false)}
          searchQuery={searchQuery}
          onSearchQueryChange={handleSearchQueryChange}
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
          onPrintBrief={activeAnalysis ? handlePrintBrief : undefined}
        />

        {toast && (
          <div
            ref={toastRef}
            role="status"
            className="no-print fixed right-5 bottom-5 z-50 rounded-full border-2 border-[#141418] bg-[#141418] px-4 py-2 text-xs font-bold text-white shadow-[4px_4px_0_#5b43be]"
          >
            {toast}
          </div>
        )}

        {view === "hub" ? (
          <main
            ref={hubMainRef}
            className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-6 sm:px-7"
          >
            {/* Framed Hero & Readiness Ledger */}
            <div className="pr-3.5 pb-4">
              <section
                ref={heroSectionRef}
                className="studio-framed-panel relative mb-7 overflow-hidden"
              >
                <div className="flex items-stretch justify-between gap-6 rounded-[12px] bg-gradient-to-br from-[#F6F4FF] via-[#F3F7FF] to-[#EAF1FF] p-5 sm:p-6">
                  <div className="min-w-0 flex-1">
                    <h1
                      data-hero-stagger
                      className="font-dots text-3xl leading-[1.12] font-bold tracking-[0.015em] text-[#141418] sm:text-4xl"
                    >
                      Scope Audit Studio
                    </h1>
                    <p
                      data-hero-stagger
                      className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#434956]"
                    >
                      Turn raw WhatsApp threads, emails, and voice transcripts
                      into quote-verified project briefs, deliverables checklists,
                      and client clarification prompts.
                    </p>

                    <div
                      data-hero-stagger
                      className="mt-5 flex flex-wrap items-center gap-3"
                    >
                      <DotArrowButton
                        label="Analyze New Request"
                        size="lg"
                        onClick={handleOpenNewProject}
                      />

                      {projects.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleOpenProject(projects[0]);
                          }}
                          className="studio-btn-trigger"
                        >
                          <span className="studio-btn-surface py-2 px-4">
                            <FolderOpen className="h-3.5 w-3.5 text-[#6C7382]" />
                            <span>Resume Latest Brief</span>
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <PrismVisual />
                </div>

                {/* Unified Horizontal Readiness Ledger */}
                <div
                  data-ledger-strip
                  className="mt-2 grid grid-cols-2 divide-y divide-black/[0.06] overflow-hidden rounded-[12px] bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0"
                >
                  <div className="px-4 py-3.5">
                    <div className="text-[11.5px] font-medium text-[#6C7382]">
                      Saved briefs
                    </div>
                    <div
                      data-kpi-value={hubStats.total}
                      data-kpi-suffix=""
                      className="font-dots mt-0.5 text-2xl font-bold text-[#141418]"
                    >
                      {hubStats.total}
                    </div>
                  </div>

                  <div className="px-4 py-3.5">
                    <div className="flex items-center justify-between text-[11.5px] font-medium text-[#6C7382]">
                      <span>Average scope health</span>
                    </div>
                    <div
                      data-kpi-value={
                        projects.length === 0 ? undefined : hubStats.avgHealth
                      }
                      data-kpi-suffix="%"
                      className="font-dots mt-0.5 text-2xl font-bold text-[#141418]"
                    >
                      {projects.length === 0 ? "—" : `${hubStats.avgHealth}%`}
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Average scope health"
                      aria-valuenow={projects.length === 0 ? 0 : hubStats.avgHealth}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="mt-2 flex w-full items-center justify-between gap-1 rounded-full border-2 border-[#141418] bg-[#c8dbfe] px-2.5 py-1.5 shadow-[2px_2px_0_#5b43be]"
                    >
                      {Array.from({ length: 14 }, (_, dotIndex) => {
                        const filledDots =
                          projects.length === 0 || hubStats.avgHealth <= 0
                            ? 0
                            : Math.max(1, Math.round((hubStats.avgHealth / 100) * 14));
                        const isActive = dotIndex < filledDots;
                        return (
                          <span
                            key={dotIndex}
                            data-health-dot={isActive ? "active" : "idle"}
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                              isActive
                                ? "bg-[#141418]"
                                : "border border-[#141418]/35 bg-white/75"
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-4 py-3.5">
                    <div className="text-[11.5px] font-medium text-[#6C7382]">
                      Ready to quote
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span
                        data-kpi-value={hubStats.readyToQuote}
                        data-kpi-suffix=""
                        className="font-dots text-2xl font-bold text-emerald-700"
                      >
                        {hubStats.readyToQuote}
                      </span>
                      <span className="text-[11px] text-[#6C7382]">
                        &lt; 20 debt
                      </span>
                    </div>
                  </div>

                  <div className="px-4 py-3.5">
                    <div className="text-[11.5px] font-medium text-[#6C7382]">
                      Needs clarification
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span
                        data-kpi-value={hubStats.needsReview}
                        data-kpi-suffix=""
                        className="font-dots text-2xl font-bold text-amber-700"
                      >
                        {hubStats.needsReview}
                      </span>
                      <span className="text-[11px] text-[#6C7382]">
                        blockers open
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Category Filter Bar */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 py-1 pl-1">
                {(["all", ...PROJECT_ARCHETYPES] as const).map((option) => {
                  const active = archetypeFilter === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleArchetypeFilterChange(option)}
                      className="studio-pill-trigger"
                    >
                      <span
                        data-active={active}
                        className="studio-pill-surface"
                      >
                        {option === "all" ? "All" : ARCHETYPE_LABELS[option]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span className="tabular-nums text-xs font-medium text-[#6C7382]">
                Showing {filteredProjects.length} of {projects.length} briefs
              </span>
            </div>

            {projectsError && (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-800"
              >
                <span>{projectsError}</span>
                <button
                  type="button"
                  onClick={() => {
                    void refreshHealth();
                    void refreshProjects();
                  }}
                  className="studio-btn-trigger"
                >
                  <span data-size="sm" className="studio-btn-surface text-rose-700">
                    Retry
                  </span>
                </button>
              </div>
            )}

            {isLoadingProjects ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((slot) => (
                  <div
                    key={slot}
                    className="studio-card h-44 animate-pulse rounded-2xl p-5"
                  >
                    <div className="h-4 w-24 rounded-full bg-[#EFF2F8]" />
                    <div className="mt-4 h-5 w-2/3 rounded-lg bg-[#EFF2F8]" />
                    <div className="mt-2 h-3 w-1/3 rounded-lg bg-[#F5F7FB]" />
                    <div className="mt-8 h-8 w-full rounded-xl bg-[#F5F7FB]" />
                  </div>
                ))}
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="studio-card rounded-2xl px-6 py-14 text-center">
                <h2 className="font-display text-2xl font-medium text-[#141418]">
                  {projects.length === 0
                    ? "No analyzed briefs yet"
                    : "No matching briefs"}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#6C7382]">
                  {projects.length === 0
                    ? "Paste a messy WhatsApp chat, email, or voice-note transcript to run BriefReady's Quote-or-Block audit."
                    : "Try clearing your search or switching the playbook filter."}
                </p>
                <DotArrowButton
                  label="Start First Scope Audit"
                  size="lg"
                  onClick={handleOpenNewProject}
                  className="mt-5"
                />
              </div>
            ) : (
              <div
                ref={projectGridRef}
                className="grid gap-6 pt-2 pr-3 pb-4 pl-2 sm:grid-cols-2 xl:grid-cols-3"
              >
                {filteredProjects.map((proj) => {
                  const health = Math.max(0, 100 - proj.decision_debt_score);
                  const readinessLabel =
                    proj.decision_debt_score >= 50
                      ? "High scope risk"
                      : proj.decision_debt_score >= 20
                        ? "Needs clarification"
                        : "Ready to quote";
                  return (
                    <button
                      data-project-card
                      data-flip-id={`proj-${proj.id}`}
                      key={proj.id}
                      type="button"
                      onClick={() => {
                        void handleOpenProject(proj);
                      }}
                      className="brief-card-trigger"
                    >
                      <div className="brief-card-surface">
                        {/* Top visual preview container */}
                        <div
                          className={`flex h-28 w-full flex-col justify-between rounded-[10px] px-4 py-3.5 ${ARCHETYPE_PREVIEW_BG[proj.archetype]}`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#434956]">
                            <span>{readinessLabel}</span>
                            <span className="tabular-nums text-[#6C7382]">
                              {formatTimestamp(proj.created_at)}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <HealthRing
                              score={health}
                              size={44}
                              strokeWidth={4.5}
                            />
                            <div>
                              <div className="text-xs font-semibold text-[#141418]">
                                Scope Health
                              </div>
                              <div className="tabular-nums text-[11px] text-[#434956]">
                                {health}% verified
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bottom project info */}
                        <div className="flex flex-1 flex-col justify-between gap-4 px-3 py-3.5">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="truncate text-[18px] font-semibold tracking-tight text-[#141418]">
                              {proj.name || "Untitled Project Brief"}
                            </h3>
                            <span className="brief-card-arrow" aria-hidden="true">
                              <ArrowRight className="h-5 w-5" />
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`studio-chip ${ARCHETYPE_BADGE_TONE[proj.archetype]}`}
                            >
                              • {ARCHETYPE_LABELS[proj.archetype]}
                            </span>
                            <span
                              className={`studio-chip tabular-nums ${debtBadgeTone(proj.decision_debt_score)}`}
                            >
                              • Debt {proj.decision_debt_score}/100
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </main>
        ) : (
          <main
            ref={workspaceMainRef}
            className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-6 sm:px-7 print:max-w-none print:p-0"
          >
            {activeAnalysis && (
              <PrintableBriefSheet
                analysis={activeAnalysis}
                selectedTone={selectedTone}
              />
            )}

            <div
              ref={workspaceSplitRef}
              className="no-print flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-0"
              style={
                {
                  "--workspace-left": `${workspaceLeftRatio}%`,
                } as CSSProperties
              }
            >
              <div className="w-full min-w-0 space-y-5 pb-2 pr-2 lg:w-[var(--workspace-left)] lg:shrink-0 lg:pr-2.5">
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
                    setAudioMeta(null);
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
                    setAudioMeta(null);
                    setArchetypeOverride(null);
                    setActiveFindingId(null);
                    setWorkspaceError(null);
                  }}
                  onAnalyze={() => {
                    void handleAnalyze();
                  }}
                  onTranscribeAudio={(blob, filename, language) => {
                    void handleTranscribeAudio(blob, filename, language);
                  }}
                  onAudioError={(message) => setWorkspaceError(message)}
                  isAnalyzing={isAnalyzing}
                  isTranscribingAudio={isTranscribingAudio}
                  audioMeta={audioMeta}
                  activeSpan={null}
                  onClearActiveSpan={() => setActiveFindingId(null)}
                  hasAnalysis={activeAnalysis !== null}
                  errorMessage={workspaceError}
                />
              </div>

              <ResizeHandle
                ariaLabel="Resize source and audit panels"
                valueNow={workspaceLeftRatio}
                valueMin={MIN_WORKSPACE_SPLIT}
                valueMax={MAX_WORKSPACE_SPLIT}
                onDragDelta={(deltaPx) => {
                  const containerWidth =
                    workspaceSplitRef.current?.getBoundingClientRect().width ?? 0;
                  if (containerWidth <= 0) {
                    return;
                  }
                  const deltaPercent = (deltaPx / containerWidth) * 100;
                  setWorkspaceLeftRatio((prev) =>
                    clampNumber(
                      prev + deltaPercent,
                      MIN_WORKSPACE_SPLIT,
                      MAX_WORKSPACE_SPLIT,
                    ),
                  );
                }}
                onKeyStep={(dir, large) =>
                  setWorkspaceLeftRatio((prev) =>
                    clampNumber(
                      prev + dir * (large ? 5 : 2),
                      MIN_WORKSPACE_SPLIT,
                      MAX_WORKSPACE_SPLIT,
                    ),
                  )
                }
                onReset={() => setWorkspaceLeftRatio(DEFAULT_WORKSPACE_SPLIT)}
                className="no-print lg:sticky lg:top-20 lg:h-[calc(100vh-7rem)]"
              />

              <div className="w-full min-w-0 pb-2 pr-2 lg:flex-1 lg:pl-1.5">
                {isLoadingProject ? (
                  <div className="studio-card rounded-2xl p-10 text-center text-sm text-[#6C7382]">
                    Loading saved brief from SQLite…
                  </div>
                ) : activeAnalysis === null ? (
                  <div className="pr-3.5 pb-4">
                    <section className="studio-framed-panel relative overflow-hidden text-center">
                      <div className="rounded-[12px] bg-gradient-to-br from-[#F6F4FF] via-[#F3F7FF] to-[#EAF1FF] p-10">
                        <div className="mx-auto max-w-md">
                          <h2 className="font-display text-2xl font-medium text-[#141418]">
                            Ready to Audit Client Scope
                          </h2>
                          <p className="mt-2 text-xs leading-relaxed text-[#434956]">
                            Paste a client request on the left or pick a sample
                            thread, then press{" "}
                            <strong className="font-semibold text-[#141418]">
                              Analyze Request
                            </strong>
                            . Every confirmed or unclear finding links directly back
                            to its verbatim quote.
                          </p>
                        </div>
                      </div>
                    </section>
                  </div>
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
                        onPrintBrief={handlePrintBrief}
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
    </div>
    </>
  );
}
