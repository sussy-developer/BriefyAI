import { Check, Copy } from "lucide-react";
import { useState } from "react";
import {
  BlockerQuestion,
  BriefDraft,
  OutreachTone,
  ScopeConflict,
  ScopeFinding,
  SourceSpan,
} from "../../types/brief";

interface ScopeFindingsPanelProps {
  decisionHealth: number | null;
  findings: ScopeFinding[];
  conflicts: ScopeConflict[];
  brief: BriefDraft | null;
  questions: BlockerQuestion[];
  onSelectSpan: (span?: SourceSpan) => void;
  setBrief: (b: BriefDraft) => void;
}

type RightTab = "firewall" | "conflicts" | "brief" | "questions";

export function ScopeFindingsPanel({
  decisionHealth,
  findings,
  conflicts,
  brief,
  questions,
  onSelectSpan,
  setBrief,
}: ScopeFindingsPanelProps) {
  const [tab, setTab] = useState<RightTab>("firewall");
  const [tone, setTone] = useState<OutreachTone>("WhatsApp");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const blockersCount = findings.filter((f) => f.status === "Not specified").length;
  const unclearCount = findings.filter((f) => f.status === "Unclear").length;

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const statusBadge = (status: ScopeFinding["status"]) => {
    if (status === "Confirmed") {
      return "bg-emerald-50 text-emerald-950 border-emerald-700/20";
    }
    if (status === "Unclear") {
      return "bg-[#FFF1E2] text-[#7C2D12] border-[#E28338]/45";
    }
    return "bg-[#F3ECE1] text-[#3B342D] border-[#D5C3AA]";
  };

  const mcqPreview = questions
    .map((q, i) => `${i + 1}. ${q.question}`)
    .join("\n");

  const formattedOutreach =
    tone === "WhatsApp"
      ? `Hey! Quick check before locking scope:\n\n${mcqPreview}`
      : tone === "Email"
      ? `Hi,\n\nPlease confirm these quick details before we finalize the quote:\n\n${mcqPreview}`
      : `Please confirm the following prerequisites prior to kickoff:\n\n${mcqPreview}`;

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-sm">
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-5 border-b border-[#E3D6C3]">
          {(
            [
              ["firewall", "Assumption Firewall"],
              ["conflicts", `Conflicts (${conflicts.length})`],
              ["brief", "Draft Brief"],
              ["questions", "Client Questions"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`border-b-2 pb-2.5 text-xs font-bold transition ${
                tab === id
                  ? "border-[#F4A261] text-[#111111]"
                  : "border-transparent text-[#6B6257] hover:text-[#111111]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "firewall" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#6B6257]">
                    Project Decision Health
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold text-[#111111]">
                    {decisionHealth ?? 0}/100
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full border border-[#E3D6C3] bg-[#F3ECE1] px-2.5 py-0.5 text-[#111111]">
                    {blockersCount} Blockers
                  </span>
                  <span className="rounded-full border border-[#E28338]/40 bg-[#FFF1E2] px-2.5 py-0.5 text-[#7C2D12]">
                    {unclearCount} Unclear
                  </span>
                  <span className="rounded-full border border-red-700/20 bg-[#FDECEC] px-2.5 py-0.5 text-[#7F1D1D]">
                    {conflicts.length} Conflict
                  </span>
                </div>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E3D6C3]">
                <div
                  className="h-full rounded-full bg-[#F4A261] transition-all"
                  style={{ width: `${decisionHealth ?? 0}%` }}
                />
              </div>
            </div>

            {findings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5] p-6 text-center text-xs text-[#6B6257]">
                Paste a client request on the left and click <strong>Analyze</strong>.
              </div>
            ) : (
              <div className="divide-y divide-[#E3D6C3] rounded-xl border border-[#E3D6C3] bg-[#FFFDF9]">
                {findings.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectSpan(f.span)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#FAF8F5]"
                  >
                    <span
                      className={`mt-0.5 shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusBadge(
                        f.status
                      )}`}
                    >
                      {f.status}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111111]">
                        {f.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#6B6257]">
                        {f.span?.quote ? `“${f.span.quote}”` : f.note}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {conflicts.length > 0 && (
              <div className="rounded-xl border border-[#E28338]/50 bg-[#FFF1E2]/45 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <span className="text-xs font-bold text-[#111111]">
                    Potential Requirement Conflict
                  </span>
                  <span className="rounded-full bg-[#FDECEC] px-2 py-0.5 text-[10px] font-bold text-[#7F1D1D]">
                    Review needed
                  </span>
                </div>
                {conflicts.map((c) => (
                  <div key={c.id}>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-lg border border-[#E3D6C3] bg-[#FFFDF9] p-3">
                        <p className="text-[10px] font-bold uppercase text-[#6B6257]">
                          Earlier Statement ({c.earlierTime})
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#111111]">
                          “{c.earlierQuote}”
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E3D6C3] bg-[#FFFDF9] p-3">
                        <p className="text-[10px] font-bold uppercase text-[#6B6257]">
                          Later Statement ({c.laterTime})
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#111111]">
                          “{c.laterQuote}”
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs italic text-[#3B342D]">
                        “{c.clarification}”
                      </p>
                      <button
                        type="button"
                        onClick={() => copyText(c.id, c.clarification)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E3D6C3] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:border-[#F4A261]"
                      >
                        {copiedKey === c.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy Clarification
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "conflicts" && (
          <div className="space-y-3">
            {conflicts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5] p-6 text-center text-xs text-[#6B6257]">
                No requirement conflicts detected.
              </div>
            ) : (
              conflicts.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#E28338]/50 bg-[#FFF1E2]/45 p-4"
                >
                  <p className="text-sm font-bold text-[#111111]">{c.title}</p>
                  <p className="mt-1 text-xs text-[#3B342D]">{c.clarification}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "brief" && brief && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                value={brief.budget}
                onChange={(e) => setBrief({ ...brief, budget: e.target.value })}
                className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#111111]"
              />
              <input
                value={brief.timeline}
                onChange={(e) => setBrief({ ...brief, timeline: e.target.value })}
                className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#111111]"
              />
              <input
                value={brief.hostingOwner}
                onChange={(e) =>
                  setBrief({ ...brief, hostingOwner: e.target.value })
                }
                className="rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#111111]"
              />
            </div>
            <textarea
              value={brief.summary}
              onChange={(e) => setBrief({ ...brief, summary: e.target.value })}
              className="h-24 w-full rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] p-3 text-xs text-[#111111]"
            />
            <div className="space-y-1.5">
              {brief.deliverables.map((d) => (
                <label
                  key={d.id}
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E3D6C3] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111111]"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={d.done}
                      onChange={() =>
                        setBrief({
                          ...brief,
                          deliverables: brief.deliverables.map((x) =>
                            x.id === d.id ? { ...x, done: !x.done } : x
                          ),
                        })
                      }
                      className="accent-[#F4A261]"
                    />
                    <span className={d.done ? "line-through opacity-60" : ""}>
                      {d.text}
                    </span>
                  </span>
                  <span className="rounded bg-[#F3ECE1] px-2 py-0.5 text-[10px] font-semibold">
                    {d.owner}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {tab === "questions" && (
          <pre className="whitespace-pre-wrap rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-4 font-sans text-xs leading-relaxed text-[#111111]">
            {questions.length > 0
              ? formattedOutreach
              : "Run Analyze to generate 3–5 blocker MCQ questions."}
          </pre>
        )}
      </div>

      {questions.length > 0 && (
        <div className="mt-4 rounded-xl border border-[#E3D6C3] bg-[#FAF8F5] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#111111]">
              Client MCQ Questions (Draft)
            </span>
            <div className="flex items-center gap-1.5">
              {(["WhatsApp", "Email", "Formal"] as OutreachTone[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTone(t)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    tone === t
                      ? "bg-[#F4A261] text-[#111111]"
                      : "border border-[#E3D6C3] bg-[#FFFDF9] text-[#5A5248]"
                  }`}
                >
                  {t}
                </button>
              ))}
              <button
                type="button"
                onClick={() => copyText("mcq", formattedOutreach)}
                className="inline-flex items-center gap-1 rounded-md border border-[#E3D6C3] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:border-[#F4A261]"
              >
                {copiedKey === "mcq" ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                Copy
              </button>
            </div>
          </div>
          <p className="mt-1.5 truncate text-xs text-[#5A5248]">
            1. {questions[0].question}
          </p>
        </div>
      )}
    </section>
  );
}