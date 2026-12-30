import { MessageSquare } from "lucide-react";

export function OutreachComposer() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-blue-600" />
        <h2 className="text-sm font-semibold text-slate-900">5. Blocker MCQs & 3-Tone Switcher</h2>
      </div>
      <p className="text-xs text-slate-500">
        Template module: Top 3–5 multiple-choice questions formatted for WhatsApp, Client Email, or Agency Formal.
      </p>
    </section>
  );
}
