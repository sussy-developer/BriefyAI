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
  ScopeFinding,
  SourceSpan,
} from "./types/brief";

const DEFAULT_SAMPLE =
  "[12:04, 29/12] Rahul: site urgent hai budget bare 15k. Need a modern website quickly with contact form, no blog needed.";

export default function App() {
  const [apiOnline, setApiOnline] = useState(false);
  const [rawText, setRawText] = useState(DEFAULT_SAMPLE);
  const [voiceNoteMode, setVoiceNoteMode] = useState(false);
  const [hinglishPack, setHinglishPack] = useState(true);
  const [archetype, setArchetype] =
    useState<DomainArchetype>("Website / Landing");
  const [loading, setLoading] = useState(false);

  const [analyzedText, setAnalyzedText] = useState("");
  const [decisionDebtScore, setDecisionDebtScore] = useState<number | null>(
    null
  );
  const [findings, setFindings] = useState<ScopeFinding[]>([]);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    null
  );
  const [activeSpan, setActiveSpan] = useState<SourceSpan | undefined>(
    undefined
  );
  const [brief, setBrief] = useState<BriefDraft | null>(null);
  const [questions, setQuestions] = useState<BlockerQuestion[]>([]);

  useEffect(() => {
    checkApiHealth().then(setApiOnline);
  }, []);

  const handleAnalyze = async () => {
    setLoading(true);
    try {
      const data = await analyzeRequest({
        rawText,
        voiceNoteMode,
        hinglishPack,
        archetype,
      });
      setAnalyzedText(data.rawText);
      setDecisionDebtScore(data.decisionDebtScore);
      setFindings(data.findings);
      setBrief(data.brief);
      setQuestions(data.blockerQuestions);
      setSelectedFindingId(data.findings[0]?.id ?? null);
      setActiveSpan(data.findings[0]?.span);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectFinding = (id: string, span?: SourceSpan) => {
    setSelectedFindingId(id);
    setActiveSpan(span);
  };

  const handleStatusChange = (id: string, status: FindingStatus) => {
    setFindings((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status } : f))
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111]">
      <Header apiOnline={apiOnline} decisionDebtScore={decisionDebtScore} />

      <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 p-4 md:p-6 lg:grid-cols-12">
        {/* Left Split Pane: Ingest + Pinned Evidence */}
        <div className="space-y-4 lg:col-span-5">
          <RequestInputPanel
            rawText={rawText}
            setRawText={setRawText}
            voiceNoteMode={voiceNoteMode}
            setVoiceNoteMode={setVoiceNoteMode}
            hinglishPack={hinglishPack}
            setHinglishPack={setHinglishPack}
            archetype={archetype}
            setArchetype={setArchetype}
            onAnalyze={handleAnalyze}
            loading={loading}
          />
          <SourceEvidenceViewer
            rawText={analyzedText}
            activeSpan={activeSpan}
          />
        </div>

        {/* Right Split Pane: Findings + Brief Editor + Outreach */}
        <div className="space-y-4 lg:col-span-7">
          <ScopeFindingsPanel
            findings={findings}
            selectedId={selectedFindingId}
            onSelect={handleSelectFinding}
            onStatusChange={handleStatusChange}
          />
          <BriefEditorPanel brief={brief} setBrief={setBrief} />
          <OutreachComposer questions={questions} />
        </div>
      </main>
    </div>
  );
}