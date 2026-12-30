import { FileText } from "lucide-react";

export function RequestInputPanel() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <FileText className="h-4 w-4 text-slate-700" />
        <h2 className="text-sm font-semibold text-slate-900">1. Raw Client Request Input</h2>
      </div>
      <p className="text-xs text-slate-500">
        Template module: WhatsApp/email paste area, Voice-Note Mode toggle, Hinglish rule pack toggle, and Archetype selector.
      </p>
    </section>
  );
}
