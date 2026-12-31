import { useEffect, useState } from "react";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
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

const HUB_KEY = "briefready_projects_hub_v1";

function createProject(name = "New Client Brief"): ProjectWorkspaceData {
  return {
    id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    archetype: "E-commerce Playbook",
    updatedAt: new Date().toLocaleString(),
    rawText: "",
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
    return [createProject("Rohan T-Shirt Brand")];
  });

  const [activeId, setActiveId] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("firewall");
  const [activeSpan, setActiveSpan] = useState<SourceSpan | undefined>(
    undefined
  );
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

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

  const activeProject = projects.find((p) => p.id === activeId) || null;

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

  const handleCreateProject = () => {
    const title = newProjectName.trim() || "Untitled Project";
    const created = createProject(title);
    setProjects((prev) => [created, ...prev]);
    setNewProjectName("");
    setActiveId(created.id);
    setActiveTab("firewall");
    setActiveSpan(undefined);
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeId === id) setActiveId(null);
  };

  const handleAnalyze = async () => {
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
    } finally {
      setLoading(false);
    }
  };

  const handleCopyBrief = () => {
    if (!activeProject?.brief) return;
    const b = activeProject.brief;
    const text = `# ${b.projectTitle}\nBudget: ${b.budget}\nTimeline: ${b.timeline}\nHosting: ${b.hostingOwner}\n\n${b.summary}`;
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111]">
      <Header
        view={activeProject ? "workspace" : "hub"}
        onBackToHub={() => {
          setActiveId(null);
          setShowHistory(false);
        }}
        archetype={activeProject?.archetype || "E-commerce Playbook"}
        setArchetype={(archetype: DomainArchetype) =>
          updateActive((p) => ({ ...p, archetype }))
        }
        decisionHealth={activeProject?.decisionHealth ?? null}
        projectName={activeProject?.name || ""}
        onRenameProject={(name) => updateActive((p) => ({ ...p, name }))}
        onCopyBrief={handleCopyBrief}
        onToggleHistory={() => setShowHistory(!showHistory)}
        onShare={() => navigator.clipboard.writeText(window.location.href)}
      />

      {!activeProject ? (
        <main className="mx-auto max-w-[1280px] px-4 py-8 md:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#111111]">
                Projects
              </h1>
              <p className="mt-1 text-sm text-[#5A5248]">
                Create a client scope notebook and open any project to audit threads, voice notes, conflicts, and briefs.
              </p>
            </div>

            <div className="flex w-full gap-2 sm:w-auto">
              <input
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateProject()}
                placeholder="Enter project name..."
                className="flex-1 rounded-xl border border-[#E3D6C3] bg-[#FFFDF9] px-3.5 py-2 text-sm text-[#111111] outline-none focus:border-[#E28338] sm:w-64"
              />
              <button
                type="button"
                onClick={handleCreateProject}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E28338] bg-[#F4A261] px-4 py-2 text-sm font-bold text-[#111111] hover:bg-[#E28338]"
              >
                <Plus className="h-4 w-4" /> New Project
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => {
                  setActiveId(p.id);
                  setActiveTab("firewall");
                  setActiveSpan(p.findings[0]?.span);
                }}
                className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-5 transition hover:border-[#F4A261] hover:shadow-sm"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F3ECE1] px-2.5 py-1 text-xs font-semibold text-[#111111]">
                      <FolderKanban className="h-3.5 w-3.5 text-[#E28338]" />
                      {p.archetype}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteProject(p.id);
                      }}
                      className="rounded-md p-1 text-[#6B6257] hover:bg-[#F3ECE1] hover:text-[#111111]"
                      title="Delete project"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <h2 className="text-lg font-bold text-[#111111]">{p.name}</h2>
                  <p className="mt-1 line-clamp-2 text-xs text-[#5A5248]">
                    {p.rawText || "No thread ingested yet."}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#E3D6C3] pt-3 text-xs">
                  <span className="font-semibold text-[#111111]">
                    {p.decisionHealth !== null
                      ? `Health ${p.decisionHealth}/100`
                      : "Draft"}
                  </span>
                  <span className="text-[#6B6257]">{p.updatedAt}</span>
                </div>
              </div>
            ))}
          </div>
        </main>
      ) : (
        <>
          {showHistory && (
            <div className="mx-auto max-w-[1520px] px-4 pt-3 md:px-6">
              <div className="rounded-xl border border-[#E3D6C3] bg-[#FFFDF9] px-4 py-2.5 text-xs text-[#3B342D]">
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
                onAnalyze={handleAnalyze}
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
              />
            </div>
          </main>
        </>
      )}
    </div>
  );
}