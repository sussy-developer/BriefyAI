import { useState } from "react";
import { Copy, MessageSquare } from "lucide-react";
import { BlockerQuestion, OutreachTone } from "../../types/brief";

interface OutreachComposerProps {
  questions: BlockerQuestion[];
}

const TONES: OutreachTone[] = [
  "WhatsApp Casual",
  "Client Email",
  "Agency Formal",
];

export function OutreachComposer({ questions }: OutreachComposerProps) {
  const [tone, setTone] = useState<OutreachTone>("WhatsApp Casual");
  const [copied, setCopied] = useState(false);

  if (questions.length === 0) {
    return (
      <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            5. Blocker MCQs & 3-Tone Switcher
          </h2>
        </div>
        <p className="text-xs text-[#6B6257]">
          Copyable 3–5 A/B blocker questions formatted for WhatsApp, Email, or
          Agency Formal will appear here.
        </p>
      </section>
    );
  }

  const formatMessage = () => {
    const body = questions
      .map(
        (q, i) =>
          `${i + 1}. ${q.question}\n   ${q.options.join(" | ")}`
      )
      .join("\n\n");

    if (tone === "WhatsApp Casual") {
      return `Hey! Quick 30-sec check before we lock the quote & timeline:\n\n${body}\n\nReply with A/B/C and I'll send the brief right away!`;
    }
    if (tone === "Client Email") {
      return `Hi,\n\nThanks for sharing the project details. Before finalizing the scope and quote, could you confirm these quick items?\n\n${body}\n\nBest regards,`;
    }
    return `Dear Client,\n\nTo ensure accurate estimation and prevent scope ambiguity, please confirm the following prerequisite decisions:\n\n${body}\n\nSincerely,\nProject Scoping Team`;
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(formatMessage());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            5. Blocker MCQs & 3-Tone Switcher
          </h2>
        </div>
        <div className="flex flex-wrap gap-1">
          {TONES.map((t) => (
            <button
              key={t}
              onClick={() => setTone(t)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                tone === t
                  ? "bg-[#F4A261] text-[#111111]"
                  : "border border-[#E5DACE] bg-[#FAF8F5] text-[#111111] hover:bg-[#F5EFE6]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <pre className="whitespace-pre-wrap rounded-xl border border-[#E5DACE] bg-[#FAF8F5] p-3 font-sans text-xs leading-relaxed text-[#111111]">
        {formatMessage()}
      </pre>

      <div className="mt-2.5 flex justify-end">
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4A261] px-3.5 py-1.5 text-xs font-bold text-[#111111] hover:bg-[#EE8F45]"
        >
          <Copy className="h-3.5 w-3.5" />
          {copied ? "Copied!" : "Copy Outreach Message"}
        </button>
      </div>
    </section>
  );
}