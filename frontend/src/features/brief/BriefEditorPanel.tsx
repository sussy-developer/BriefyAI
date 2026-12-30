import { ClipboardCheck } from "lucide-react";

export function BriefEditorPanel() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <ClipboardCheck className="h-4 w-4 text-emerald-600" />
        <h2 className="text-sm font-semibold text-slate-900">4. Editable Brief & Deliverables Checklist</h2>
      </div>
      <p className="text-xs text-slate-500">
        Template module: TBC-guarded editable brief fields, deliverables checklist, and Markdown/Text/Print PDF export.
      </p>
    </section>
  );
}
