import type {
  AnalyzeResponse,
  FindingItem,
  OutreachTone,
  ProjectArchetype,
} from "../../types/api";

const ARCHETYPE_LABELS: Record<ProjectArchetype, string> = {
  website: "Website / Landing Page",
  ecommerce: "E-commerce Store",
  app: "Web / Mobile App",
  redesign: "Redesign / Bug Fix",
};

const TONE_LABELS: Record<OutreachTone, string> = {
  whatsapp: "WhatsApp Casual",
  email: "Client Email",
  formal: "Agency Formal",
};

const CONFIRMED_DELIVERABLE_RE = /\(Confirmed\)\s*$/i;

interface PrintableBriefSheetProps {
  analysis: AnalyzeResponse;
  selectedTone: OutreachTone;
}

function PrintableFindingList({
  title,
  emptyLabel,
  items,
  accentClass,
}: {
  title: string;
  emptyLabel: string;
  items: FindingItem[];
  accentClass: string;
}) {
  return (
    <section className="mt-5">
      <h2
        className={`print-heading border-b pb-1.5 text-sm font-bold tracking-tight uppercase ${accentClass}`}
      >
        {title} ({items.length})
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">{emptyLabel}</p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {items.map((item) => {
            const tag = item.is_conflict
              ? "CONFLICT"
              : item.category === "exclusion"
                ? "EXCLUDED"
                : item.category.toUpperCase();
            return (
              <li
                key={item.id}
                className="print-avoid-break rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    <span className="mr-1.5 inline-block rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                      {tag}
                    </span>
                    {item.summary}
                  </p>
                  {item.evidence && (
                    <span className="font-mono text-[10px] text-slate-500">
                      chars {item.evidence.start}–{item.evidence.end}
                    </span>
                  )}
                </div>
                {item.evidence && (
                  <p className="mt-1 border-l-2 border-indigo-400 pl-2 font-mono text-[11px] text-slate-700">
                    &ldquo;{item.evidence.quote}&rdquo;
                    {(item.evidence.sender || item.evidence.timestamp) && (
                      <span className="ml-1.5 text-[10px] text-slate-500">
                        ({[item.evidence.sender, item.evidence.timestamp]
                          .filter(Boolean)
                          .join(" · ")})
                      </span>
                    )}
                  </p>
                )}
                {item.risk_reason && (
                  <p className="mt-1 text-[11px] text-slate-600">
                    {item.risk_reason}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function PrintableBriefSheet({
  analysis,
  selectedTone,
}: PrintableBriefSheetProps) {
  const { brief, decision_debt: debt } = analysis;
  const healthScore = Math.max(0, 100 - debt.score);
  const outreachText = (analysis.outreach_by_tone[selectedTone] ?? "").trim();

  return (
    <article
      aria-label="Printable project brief document"
      className="print-only hidden bg-white text-slate-900"
    >
      <header className="border-b-2 border-slate-900 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
          <span>BriefReady · Quote-Verified Scope Brief</span>
          <span>{ARCHETYPE_LABELS[brief.archetype]}</span>
        </div>
        <h1 className="font-display mt-1.5 text-2xl font-semibold text-slate-950">
          {brief.title}
        </h1>

        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          <span className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold">
            Decision Debt: {debt.score}/100 ({debt.blocker_count} blockers)
          </span>
          <span className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold">
            Scope Health: {healthScore}%
          </span>
          <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
            Confirmed: {brief.confirmed_items.length}
          </span>
          <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
            Unclear / Conflict: {brief.unclear_items.length}
          </span>
          <span className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 font-semibold text-rose-900">
            Missing (TBC): {brief.missing_items.length}
          </span>
        </div>

        {debt.top_risks.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
            <span className="font-bold">Top Scope Risks: </span>
            {debt.top_risks.join(" • ")}
          </div>
        )}
      </header>

      <section className="mt-5">
        <h2 className="print-heading border-b border-slate-300 pb-1.5 text-sm font-bold tracking-tight text-slate-900 uppercase">
          Deliverables Checklist ({brief.deliverables.length})
        </h2>
        {brief.deliverables.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            To be confirmed once initial requirements are finalized.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-1.5 text-xs">
            {brief.deliverables.map((entry, idx) => {
              const confirmed = CONFIRMED_DELIVERABLE_RE.test(entry.trim());
              return (
                <li
                  key={`${idx}-${entry}`}
                  className="print-avoid-break flex items-baseline gap-2"
                >
                  <span className="font-mono font-bold text-slate-700">
                    {confirmed ? "[✓]" : "[ ]"}
                  </span>
                  <span>{entry}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PrintableFindingList
        title="Confirmed Requirements & Exclusions"
        emptyLabel="No verified confirmed requirements yet."
        items={brief.confirmed_items}
        accentClass="border-emerald-300 text-emerald-950"
      />

      <PrintableFindingList
        title="Unclear & Conflicting Items"
        emptyLabel="No unclear or conflicting items flagged."
        items={brief.unclear_items}
        accentClass="border-amber-300 text-amber-950"
      />

      <PrintableFindingList
        title="Missing Decisions (To Be Confirmed)"
        emptyLabel="No missing scope decisions detected."
        items={brief.missing_items}
        accentClass="border-rose-300 text-rose-950"
      />

      <section className="mt-5">
        <h2 className="print-heading border-b border-slate-300 pb-1.5 text-sm font-bold tracking-tight text-slate-900 uppercase">
          Client Clarification Questions ({TONE_LABELS[selectedTone]})
        </h2>
        {analysis.questions.length === 0 && !outreachText ? (
          <p className="mt-2 text-xs text-slate-500">
            No open client blocker questions — scope is ready to quote.
          </p>
        ) : outreachText ? (
          <pre className="mt-2.5 whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-900">
            {outreachText}
          </pre>
        ) : (
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-xs">
            {analysis.questions.map((question) => (
              <li key={question.id} className="print-avoid-break">
                <span className="font-semibold">[P{question.priority}] </span>
                <span>{question.prompt}</span>
                {question.options.length > 0 && (
                  <span className="block text-[11px] text-slate-600">
                    Options: {question.options.join(" | ")}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-6 border-t border-slate-300 pt-4">
        <h2 className="print-heading text-xs font-bold tracking-wide text-slate-700 uppercase">
          Appendix — Immutable Original Client Request
        </h2>
        <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800">
          {analysis.raw_text}
        </pre>
      </section>
    </article>
  );
}
