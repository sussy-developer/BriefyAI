import { useEffect, useState } from "react";
import { Header } from "./components/layout/Header";
import { RequestInputPanel } from "./features/ingest/RequestInputPanel";
import { ScopeFindingsPanel } from "./features/findings/ScopeFindingsPanel";
import { analyzeRequest, checkApiHealth } from "./lib/api";
import {
  BlockerQuestion,
  BriefDraft,
  DomainArchetype,
  InputMode,
  ParsedMessage,
  ScopeConflict,
  ScopeFinding,
  SourceSpan,
} from "./types/brief";

const STORAGE_KEY = "briefready_workspace_v2";

export default function App() {
  const [rawText, setRawText] = useState("");
  const [inputMode, setInputMode] = useState<InputMode>("WhatsApp Thread");
  const [cleanBoilerplate, setCleanBoilerplate] = useState(true);
  const [archetype, setArchetype] = useState<DomainArchetype>(
    "E-commerce Playbook"
  );
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [projectName, setProjectName] = useState("Untitled Project");
  const [messages, setMessages] = useState<ParsedMessage[]>([]);
  const [flaggedShorthand, setFlaggedShorthand] = useState<string[]>([]);
  const [decisionHealth, setDecisionHealth] = useState<number | null>(null);
  const [findings, setFindings] = useState<ScopeFinding[]>([]);
  const [conflicts, setConflicts] = useState<ScopeConflict[]>([]);
  const [brief, setBrief] = useState<BriefDraft | null>(null);
  const [questions, setQuestions] = useState<BlockerQuestion[]>([]);
  const [activeSpan, setActiveSpan] = useState<SourceSpan | undefined>(
    undefined
  );

  useEffect(() => {
    checkApiHealth();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const p = JSON.parse(saved);
        if (p.projectName) setProjectName(p.projectName);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleAnalyze = async () => {
    if (!rawText.trim()) return;
    setLoading(true);
    try {
      const data = await analyzeRequest({
        rawText,
        inputMode,
        cleanBoilerplate,
        archetype,
      });
      setProjectName(data.projectName);
      setMessages(data.messages);
      setFlaggedShorthand(data.flaggedShorthand);
      setDecisionHealth(data.decisionHealth);
      setFindings(data.findings);
      setConflicts(data.conflicts);
      setBrief(data.brief);
      setQuestions(data.blockerQuestions);
      setActiveSpan(data.findings[0]?.span);
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ projectName: data.projectName, savedAt: new Date().toISOString() })
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyBrief = () => {
    if (!brief) return;
    const text = `# ${brief.projectTitle}\nBudget: ${brief.budget}\nTimeline: ${brief.timeline}\nHosting: ${brief.hostingOwner}\n\n${brief.summary}`;
    navigator.clipboard.writeText(text);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111]">
      <Header
        archetype={archetype}
        setArchetype={setArchetype}
        decisionHealth={decisionHealth}
        projectName={projectName}
        onCopyBrief={handleCopyBrief}
        onToggleHistory={() => setShowHistory(!showHistory)}
        onShare={handleShare}
      />

      {showHistory && (
        <div className="mx-auto max-w-[1520px] px-4 pt-3 md:px-6">
          <div className="rounded-xl border border-[#E3D6C3] bg-[#FFFDF9] px-4 py-2.5 text-xs text-[#3B342D]">
            Latest saved draft: <strong>{projectName}</strong> (stored locally in browser).
          </div>
        </div>
      )}

      <main className="mx-auto grid max-w-[1520px] grid-cols-1 gap-5 p-4 md:p-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <RequestInputPanel
            rawText={rawText}
            setRawText={setRawText}
            inputMode={inputMode}
            setInputMode={setInputMode}
            cleanBoilerplate={cleanBoilerplate}
            setCleanBoilerplate={setCleanBoilerplate}
            messages={messages}
            activeSpan={activeSpan}
            flaggedShorthand={flaggedShorthand}
            onAnalyze={handleAnalyze}
            loading={loading}
          />
        </div>

        <div className="lg:col-span-7">
          <ScopeFindingsPanel
            decisionHealth={decisionHealth}
            findings={findings}
            conflicts={conflicts}
            brief={brief}
            questions={questions}
            onSelectSpan={setActiveSpan}
            setBrief={setBrief}
          />
        </div>
      </main>
    </div>
  );
}