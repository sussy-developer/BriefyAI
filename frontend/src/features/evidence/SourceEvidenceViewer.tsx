import { Quote } from "lucide-react";

export function SourceEvidenceViewer() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <Quote className="h-4 w-4 text-slate-700" />
        <h2 className="text-sm font-semibold text-slate-900">2. Pinned Source & Verbatim Highlighter</h2>
      </div>
      <p className="text-xs text-slate-500">
        Template module: Displays HTML-escaped original request alongside click-to-highlight verbatim character spans.
      </p>
    </section>
  );
}
