import { ArrowUpRight, SlidersHorizontal, Trash2 } from "lucide-react";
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

const PRESETS: { label: string; text: string; type: DomainArchetype }[] = [
  {
    label: "Preset 1",
    type: "Website / Landing",
    text: "[12:04, 29/12] Rahul: site urgent hai budget bare 15k. Need a modern website quickly with contact form, no blog needed.",
  },
  {
    label: "Preset 2",
    type: "Web / Mobile App",
    text: "[09:18] Client: keep it static and cheap, also add client dashboard with live billing. ASAP.",
  },
  {
    label: "Preset 3",
    type: "E-commerce Store",
    text: "Need UPI checkout, GST invoice, catalog sync. No mobile app in v1. Budget around 45k.",
  },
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
    <section className="rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-[0_1px_0_#E3D6C3]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#E28338]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Ingest Thread
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setRawText(p.text);
                setArchetype(p.type);
              }}
              className="rounded-md border border-[#E3D6C3] bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#111111] hover:border-[#F4A261] hover:bg-[#FFF1E2]"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <textarea
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        aria-label="Raw client request"
        className="h-36 w-full resize-none rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-3 font-mono text-xs leading-relaxed text-[#111111] outline-none focus:border-[#E28338] focus:bg-[#FFFDF9]"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={archetype}
            onChange={(e) => setArchetype(e.target.value as DomainArchetype)}
            className="rounded-lg border border-[#E3D6C3] bg-[#F3ECE1] px-2.5 py-1.5 text-xs font-semibold text-[#111111] outline-none focus:border-[#E28338]"
          >
            {ARCHETYPES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setVoiceNoteMode(!voiceNoteMode)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              voiceNoteMode
                ? "border-[#E28338] bg-[#FFF1E2] text-[#111111]"
                : "border-[#E3D6C3] bg-[#FAF8F5] text-[#4A433B]"
            }`}
          >
            Voice Mode
          </button>

          <button
            type="button"
            onClick={() => setHinglishPack(!hinglishPack)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              hinglishPack
                ? "border-[#E28338] bg-[#FFF1E2] text-[#111111]"
                : "border-[#E3D6C3] bg-[#FAF8F5] text-[#4A433B]"
            }`}
          >
            Hinglish
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRawText("")}
            className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] p-2 text-[#4A433B] hover:border-[#E28338] hover:text-[#111111]"
            title="Clear input"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={loading || !rawText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E28338] bg-[#F4A261] px-4 py-2 text-xs font-bold text-[#111111] transition hover:bg-[#E28338] disabled:opacity-50"
          >
            {loading ? "Auditing..." : "Verify Scope"}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}