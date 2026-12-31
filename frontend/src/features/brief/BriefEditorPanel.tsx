import { CheckSquare, ClipboardCopy, Download, Printer } from "lucide-react";
import { BriefDraft } from "../../types/brief";

interface BriefEditorPanelProps {
  brief: BriefDraft | null;
  setBrief: (b: BriefDraft) => void;
}

export function BriefEditorPanel({ brief, setBrief }: BriefEditorPanelProps) {
  if (!brief) {
    return (
      <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            4. Editable Brief & Deliverables Checklist
          </h2>
        </div>
        <p className="text-xs text-[#6B6257]">
          Your editable, client-ready project brief will appear here after
          analysis.
        </p>
      </section>
    );
  }

  const toggleDeliverable = (id: string) => {
    setBrief({
      ...brief,
      deliverables: brief.deliverables.map((d) =>
        d.id === id ? { ...d, done: !d.done } : d
      ),
    });
  };

  const toMarkdown = () =>
    `# ${brief.projectTitle}\n**Type:** ${brief.archetype}\n**Budget:** ${brief.budget}\n**Timeline:** ${brief.timeline}\n\n## Summary\n${brief.summary}\n\n## Deliverables\n${brief.deliverables
      .map((d) => `- [${d.done ? "x" : " "}] ${d.text}`)
      .join("\n")}`;

  const copyMarkdown = () => {
    navigator.clipboard.writeText(toMarkdown());
  };

  const downloadMarkdown = () => {
    const blob = new Blob([toMarkdown()], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${brief.projectTitle.toLowerCase().replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            4. Editable Brief & Deliverables Checklist
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={copyMarkdown}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5DACE] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:bg-[#F5EFE6]"
          >
            <ClipboardCopy className="h-3 w-3" /> Copy MD
          </button>
          <button
            onClick={downloadMarkdown}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5DACE] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:bg-[#F5EFE6]"
          >
            <Download className="h-3 w-3" /> Export
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#F4A261] px-2.5 py-1 text-[11px] font-bold text-[#111111] hover:bg-[#EE8F45]"
          >
            <Printer className="h-3 w-3" /> Print PDF
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            value={brief.budget}
            onChange={(e) => setBrief({ ...brief, budget: e.target.value })}
            className="rounded-lg border border-[#E5DACE] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#111111] outline-none focus:border-[#F4A261]"
            placeholder="Budget"
          />
          <input
            value={brief.timeline}
            onChange={(e) => setBrief({ ...brief, timeline: e.target.value })}
            className="rounded-lg border border-[#E5DACE] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#111111] outline-none focus:border-[#F4A261]"
            placeholder="Timeline"
          />
        </div>

        <textarea
          value={brief.summary}
          onChange={(e) => setBrief({ ...brief, summary: e.target.value })}
          className="h-20 w-full resize-none rounded-lg border border-[#E5DACE] bg-[#FAF8F5] p-2.5 text-xs leading-relaxed text-[#111111] outline-none focus:border-[#F4A261]"
        />

        <div className="space-y-1.5">
          {brief.deliverables.map((d) => (
            <label
              key={d.id}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E8DEC8] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111111]"
            >
              <input
                type="checkbox"
                checked={d.done}
                onChange={() => toggleDeliverable(d.id)}
                className="h-3.5 w-3.5 accent-[#F4A261]"
              />
              <span className={d.done ? "line-through opacity-60" : ""}>
                {d.text}
              </span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}