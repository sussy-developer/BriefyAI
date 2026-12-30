import { useEffect, useState } from "react";
import { Header } from "@/components/layout/Header";
import { BriefEditorPanel } from "@/features/brief/BriefEditorPanel";
import { OutreachComposer } from "@/features/brief/OutreachComposer";
import { SourceEvidenceViewer } from "@/features/evidence/SourceEvidenceViewer";
import { ScopeFindingsPanel } from "@/features/findings/ScopeFindingsPanel";
import { RequestInputPanel } from "@/features/ingest/RequestInputPanel";
import { checkHealth } from "@/lib/api";

export function App() {
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    checkHealth()
      .then(() => {
        if (active) setApiOnline(true);
      })
      .catch(() => {
        if (active) setApiOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header apiOnline={apiOnline} />
      <main className="mx-auto grid max-w-7xl gap-4 p-6 lg:grid-cols-2">
        <div className="space-y-4">
          <RequestInputPanel />
          <SourceEvidenceViewer />
        </div>
        <div className="space-y-4">
          <ScopeFindingsPanel />
          <BriefEditorPanel />
          <OutreachComposer />
        </div>
      </main>
    </div>
  );
}

export default App;
