import { Crosshair } from "lucide-react";
import { SourceSpan } from "../../types/brief";

interface SourceEvidenceViewerProps {
  rawText: string;
  cleanedText: string;
  activeSpan?: SourceSpan;
  showCleaned: boolean;
  onToggleCleaned: (v: boolean) => void;
}

export function SourceEvidenceViewer({
  rawText,
  cleanedText,
  activeSpan,
  showCleaned,
  onToggleCleaned,
}: SourceEvidenceViewerProps) {
  const source = showCleaned ? cleanedText : rawText;

  const renderBody = () => {
    if (!source) return null;
    if (!activeSpan) return source;
    const { start, end } = activeSpan;
    if (start < 0 || end > source.length || start >= end) return source;

    return (
      <>
        {source.slice(0, start)}
        <mark className="rounded bg-[#F4A261]/55 px-1 py-0.5 font-semibold text-[#111111] outline-1 outline-[#E28338]">
          {source.slice(start, end)}
        </mark>
        {source.slice(end)}
      </>
    );
  };

  return (
    <section className="rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-[0_1px_0_#E3D6C3]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-[#E28338]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Span Provenance
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {activeSpan && (
            <span className="rounded bg-[#FFF1E2] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#7C2D12]">
              {activeSpan.start}:{activeSpan.end}
            </span>
          )}
          <button
            type="button"
            onClick={() => onToggleCleaned(!showCleaned)}
            className="rounded-md border border-[#E3D6C3] bg-[#F3ECE1] px-2 py-0.5 text-[11px] font-semibold text-[#111111] hover:border-[#F4A261]"
          >
            {showCleaned ? "Cleaned" : "Raw"}
          </button>
        </div>
      </div>

      <div className="min-h-[140px] max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-3.5 font-mono text-xs leading-relaxed text-[#111111]">
        {source ? renderBody() : "—"}
      </div>
    </section>
  );
}