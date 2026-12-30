import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

export function ScopeFindingsPanel() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <h2 className="text-sm font-semibold text-slate-900">3. Scope Findings & Decision Debt</h2>
        </div>
        <div className="flex gap-1.5">
          <Badge variant="confirmed">Confirmed</Badge>
          <Badge variant="unclear">Unclear</Badge>
          <Badge variant="missing">Missing · TBC</Badge>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Template module: Renders Quote-or-Block verified items, conflict flags, and human status overrides.
      </p>
    </section>
  );
}
