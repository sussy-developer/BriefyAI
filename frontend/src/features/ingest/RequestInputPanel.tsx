import { FileText, Sparkles } from "lucide-react";
import { DomainArchetype } from "../../types/brief";

interface RequestInputPanelProps {
  rawText: string;
  setRawText: (v: string) => void;
  voiceNoteMode: boolean;
  setVoiceNoteMode: (v: boolean) => void;
  hinglishPack: boolean;
  setHinglishPack: (v: boolean) => void;
  archetype: DomainArchetype;
  setArchetype: (v: DomainArchetype) => void;
  onAnalyze: () => void;
  loading: boolean;
}

const ARCHETYPES: DomainArchetype[] = [
  "Website / Landing",
  "E-commerce Store",
  "Web / Mobile App",
  "Redesign / Bug Fix",
];

export function RequestInputPanel({
  rawText,
  setRawText,
  voiceNoteMode,
  setVoiceNoteMode,
  hinglishPack,
  setHinglishPack,
  archetype,
  setArchetype,
  onAnalyze,
  loading,
}: RequestInputPanelProps) {
  return (
    <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            1. Raw Client Request Input
          </h2>
        </div>
        <select
          value={archetype}
          onChange={(e) => setArchetype(e.target.value as DomainArchetype)}
          className="rounded-lg border border-[#E5DACE] bg-[#FAF8F5] px-2.5 py-1 text-xs font-medium text-[#111111] outline-none focus:border-[#F4A261]"
        >
          {ARCHETYPES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      <textarea
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder="Paste WhatsApp export, client email, or voice-note transcript here..."
        className="h-40 w-full resize-none rounded-xl border border-[#E5DACE] bg-[#FAF8F5] p-3 text-sm leading-relaxed text-[#111111] placeholder-[#8C8073] outline-none focus:border-[#F4A261] focus:ring-2 focus:ring-[#F4A261]/25"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#111111]">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={voiceNoteMode}
              onChange={(e) => setVoiceNoteMode(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D6C7B2] accent-[#F4A261]"
            />
            Voice-Note Mode
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={hinglishPack}
              onChange={(e) => setHinglishPack(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D6C7B2] accent-[#F4A261]"
            />
            Hinglish / Shorthand Pack
          </label>
        </div>

        <button
          onClick={onAnalyze}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4A261] px-4 py-2 text-xs font-bold text-[#111111] shadow-sm transition hover:bg-[#EE8F45] disabled:opacity-60"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {loading ? "Verifying..." : "Run Quote-or-Block"}
        </button>
      </div>
    </section>
  );
}