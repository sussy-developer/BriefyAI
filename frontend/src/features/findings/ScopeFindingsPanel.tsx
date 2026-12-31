import { Check, Copy, Download, Printer } from "lucide-react";
import { useState } from "react";
import {
  BlockerQuestion,
  BriefDraft,
  OutreachTone,
  ScopeConflict,
  ScopeFinding,
  SourceSpan,
} from "../../types/brief";

export type WorkspaceTab = "firewall" | "conflicts" | "brief" | "questions";

interface ScopeFindingsPanelProps {
  activeTab: WorkspaceTab;
  setActiveTab: (t: WorkspaceTab) => void;
  decisionHealth: number | null;
  findings: ScopeFinding[];
  conflicts: ScopeConflict[];
  brief: BriefDraft | null;
  questions: BlockerQuestion[];
  onSelectSpan: (span?: SourceSpan) => void;
  setBrief: (b: BriefDraft) => void;
  onPickQuestionOption: (questionId: string, option: string) => void;
  onNotify?: (msg: string) => void;
}

async function copyToClipboardSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ScopeFindingsPanel({
  activeTab,
  setActiveTab,
  decisionHealth,
  findings,
  conflicts,
  brief,
  questions,
  onSelectSpan,
  setBrief,
  onPickQuestionOption,
  onNotify,
}: ScopeFindingsPanelProps) {
  const [tone, setTone] = useState<OutreachTone>("WhatsApp");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const blockersCount = findings.filter((f) => f.status === "Not specified").length;
  const unclearCount = findings.filter((f) => f.status === "Unclear").length;

  const copyText = async (key: string, text: string, label = "Copied") => {
    const ok = await copyToClipboardSafe(text);
    setCopiedKey(key);
    onNotify?.(ok ? label : "Copy failed — select text manually");
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const buildClarificationText = (c: ScopeConflict) => {
    const base = (c.clarification || "").trim();
    if (base) return base;
    return `Earlier (${c.earlierTime}): "${c.earlierQuote}" vs Later (${c.laterTime}): "${c.laterQuote}". Please confirm which direction to follow.`;
  };

  const statusBadge = (status: ScopeFinding["status"]) => {
    if (status === "Confirmed") {
      return "bg-emerald-50/85 text-emerald-950 border-emerald-700/20";
    }
    if (status === "Unclear") {
      return "bg-[#FFF1E2]/90 text-[#7C2D12] border-[#E28338]/45";
    }
    return "bg-[#F3ECE1]/85 text-[#3B342D] border-[#D5C3AA]";
  };

  const mcqLines = questions
    .map(
      (q, i) =>
        `${i + 1}. ${q.question}${q.selected ? ` [Selected: ${q.selected}]` : ""}`
    )
    .join("\n");

  const formattedOutreach =
    tone === "WhatsApp"
      ? `Hey! Quick check before locking scope:\n\n${mcqLines}`
      : tone === "Email"
      ? `Hi,\n\nPlease confirm these quick details before we finalize the quote:\n\n${mcqLines}`
      : `Please confirm the following prerequisites prior to kickoff:\n\n${mcqLines}`;

  const downloadBriefMd = () => {
    if (!brief) return;
    const md = [
      `# ${brief.projectTitle}`,
      `- Budget: ${brief.budget}`,
      `- Timeline: ${brief.timeline}`,
      `- Hosting Owner: ${brief.hostingOwner}`,
      ``,
      brief.summary,
      ``,
      ...brief.deliverables.map(
        (d) => `- [${d.done ? "x" : " "}] ${d.text} (${d.owner})`
      ),
    ].join("\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "briefready-draft.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="flex h-full flex-col justify-between rounded-3xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/72 p-4 shadow-[0_14px_40px_rgba(17,17,17,0.06)] backdrop-blur-xl">
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-5 border-b border-[#E3D6C3]/75">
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
              onClick={() => setActiveTab(id)}
              className={`border-b-2 pb-2.5 text-xs font-bold transition ${
                activeTab === id
                  ? "border-[#F4A261] text-[#111111]"
                  : "border-transparent text-[#6B6257] hover:text-[#111111]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === "firewall" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E3D6C3]/80 bg-[#FAF8F5]/75 p-4 backdrop-blur-md">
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
                  <span className="rounded-full border border-[#E3D6C3] bg-[#F3ECE1]/85 px-2.5 py-0.5 text-[#111111]">
                    {blockersCount} Blockers
                  </span>
                  <span className="rounded-full border border-[#E28338]/40 bg-[#FFF1E2]/85 px-2.5 py-0.5 text-[#7C2D12]">
                    {unclearCount} Unclear
                  </span>
                  <span className="rounded-full border border-red-700/20 bg-[#FDECEC]/85 px-2.5 py-0.5 text-[#7F1D1D]">
                    {conflicts.length} Conflict
                  </span>
                </div>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E3D6C3]/80">
                <div
                  className="h-full rounded-full bg-[#F4A261] transition-all"
                  style={{ width: `${decisionHealth ?? 0}%` }}
                />
              </div>
            </div>

            {findings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5]/65 p-6 text-center text-xs text-[#6B6257] backdrop-blur-md">
                Paste a client request on the left and click <strong>Analyze</strong>.
              </div>
            ) : (
              <div className="divide-y divide-[#E3D6C3]/70 overflow-hidden rounded-2xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/75 backdrop-blur-md">
                {findings.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectSpan(f.span)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#FAF8F5]/90"
                  >
                    <span
                      className={`mt-0.5 shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${statusBadge(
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
              <div className="rounded-2xl border border-[#E28338]/55 bg-[#FFF1E2]/65 p-4 backdrop-blur-md">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#111111]">
                      Potential Requirement Conflict
                    </span>
                    <span className="rounded-full bg-[#FDECEC]/90 px-2 py-0.5 text-[10px] font-bold text-[#7F1D1D]">
                      Review needed
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("conflicts")}
                    className="text-[11px] font-bold text-[#111111] underline"
                  >
                    Open Conflicts Tab
                  </button>
                </div>
                {conflicts.map((c) => {
                  const key = `firewall-conflict-${c.id}`;
                  const isCopied =
                    copiedKey === key || copiedKey === `conflict-${c.id}`;
                  return (
                    <div key={c.id}>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="rounded-xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/85 p-3 backdrop-blur-md">
                          <p className="text-[10px] font-bold uppercase text-[#6B6257]">
                            Earlier Statement ({c.earlierTime})
                          </p>
                          <p className="mt-1 text-xs font-medium text-[#111111]">
                            “{c.earlierQuote}”
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/85 p-3 backdrop-blur-md">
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
                          “{buildClarificationText(c)}”
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              key,
                              buildClarificationText(c),
                              "Clarification copied"
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#E3D6C3]/85 bg-[#FFFDF9]/85 px-2.5 py-1 text-[11px] font-semibold text-[#111111] backdrop-blur-md hover:border-[#F4A261]"
                        >
                          {isCopied ? (
                            <Check className="h-3 w-3 text-emerald-700" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {isCopied ? "Copied Clarification" : "Copy Clarification"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "conflicts" && (
          <div className="space-y-3">
            {conflicts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5]/65 p-6 text-center text-xs text-[#6B6257] backdrop-blur-md">
                No requirement conflicts detected in this thread.
              </div>
            ) : (
              conflicts.map((c) => {
                const key = `conflict-${c.id}`;
                const isCopied =
                  copiedKey === key || copiedKey === `firewall-conflict-${c.id}`;
                const clarificationText = buildClarificationText(c);
                return (
                  <div
                    key={c.id}
                    className="space-y-3 rounded-2xl border border-[#E28338]/55 bg-[#FFF1E2]/65 p-4 backdrop-blur-md"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-[#111111]">{c.title}</p>
                      <span className="rounded-full bg-[#FDECEC]/90 px-2.5 py-0.5 text-[10px] font-bold text-[#7F1D1D]">
                        Review needed
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/85 p-3">
                        <p className="text-[10px] font-bold uppercase text-[#6B6257]">
                          Earlier ({c.earlierTime})
                        </p>
                        <p className="mt-1 text-xs font-semibold text-[#111111]">
                          “{c.earlierQuote}”
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/85 p-3">
                        <p className="text-[10px] font-bold uppercase text-[#6B6257]">
                          Later ({c.laterTime})
                        </p>
                        <p className="mt-1 text-xs font-semibold text-[#111111]">
                          “{c.laterQuote}”
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs italic text-[#111111]">
                        {clarificationText}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(key, clarificationText, "Clarification copied")
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E28338]/80 bg-[#F4A261]/95 px-3 py-1 text-[11px] font-bold text-[#111111] hover:bg-[#E28338]"
                      >
                        {isCopied ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {isCopied ? "Copied Clarification" : "Copy Clarification"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "brief" && (
          <div className="space-y-3">
            {!brief ? (
              <div className="rounded-2xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5]/65 p-6 text-center text-xs text-[#6B6257] backdrop-blur-md">
                Run Analyze first to generate the editable Draft Brief.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#111111]">
                    {brief.projectTitle}
                  </h3>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={downloadBriefMd}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E3D6C3]/85 bg-[#FAF8F5]/80 px-2.5 py-1 text-xs font-semibold backdrop-blur-md"
                    >
                      <Download className="h-3.5 w-3.5" /> Export MD
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F4A261]/95 px-2.5 py-1 text-xs font-bold text-[#111111]"
                    >
                      <Printer className="h-3.5 w-3.5" /> Print PDF
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    value={brief.budget}
                    onChange={(e) => setBrief({ ...brief, budget: e.target.value })}
                    className="rounded-xl border border-[#E3D6C3]/85 bg-[#FAF8F5]/75 px-3 py-2 text-xs font-semibold text-[#111111] backdrop-blur-md"
                  />
                  <input
                    value={brief.timeline}
                    onChange={(e) => setBrief({ ...brief, timeline: e.target.value })}
                    className="rounded-xl border border-[#E3D6C3]/85 bg-[#FAF8F5]/75 px-3 py-2 text-xs font-semibold text-[#111111] backdrop-blur-md"
                  />
                  <input
                    value={brief.hostingOwner}
                    onChange={(e) =>
                      setBrief({ ...brief, hostingOwner: e.target.value })
                    }
                    className="rounded-xl border border-[#E3D6C3]/85 bg-[#FAF8F5]/75 px-3 py-2 text-xs font-semibold text-[#111111] backdrop-blur-md"
                  />
                </div>
                <textarea
                  value={brief.summary}
                  onChange={(e) => setBrief({ ...brief, summary: e.target.value })}
                  className="h-24 w-full rounded-xl border border-[#E3D6C3]/85 bg-[#FAF8F5]/75 p-3 text-xs text-[#111111] backdrop-blur-md"
                />
                <div className="space-y-1.5">
                  {brief.deliverables.map((d) => (
                    <label
                      key={d.id}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E3D6C3]/80 bg-[#FAF8F5]/75 px-3 py-2 text-xs text-[#111111] backdrop-blur-md"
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
                      <span className="rounded bg-[#F3ECE1]/90 px-2 py-0.5 text-[10px] font-semibold">
                        {d.owner}
                      </span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "questions" && (
          <div className="space-y-3">
            {questions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5]/65 p-6 text-center text-xs text-[#6B6257] backdrop-blur-md">
                Run Analyze first to generate Client MCQ Questions.
              </div>
            ) : (
              <>
                {questions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-[#E3D6C3]/80 bg-[#FAF8F5]/75 p-3 backdrop-blur-md"
                  >
                    <p className="text-xs font-bold text-[#111111]">{q.question}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {q.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onPickQuestionOption(q.id, opt)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            q.selected === opt
                              ? "border-[#E28338] bg-[#F4A261] text-[#111111]"
                              : "border-[#E3D6C3] bg-[#FFFDF9]/85 text-[#111111]"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <pre className="whitespace-pre-wrap rounded-2xl border border-[#E3D6C3]/80 bg-[#F3ECE1]/75 p-3 font-sans text-xs text-[#111111] backdrop-blur-md">
                  {formattedOutreach}
                </pre>
              </>
            )}
          </div>
        )}
      </div>

      {questions.length > 0 && (
        <div className="mt-4 rounded-2xl border border-[#E3D6C3]/80 bg-[#FAF8F5]/75 p-3 backdrop-blur-md">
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
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    tone === t
                      ? "bg-[#F4A261] text-[#111111]"
                      : "border border-[#E3D6C3] bg-[#FFFDF9]/80 text-[#5A5248]"
                  }`}
                >
                  {t}
                </button>
              ))}
              <button
                type="button"
                onClick={() => copyText("mcq", formattedOutreach, "MCQ copied")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E3D6C3] bg-[#FFFDF9]/85 px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:border-[#F4A261]"
              >
                {copiedKey === "mcq" ? (
                  <Check className="h-3 w-3 text-emerald-700" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedKey === "mcq" ? "Copied" : "Copy"}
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