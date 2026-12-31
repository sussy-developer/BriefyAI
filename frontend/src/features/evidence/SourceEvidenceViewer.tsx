import { Quote } from "lucide-react";
import { SourceSpan } from "../../types/brief";

interface SourceEvidenceViewerProps {
  rawText: string;
  activeSpan?: SourceSpan;
}

export function SourceEvidenceViewer({
  rawText,
  activeSpan,
}: SourceEvidenceViewerProps) {
  if (!rawText.trim()) {
    return (
      <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <Quote className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            2. Pinned Source & Verbatim Highlighter
          </h2>
        </div>
        <p className="text-xs text-[#6B6257]">
          Run Quote-or-Block on a client message, then click any finding card on
          the right to highlight its exact verbatim span here.
        </p>
      </section>
    );
  }

  const renderHighlighted = () => {
    if (!activeSpan) return rawText;
    const { start, end } = activeSpan;
    if (start < 0 || end > rawText.length || start >= end) return rawText;
    return (
      <>
        {rawText.slice(0, start)}
        <mark className="rounded bg-[#FDE4CF] px-0.5 text-[#111111] ring-1 ring-[#F4A261]">
          {rawText.slice(start, end)}
        </mark>
        {rawText.slice(end)}
      </>
    );
  };

  return (
    <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Quote className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            2. Pinned Source & Verbatim Highlighter
          </h2>
        </div>
        {activeSpan && (
          <span className="text-[11px] font-medium text-[#9A3412]">
            Offset [{activeSpan.start}:{activeSpan.end}]
          </span>
        )}
      </div>
      <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E5DACE] bg-[#FAF8F5] p-3 text-sm leading-relaxed text-[#111111]">
        {renderHighlighted()}
      </div>
    </section>
  );
}