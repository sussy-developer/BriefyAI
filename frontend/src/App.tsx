import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Copy,
  FolderKanban,
  GitBranch,
  Plus,
  Search,
  ShieldAlert,
  TrendingUp,
  Trash2,
} from "lucide-react";
import { Header } from "./components/layout/Header";
import { RequestInputPanel } from "./features/ingest/RequestInputPanel";
import {
  ScopeFindingsPanel,
  WorkspaceTab,
} from "./features/findings/ScopeFindingsPanel";
import { analyzeRequest, checkApiHealth } from "./lib/api";
import {
  DomainArchetype,
  InputMode,
  ProjectWorkspaceData,
  SourceSpan,
} from "./types/brief";

const HUB_KEY = "briefready_projects_hub_v3";

const SAMPLES: {
  label: string;
  name: string;
  archetype: DomainArchetype;
  text: string;
}[] = [
  {
    label: "Vague one-liner",
    name: "New Project",
    archetype: "Website / Landing",
    text: "Need a modern website quickly, pages: home, about, services, etc. ASAP budget tight.",
  },
  {
    label: "Messy WhatsApp",
    name: "New Project",
    archetype: "E-commerce Playbook",
    text: "[11:18] Client: Hi, need an online store. Home, Shop, Contact pages with cart, no animations keep it clean.\n[11:19] Client: Actually, add smooth animations to every section.\n[11:20] Client: urgent plz asap, budget tight.",
  },
  {
    label: "Contradiction demo",
    name: "New Project",
    archetype: "Web / Mobile App",
    text: "[09:10] Client: Keep it static and cheap, no backend.\n[09:15] Client: Also add client dashboard with live billing and payment gateway ASAP.",
  },
];

function createProject(
  name = "New Project",
  archetype: DomainArchetype = "E-commerce Playbook",
  rawText = ""
): ProjectWorkspaceData {
  return {
    id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    archetype,
    updatedAt: new Date().toLocaleString(),
    rawText,
    inputMode: "WhatsApp Thread",
    cleanBoilerplate: true,
    messages: [],
    flaggedShorthand: [],
    decisionHealth: null,
    findings: [],
    conflicts: [],
    brief: null,
    blockerQuestions: [],
  };
}

