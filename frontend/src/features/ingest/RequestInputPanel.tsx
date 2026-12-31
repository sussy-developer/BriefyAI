import { AlertTriangle, ArrowUpRight } from "lucide-react";
import { InputMode, ParsedMessage, SourceSpan } from "../../types/brief";

interface RequestInputPanelProps {
  rawText: string;
  setRawText: (v: string) => void;
  inputMode: InputMode;
  setInputMode: (m: InputMode) => void;
  cleanBoilerplate: boolean;
  setCleanBoilerplate: (v: boolean) => void;
  messages: ParsedMessage[];
  activeSpan?: SourceSpan;
  flaggedShorthand: string[];
  onAnalyze: () => void;
  loading: boolean;
}

const MODES: InputMode[] = ["WhatsApp Thread", "Voice Note", "Raw Text"];

export function RequestInputPanel({
  rawText,
  setRawText,
  inputMode,
  setInputMode,
  cleanBoilerplate,
  setCleanBoilerplate,
  messages,
  activeSpan,
  flaggedShorthand,
  onAnalyze,
  loading,
}: RequestInputPanelProps) {
  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0;

  const highlightText = (text: string) => {
    if (!activeSpan?.quote) return text;
    const idx = text.toLowerCase().indexOf(activeSpan.quote.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark className="rounded bg-[#F4A261]/45 px-1 py-0.5 font-semibold text-[#111111]">
          {text.slice(idx, idx + activeSpan.quote.length)}
        </mark>
        {text.slice(idx + activeSpan.quote.length)}
      </>
    );
  };

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-sm">
      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-base font-bold text-[#111111]">
              Original Request
            </h2>
            <span className="text-xs text-[#6B6257]">
              {messages.length || 0} messages · {wordCount} words
            </span>
          </div>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={loading || !rawText.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E28338] bg-[#F4A261] px-3 py-1 text-xs font-bold text-[#111111] transition hover:bg-[#E28338] disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Analyze"}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3D6C3] pb-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#F3ECE1] p-0.5">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setInputMode(m)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  inputMode === m
                    ? "bg-[#FFFDF9] text-[#111111] shadow-sm"
                    : "text-[#5A5248] hover:text-[#111111]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCleanBoilerplate(!cleanBoilerplate)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111]"
          >
            <span>Clean Boilerplate</span>
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                cleanBoilerplate ? "bg-[#F4A261]" : "bg-[#D5C3AA]"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#111111] transition ${
                  cleanBoilerplate ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste client WhatsApp thread, email, or voice-note transcript here..."
          className="mb-4 h-36 w-full resize-none rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-3 text-xs leading-relaxed text-[#111111] placeholder-[#8C8073] outline-none focus:border-[#E28338]"
        />

        {messages.length > 0 && (
          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] px-3.5 py-2.5"
              >
                <div className="mb-0.5 text-[11px] font-medium text-[#6B6257]">
                  {m.sender} · {m.timestamp}
                </div>
                <p className="text-sm leading-relaxed text-[#111111]">
                  {highlightText(m.text)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {flaggedShorthand.length > 0 && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E28338]/45 bg-[#FFF1E2] px-3 py-2 text-xs font-semibold text-[#111111]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#E28338]" />
          <span>
            Shorthand Flagged: {flaggedShorthand.join(" · ")}
          </span>
        </div>
      )}
    </section>
  );
}