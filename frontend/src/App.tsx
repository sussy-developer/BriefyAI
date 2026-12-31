import { useEffect, useState } from "react";
import { Header } from "./components/layout/Header";
import { RequestInputPanel } from "./features/ingest/RequestInputPanel";
import { SourceEvidenceViewer } from "./features/evidence/SourceEvidenceViewer";
import { ScopeFindingsPanel } from "./features/findings/ScopeFindingsPanel";
import { BriefEditorPanel } from "./features/brief/BriefEditorPanel";
import { OutreachComposer } from "./features/brief/OutreachComposer";
import { analyzeRequest, checkApiHealth } from "./lib/api";
import {
  BlockerQuestion,
  BriefDraft,
  DomainArchetype,
  FindingStatus,
  ScopeConflict,
  ScopeFinding,
  SourceSpan,
} from "./types/brief";

const STORAGE_KEY = "briefready_studio_state_v1";
const INITIAL_RAW = "";

export default function App() {
  const [apiOnline, setApiOnline] = useState(false);
  const [rawText, setRawText] = useState(INITIAL_RAW);
  const [cleanedText, setCleanedText] = useState("");
  const [showCleaned, setShowCleaned] = useState(false);
  const [voiceNoteMode, setVoiceNoteMode] = useState(false);
  const [hinglishPack, setHinglishPack] = useState(true);
  const [archetype, setArchetype] =
    useState<DomainArchetype>("Website / Landing");
  const [loading, setLoading] = useState(false);

  const [projectId, setProjectId] = useState<string | null>(null);
  const [analyzedText, setAnalyzedText] = useState("");
  const [decisionDebtScore, setDecisionDebtScore] = useState<number | null>(
    null
  );
  const [unanchoredRate, setUnanchoredRate] = useState(0);
  const [findings, setFindings] = useState<ScopeFinding[]>([]);
  const [conflicts, setConflicts] = useState<ScopeConflict[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeSpan, setActiveSpan] = useState<SourceSpan | undefined>(
    undefined
  );
  const [brief, setBrief] = useState<BriefDraft | null>(null);
  const [questions, setQuestions] = useState<BlockerQuestion[]>([]);

  useEffect(() => {
    checkApiHealth().then(setApiOnline);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed.projectId) {
        setProjectId(parsed.projectId);
        setAnalyzedText(parsed.analyzedText || "");
        setCleanedText(parsed.cleanedText || "");
        setDecisionDebtScore(parsed.decisionDebtScore ?? null);
        setUnanchoredRate(parsed.unanchoredRate ?? 0);
        setFindings(parsed.findings || []);
        setConflicts(parsed.conflicts || []);
        setBrief(parsed.brief || null);
        setQuestions(parsed.questions || []);
      }
    } catch {
      // ignore corrupted local storage
    }
  }, []);

  useEffect(() => {
    if (!projectId) return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        projectId,
        analyzedText,
        cleanedText,
        decisionDebtScore,
        unanchoredRate,
        findings,
        conflicts,
        brief,
        questions,
      })
    );
  }, [
    projectId,
    analyzedText,
    cleanedText,
    decisionDebtScore,
    unanchoredRate,
    findings,
    conflicts,
    brief,
    questions,
  ]);

  const runAnalysis = async () => {
    setLoading(true);
    try {
      const data = await analyzeRequest({
        rawText,
        voiceNoteMode,
        hinglishPack,
        archetype,
      });
      setProjectId(data.projectId);
      setAnalyzedText(data.rawText);
      setCleanedText(data.cleanedText);
      setDecisionDebtScore(data.decisionDebtScore);
      setUnanchoredRate(data.unanchoredRate);
      setFindings(data.findings);
      setConflicts(data.conflicts);
      setBrief(data.brief);
      setQuestions(data.blockerQuestions);
      setSelectedId(data.findings[0]?.id ?? null);
      setActiveSpan(data.findings[0]?.span);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = (id: string, status: FindingStatus) => {
    setFindings((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, status } : f));
      const pending = next.filter((x) => x.status !== "Confirmed").length;
      setDecisionDebtScore(Math.min(95, Math.max(0, pending * 18)));
      return next;
    });
  };

  const handlePickOption = (questionId: string, option: string) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, selected: option } : q))
    );
  };

  const handleReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setRawText("");
    setProjectId(null);
    setAnalyzedText("");
    setCleanedText("");
    setDecisionDebtScore(null);
    setUnanchoredRate(0);
    setFindings([]);
    setConflicts([]);
    setSelectedId(null);
    setActiveSpan(undefined);
    setBrief(null);
    setQuestions([]);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111]">
      <Header
        apiOnline={apiOnline}
        projectId={projectId}
        decisionDebtScore={decisionDebtScore}
        unanchoredRate={unanchoredRate}
        onReset={handleReset}
      />

      <main className="mx-auto grid max-w-[1520px] grid-cols-1 gap-5 px-4 py-5 md:px-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <RequestInputPanel
            rawText={rawText}
            setRawText={setRawText}
            voiceNoteMode={voiceNoteMode}
            setVoiceNoteMode={setVoiceNoteMode}
            hinglishPack={hinglishPack}
            setHinglishPack={setHinglishPack}
            archetype={archetype}
            setArchetype={setArchetype}
            onAnalyze={runAnalysis}
            loading={loading}
          />
          <SourceEvidenceViewer
            rawText={analyzedText}
            cleanedText={cleanedText}
            activeSpan={activeSpan}
            showCleaned={showCleaned}
            onToggleCleaned={setShowCleaned}
          />
        </div>

        <div className="space-y-5 lg:col-span-7">
          <ScopeFindingsPanel
            findings={findings}
            conflicts={conflicts}
            selectedId={selectedId}
            onSelect={(id, span) => {
              setSelectedId(id);
              setActiveSpan(span);
            }}
            onStatusChange={handleStatusChange}
          />
          <BriefEditorPanel brief={brief} setBrief={setBrief} />
          <OutreachComposer
            questions={questions}
            onPickOption={handlePickOption}
          />
        </div>
      </main>
    </div>
  );
}