export default function App() {
  const [projects, setProjects] = useState<ProjectWorkspaceData[]>(() => {
    try {
      const saved = localStorage.getItem(HUB_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ProjectWorkspaceData[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [createProject("New Project", "E-commerce Playbook", "")];
  });

  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("firewall");
  const [activeSpan, setActiveSpan] = useState<SourceSpan | undefined>(
    undefined
  );
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [hubName, setHubName] = useState("");
  const [hubArchetype, setHubArchetype] =
    useState<DomainArchetype>("E-commerce Playbook");
  const [hubMode, setHubMode] = useState<InputMode>("WhatsApp Thread");
  const [hubClean, setHubClean] = useState(true);
  const [hubText, setHubText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterArchetype, setFilterArchetype] = useState<string>("ALL");

  useEffect(() => {
    checkApiHealth();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(HUB_KEY, JSON.stringify(projects));
    } catch {
      // ignore
    }
  }, [projects]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  const activeProject = projects.find((p) => p.id === activeId) || null;

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesQuery =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.rawText.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType =
        filterArchetype === "ALL" || p.archetype === filterArchetype;
      return matchesQuery && matchesType;
    });
  }, [projects, searchQuery, filterArchetype]);

  const updateActive = (
    updater: (prev: ProjectWorkspaceData) => ProjectWorkspaceData
  ) => {
    if (!activeId) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeId
          ? { ...updater(p), updatedAt: new Date().toLocaleString() }
          : p
      )
    );
  };

  const handleCreateOnly = () => {
    const created = createProject(
      hubName.trim() || "New Project",
      hubArchetype,
      hubText
    );
    created.inputMode = hubMode;
    created.cleanBoilerplate = hubClean;
    setProjects((prev) => [created, ...prev]);
    setHubName("");
    setHubText("");
    setActiveId(created.id);
    setActiveTab("firewall");
    setActiveSpan(undefined);
    notify("Project created");
  };

  const handleHubAnalyze = async () => {
    const textToAnalyze = hubText.trim();
    if (!textToAnalyze) {
      handleCreateOnly();
      return;
    }
    setLoading(true);
    try {
      const name = hubName.trim() || "New Project";
      const data = await analyzeRequest({
        projectName: name,
        rawText: textToAnalyze,
        inputMode: hubMode,
        cleanBoilerplate: hubClean,
        archetype: hubArchetype,
      });
      const created: ProjectWorkspaceData = {
        ...createProject(name, hubArchetype, textToAnalyze),
        inputMode: hubMode,
        cleanBoilerplate: hubClean,
        messages: data.messages,
        flaggedShorthand: data.flaggedShorthand,
        decisionHealth: data.decisionHealth,
        findings: data.findings,
        conflicts: data.conflicts,
        brief: data.brief,
        blockerQuestions: data.blockerQuestions,
      };
      setProjects((prev) => [created, ...prev]);
      setHubName("");
      setHubText("");
      setActiveId(created.id);
      setActiveTab("firewall");
      setActiveSpan(data.findings[0]?.span);
      notify("Scope analyzed & saved");
    } finally {
      setLoading(false);
    }
  };

  const handleWorkspaceAnalyze = async () => {
    if (!activeProject || !activeProject.rawText.trim()) return;
    setLoading(true);
    try {
      const data = await analyzeRequest({
        projectName: activeProject.name,
        rawText: activeProject.rawText,
        inputMode: activeProject.inputMode,
        cleanBoilerplate: activeProject.cleanBoilerplate,
        archetype: activeProject.archetype,
      });
      updateActive((p) => ({
        ...p,
        messages: data.messages,
        flaggedShorthand: data.flaggedShorthand,
        decisionHealth: data.decisionHealth,
        findings: data.findings,
        conflicts: data.conflicts,
        brief: data.brief,
        blockerQuestions: data.blockerQuestions,
      }));
      setActiveSpan(data.findings[0]?.span);
      notify("Workspace updated");
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicate = (proj: ProjectWorkspaceData) => {
    const copy: ProjectWorkspaceData = {
      ...proj,
      id: `proj-${Date.now().toString(36)}`,
      name: `${proj.name} (Copy)`,
      updatedAt: new Date().toLocaleString(),
    };
    setProjects((prev) => [copy, ...prev]);
    notify("Project duplicated");
  };

  const handleDelete = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeId === id) setActiveId(null);
    notify("Project deleted");
  };

  const handleCopyBrief = () => {
    if (!activeProject?.brief) return;
    const b = activeProject.brief;
    const text = `# ${b.projectTitle}\nBudget: ${b.budget}\nTimeline: ${b.timeline}\nHosting: ${b.hostingOwner}\n\n${b.summary}`;
    navigator.clipboard?.writeText(text);
    notify("Brief copied");
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-gradient-to-br from-[#FAF8F5] via-[#FFF1E2] to-[#F3ECE1] text-[#111111]">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -left-20 top-0 h-[420px] w-[420px] rounded-full bg-[#F4A261]/55 blur-[110px]" />
        <div className="absolute right-[-60px] top-24 h-[460px] w-[460px] rounded-full bg-[#E28338]/40 blur-[120px]" />
        <div className="absolute bottom-[-80px] left-1/3 h-[380px] w-[520px] rounded-full bg-[#F4A261]/35 blur-[120px]" />
      </div>

      <div className="relative z-10">
        <Header
          view={activeProject ? "workspace" : "hub"}
          onBackToHub={() => {
            setActiveId(null);
            setShowHistory(false);
          }}
          archetype={activeProject?.archetype || hubArchetype}
          setArchetype={(archetype: DomainArchetype) =>
            updateActive((p) => ({ ...p, archetype }))
          }
          decisionHealth={activeProject?.decisionHealth ?? null}
          projectName={activeProject?.name || ""}
          onRenameProject={(name) => updateActive((p) => ({ ...p, name }))}
          onCopyBrief={handleCopyBrief}
          onToggleHistory={() => setShowHistory(!showHistory)}
          onShare={() => {
            navigator.clipboard?.writeText(window.location.href);
            notify("Link copied");
          }}
        />

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-2xl border border-[#F4A261] bg-[#111111] px-4 py-2 text-xs font-semibold text-[#FAF8F5] shadow-[0_12px_30px_rgba(17,17,17,0.28)]">
            {toast}
          </div>
        )}

        {!activeProject ? (
          <main className="mx-auto max-w-[1160px] px-4 py-8 md:px-6">
            <section className="rounded-[28px] border border-[#E28338]/35 bg-[#FFFDF9]/75 p-6 shadow-[0_24px_60px_rgba(226,131,56,0.16)] backdrop-blur-xl md:p-8">
              <div className="mx-auto max-w-[960px]">
                <div className="text-center">
                  <h1 className="text-xl font-extrabold tracking-tight text-[#111111] sm:whitespace-nowrap sm:text-2xl md:text-[32px]">
                    Turn any messy client request into a scope locked brief
                  </h1>
                  <p className="mt-2.5 text-sm font-medium text-[#111111]">
                    Nothing is invented. Every confirmed or unclear claim cites the
                    exact original quote.
                  </p>
                </div>

                <div className="mx-auto mt-6 max-w-[780px] rounded-3xl border border-[#E28338]/40 bg-[#FFFDF9]/80 p-4 shadow-[0_12px_32px_rgba(226,131,56,0.10)] backdrop-blur-lg">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3D6C3] pb-3">
                    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E28338]/30 bg-[#F3ECE1] p-1">
                      {(
                        [
                          "WhatsApp Thread",
                          "Voice Note",
                          "Raw Text",
                        ] as InputMode[]
                      ).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setHubMode(m)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            hubMode === m
                              ? "bg-[#F4A261] text-[#111111] shadow-sm"
                              : "text-[#4A433B] hover:bg-[#FFFDF9]/80 hover:text-[#111111]"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <select
                        value={hubArchetype}
                        onChange={(e) =>
                          setHubArchetype(e.target.value as DomainArchetype)
                        }
                        className="rounded-xl border border-[#E28338]/40 bg-[#FFF1E2] px-2.5 py-1.5 text-xs font-bold text-[#111111] outline-none"
                      >
                        <option value="E-commerce Playbook">
                          E-commerce Playbook
                        </option>
                        <option value="Website / Landing">
                          Website / Landing
                        </option>
                        <option value="Web / Mobile App">Web / Mobile App</option>
                        <option value="Redesign / Bug Fix">
                          Redesign / Bug Fix
                        </option>
                      </select>

                      <button
                        type="button"
                        onClick={() => setHubClean(!hubClean)}
                        className="inline-flex items-center gap-2 text-xs font-bold text-[#111111]"
                      >
                        <span>Clean Boilerplate</span>
                        <span
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                            hubClean ? "bg-[#E28338]" : "bg-[#D5C3AA]"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#111111] transition ${
                              hubClean ? "translate-x-4" : "translate-x-1"
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  </div>

                  <input
                    value={hubName}
                    onChange={(e) => setHubName(e.target.value)}
                    placeholder="New Project"
                    className="mb-2.5 w-full rounded-2xl border border-[#E3D6C3] bg-[#FAF8F5]/95 px-3.5 py-2.5 text-xs font-bold text-[#111111] placeholder-[#7A6F62] outline-none focus:border-[#E28338] focus:bg-[#FFFDF9]"
                  />

                  <textarea
                    value={hubText}
                    onChange={(e) => setHubText(e.target.value)}
                    placeholder="Paste client request here..."
                    className="h-36 w-full resize-none rounded-2xl border border-[#E3D6C3] bg-[#FAF8F5]/95 p-3.5 text-sm leading-relaxed text-[#111111] placeholder-[#7A6F62] outline-none focus:border-[#E28338] focus:bg-[#FFFDF9]"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#5A5248]">
                      Browser-local storage · FastAPI compatible
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCreateOnly}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E28338]/60 bg-[#FFF1E2] px-3.5 py-2 text-xs font-bold text-[#111111] transition hover:bg-[#F4A261]"
                      >
                        <Plus className="h-3.5 w-3.5" /> New Project
                      </button>
                      <button
                        type="button"
                        onClick={handleHubAnalyze}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-bold text-[#FAF8F5] shadow-[0_8px_20px_rgba(17,17,17,0.20)] transition hover:bg-[#2B2622] disabled:opacity-60"
                      >
                        {loading ? "Analyzing..." : "Analyze Request"}
                        <ArrowRight className="h-3.5 w-3.5 text-[#F4A261]" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="font-semibold text-[#5A5248]">Samples:</span>
                  {SAMPLES.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        setHubName(s.name);
                        setHubArchetype(s.archetype);
                        setHubText(s.text);
                      }}
                      className="rounded-xl border border-[#E28338]/40 bg-[#FFF1E2]/90 px-3 py-1 font-semibold text-[#111111] transition hover:bg-[#F4A261]"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[#E28338]/25 pt-6 sm:grid-cols-3">
                <div className="flex items-start gap-3 rounded-2xl border border-[#E28338]/30 bg-[#FFF1E2]/65 p-3.5 backdrop-blur-md">
                  <div className="rounded-xl bg-[#F4A261] p-2 text-[#111111]">
                    <FolderKanban className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#111111]">
                      1. Assumption Firewall
                    </p>
                    <p className="text-xs text-[#4A433B]">
                      Blocks unanchored guesses & cites exact quotes.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#E28338]/30 bg-[#FFF1E2]/65 p-3.5 backdrop-blur-md">
                  <div className="rounded-xl bg-[#F4A261] p-2 text-[#111111]">
                    <GitBranch className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#111111]">
                      2. Conflict Detector
                    </p>
                    <p className="text-xs text-[#4A433B]">
                      Preserves both earlier & later statements.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#E28338]/30 bg-[#FFF1E2]/65 p-3.5 backdrop-blur-md">
                  <div className="rounded-xl bg-[#F4A261] p-2 text-[#111111]">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#111111]">
                      3. Decision Debt Score
                    </p>
                    <p className="text-xs text-[#4A433B]">
                      Transparent 0–100 health before kickoff.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="mt-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-[#111111]">
                    Projects
                  </h2>
                  <span className="rounded-full border border-[#E28338]/40 bg-[#F4A261] px-2.5 py-0.5 text-xs font-bold text-[#111111]">
                    {filteredProjects.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A5248]" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search projects..."
                      className="rounded-xl border border-[#E28338]/35 bg-[#FFFDF9]/85 py-1.5 pl-8 pr-3 text-xs text-[#111111] outline-none focus:border-[#E28338]"
                    />
                  </div>

                  <select
                    value={filterArchetype}
                    onChange={(e) => setFilterArchetype(e.target.value)}
                    className="rounded-xl border border-[#E28338]/35 bg-[#FFFDF9]/85 px-3 py-1.5 text-xs font-semibold text-[#111111] outline-none"
                  >
                    <option value="ALL">All Playbooks</option>
                    <option value="E-commerce Playbook">
                      E-commerce Playbook
                    </option>
                    <option value="Website / Landing">Website / Landing</option>
                    <option value="Web / Mobile App">Web / Mobile App</option>
                    <option value="Redesign / Bug Fix">Redesign / Bug Fix</option>
                  </select>
                </div>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#E28338]/50 bg-[#FFFDF9]/75 p-10 text-center text-sm text-[#5A5248] backdrop-blur-md">
                  No matching projects found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredProjects.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        setActiveId(p.id);
                        setActiveTab("firewall");
                        setActiveSpan(p.findings[0]?.span);
                      }}
                      className="group flex cursor-pointer flex-col justify-between rounded-3xl border border-[#E28338]/35 bg-[#FFFDF9]/80 p-5 shadow-[0_12px_30px_rgba(226,131,56,0.10)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-[#E28338] hover:bg-[#FFFDF9]"
                    >
                      <div>
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <span className="rounded-xl border border-[#E28338]/35 bg-[#F4A261]/30 px-2.5 py-1 text-[11px] font-bold text-[#111111]">
                            {p.archetype}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicate(p);
                              }}
                              className="rounded-lg p-1 text-[#5A5248] hover:bg-[#F4A261]/30 hover:text-[#111111]"
                              title="Duplicate"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(p.id);
                              }}
                              className="rounded-lg p-1 text-[#5A5248] hover:bg-[#FDECEC] hover:text-[#7F1D1D]"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <h3 className="text-base font-extrabold text-[#111111]">
                          {p.name}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs text-[#5A5248]">
                          {p.rawText || "Empty draft"}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#E3D6C3] pt-3 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#111111]">
                          {p.conflicts.length > 0 && (
                            <ShieldAlert className="h-3.5 w-3.5 text-[#E28338]" />
                          )}
                          {p.decisionHealth !== null
                            ? `Health ${p.decisionHealth}/100`
                            : "Draft"}
                        </span>
                        <span className="text-[#5A5248]">{p.updatedAt}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </main>
        ) : (
          <>
            {showHistory && (
              <div className="mx-auto max-w-[1520px] px-4 pt-3 md:px-6">
                <div className="rounded-2xl border border-[#E28338]/35 bg-[#FFF1E2]/80 px-4 py-2.5 text-xs text-[#111111] backdrop-blur-xl">
                  Project: <strong>{activeProject.name}</strong> · Last updated:{" "}
                  {activeProject.updatedAt}
                </div>
              </div>
            )}

            <main className="mx-auto grid max-w-[1520px] grid-cols-1 gap-5 p-4 md:p-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <RequestInputPanel
                  rawText={activeProject.rawText}
                  setRawText={(rawText) =>
                    updateActive((p) => ({ ...p, rawText }))
                  }
                  inputMode={activeProject.inputMode}
                  setInputMode={(inputMode: InputMode) =>
                    updateActive((p) => ({ ...p, inputMode }))
                  }
                  cleanBoilerplate={activeProject.cleanBoilerplate}
                  setCleanBoilerplate={(cleanBoilerplate) =>
                    updateActive((p) => ({ ...p, cleanBoilerplate }))
                  }
                  voiceAudioName={activeProject.voiceAudioName}
                  setVoiceAudioName={(voiceAudioName) =>
                    updateActive((p) => ({ ...p, voiceAudioName }))
                  }
                  messages={activeProject.messages}
                  activeSpan={activeSpan}
                  flaggedShorthand={activeProject.flaggedShorthand}
                  onAnalyze={handleWorkspaceAnalyze}
                  loading={loading}
                />
              </div>

              <div className="lg:col-span-7">
                <ScopeFindingsPanel
                  activeTab={activeTab}
                  setActiveTab={setActiveTab}
                  decisionHealth={activeProject.decisionHealth}
                  findings={activeProject.findings}
                  conflicts={activeProject.conflicts}
                  brief={activeProject.brief}
                  questions={activeProject.blockerQuestions}
                  onSelectSpan={setActiveSpan}
                  setBrief={(brief) => updateActive((p) => ({ ...p, brief }))}
                  onPickQuestionOption={(questionId, option) =>
                    updateActive((p) => ({
                      ...p,
                      blockerQuestions: p.blockerQuestions.map((q) =>
                        q.id === questionId ? { ...q, selected: option } : q
                      ),
                    }))
                  }
                  onNotify={notify}
                />
              </div>
            </main>
          </>
        )}
      </div>
    </div>
  );
}