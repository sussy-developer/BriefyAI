import { useState } from "react";
import { Check, Copy, Send } from "lucide-react";
import { BlockerQuestion, OutreachTone } from "../../types/brief";

interface OutreachComposerProps {
  questions: BlockerQuestion[];
  onPickOption: (questionId: string, option: string) => void;
}

const TONES: OutreachTone[] = [
  "WhatsApp Casual",
  "Client Email",
  "Agency Formal",
];

export function OutreachComposer({
  questions,
  onPickOption,
}: OutreachComposerProps) {
  const [tone, setTone] = useState<OutreachTone>("WhatsApp Casual");
  const [copied, setCopied] = useState(false);

  if (questions.length === 0) return null;

  const lines = questions
    .map(
      (q, i) =>
        `${i + 1}. ${q.question}${q.selected ? ` [Default: ${q.selected}]` : ""}\n   ${q.options.join(" / ")}`
    )
    .join("\n\n");

  const message =
    tone === "WhatsApp Casual"
      ? `Quick check before locking scope:\n\n${lines}`
      : tone === "Client Email"
      ? `Hi,\n\nPlease confirm these blockers before we finalize:\n\n${lines}`
      : `Please confirm the following scope prerequisites prior to kickoff:\n\n${lines}`;

  const copyMessage = () => {
    navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-[0_1px_0_#E3D6C3]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Send className="h-4 w-4 text-[#E28338]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Blocker Outreach
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          {TONES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTone(t)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                tone === t
                  ? "bg-[#F4A261] text-[#111111]"
                  : "border border-[#E3D6C3] bg-[#F3ECE1] text-[#4A433B]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 space-y-2">
        {questions.map((q) => (
          <div
            key={q.id}
            className="rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-2.5"
          >
            <p className="text-xs font-bold text-[#111111]">{q.question}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {q.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onPickOption(q.id, opt)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    q.selected === opt
                      ? "border-[#E28338] bg-[#F4A261] font-bold text-[#111111]"
                      : "border-[#E3D6C3] bg-[#FFFDF9] text-[#111111] hover:border-[#F4A261]"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <pre className="whitespace-pre-wrap rounded-xl border border-[#E3D6C3] bg-[#F3ECE1]/70 p-3 font-mono text-[11px] leading-relaxed text-[#111111]">
        {message}
      </pre>

      <div className="mt-2.5 flex justify-end">
        <button
          type="button"
          onClick={copyMessage}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E28338] bg-[#F4A261] px-3.5 py-1.5 text-xs font-bold text-[#111111] hover:bg-[#E28338]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy Outreach"}
        </button>
      </div>
    </section>
  );
}