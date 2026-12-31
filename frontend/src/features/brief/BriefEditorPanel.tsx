import { Check, Copy, Download, FileSpreadsheet, Plus, Printer } from "lucide-react";
import { useState } from "react";
import { BriefDraft, DeliverableItem } from "../../types/brief";

interface BriefEditorPanelProps {
  brief: BriefDraft | null;
  setBrief: (b: BriefDraft) => void;
}

export function BriefEditorPanel({ brief, setBrief }: BriefEditorPanelProps) {
  const [newItem, setNewItem] = useState("");
  const [copied, setCopied] = useState(false);

  if (!brief) return null;

  const doneCount = brief.deliverables.filter((d) => d.done).length;

  const toggleItem = (id: string) => {
    setBrief({
      ...brief,
      deliverables: brief.deliverables.map((d) =>
        d.id === id ? { ...d, done: !d.done } : d
      ),
    });
  };

  const addItem = () => {
    const trimmed = newItem.trim();
    if (!trimmed) return;
    const item: DeliverableItem = {
      id: `d-${Date.now()}`,
      text: trimmed,
      owner: "TBC",
      done: false,
    };
    setBrief({ ...brief, deliverables: [...brief.deliverables, item] });
    setNewItem("");
  };

  const markdown = [
    `# ${brief.projectTitle}`,
    `- Archetype: ${brief.archetype}`,
    `- Budget: ${brief.budget}`,
    `- Timeline: ${brief.timeline}`,
    `- Hosting / DNS Owner: ${brief.hostingOwner}`,
    ``,
    `## Summary`,
    brief.summary,
    ``,
    `## Deliverables (${doneCount}/${brief.deliverables.length})`,
    ...brief.deliverables.map(
      (d) => `- [${d.done ? "x" : " "}] ${d.text} (${d.owner})`
    ),
  ].join("\n");

  const copyMd = () => {
    navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const downloadMd = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "briefready-scope.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-[0_1px_0_#E3D6C3]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-[#E28338]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Brief Sheet
          </span>
          <span className="rounded bg-[#F3ECE1] px-2 py-0.5 font-mono text-[11px] font-semibold">
            {doneCount}/{brief.deliverables.length} ready
          </span>
        </div>

        <div className="no-print flex items-center gap-1.5">
          <button
            type="button"
            onClick={copyMd}
            className="inline-flex items-center gap-1 rounded-md border border-[#E3D6C3] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold hover:border-[#F4A261]"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "MD"}
          </button>
          <button
            type="button"
            onClick={downloadMd}
            className="inline-flex items-center gap-1 rounded-md border border-[#E3D6C3] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold hover:border-[#F4A261]"
          >
            <Download className="h-3 w-3" /> Export
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-md border border-[#E28338] bg-[#F4A261] px-2.5 py-1 text-[11px] font-bold text-[#111111] hover:bg-[#E28338]"
          >
            <Printer className="h-3 w-3" /> PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input
          value={brief.budget}
          onChange={(e) => setBrief({ ...brief, budget: e.target.value })}
          className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#111111] outline-none focus:border-[#E28338]"
        />
        <input
          value={brief.timeline}
          onChange={(e) => setBrief({ ...brief, timeline: e.target.value })}
          className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#111111] outline-none focus:border-[#E28338]"
        />
        <input
          value={brief.hostingOwner}
          onChange={(e) => setBrief({ ...brief, hostingOwner: e.target.value })}
          className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#111111] outline-none focus:border-[#E28338]"
        />
      </div>

      <textarea
        value={brief.summary}
        onChange={(e) => setBrief({ ...brief, summary: e.target.value })}
        className="mt-2.5 h-16 w-full resize-none rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] p-2.5 text-xs leading-relaxed text-[#111111] outline-none focus:border-[#E28338]"
      />

      <div className="mt-3 space-y-1.5">
        {brief.deliverables.map((d) => (
          <div
            key={d.id}
            onClick={() => toggleItem(d.id)}
            className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-2 text-xs hover:border-[#F4A261]"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-4 w-4 items-center justify-center rounded border ${
                  d.done
                    ? "border-[#E28338] bg-[#F4A261] text-[#111111]"
                    : "border-[#CBB9A1] bg-[#FFFDF9]"
                }`}
              >
                {d.done && <Check className="h-3 w-3" />}
              </span>
              <span className={d.done ? "line-through opacity-60" : ""}>
                {d.text}
              </span>
            </div>
            <span className="rounded bg-[#F3ECE1] px-2 py-0.5 font-mono text-[10px] font-semibold">
              {d.owner}
            </span>
          </div>
        ))}
      </div>

      <div className="no-print mt-2.5 flex gap-2">
        <input
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addItem()}
          placeholder="Add deliverable item..."
          className="flex-1 rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-1.5 text-xs text-[#111111] outline-none focus:border-[#E28338]"
        />
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E3D6C3] bg-[#F3ECE1] px-3 py-1.5 text-xs font-bold hover:border-[#F4A261]"
        >
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>
    </section>
  );
}