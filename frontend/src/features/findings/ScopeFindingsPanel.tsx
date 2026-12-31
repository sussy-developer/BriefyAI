import { useState } from "react";
import { AlertOctagon, Check, Clock, ShieldAlert } from "lucide-react";
import {
  FindingStatus,
  ScopeConflict,
  ScopeFinding,
  SourceSpan,
} from "../../types/brief";
import { Badge } from "../../components/ui/Badge";

interface ScopeFindingsPanelProps {
  findings: ScopeFinding[];
  conflicts: ScopeConflict[];
  selectedId: string | null;
  onSelect: (id: string, span?: SourceSpan) => void;
  onStatusChange: (id: string, status: FindingStatus) => void;
}

export function ScopeFindingsPanel({
  findings,
  conflicts,
  selectedId,
  onSelect,
  onStatusChange,
}: ScopeFindingsPanelProps) {
  const [tab, setTab] = useState<"all" | "conflicts">("all");
  const [filter, setFilter] = useState<"ALL" | FindingStatus>("ALL");

  const visibleFindings =
    filter === "ALL" ? findings : findings.filter((f) => f.status === filter);

  const countBy = (st: FindingStatus) =>
    findings.filter((f) => f.status === st).length;

  return (
    <section className="rounded-2xl border border-[#E3D6C3] bg-[#FFFDF9] p-4 shadow-[0_1px_0_#E3D6C3]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-[#E3D6C3] bg-[#F3ECE1] p-0.5">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`rounded-md px-3 py-1 text-xs font-bold transition ${
              tab === "all"
                ? "bg-[#F4A261] text-[#111111]"
                : "text-[#4A433B] hover:text-[#111111]"
            }`}
          >
            Gate Findings ({findings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("conflicts")}
            className={`rounded-md px-3 py-1 text-xs font-bold transition ${
              tab === "conflicts"
                ? "bg-[#F4A261] text-[#111111]"
                : "text-[#4A433B] hover:text-[#111111]"
            }`}
          >
            Conflicts ({conflicts.length})
          </button>
        </div>

        {tab === "all" && (
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["ALL", `All ${findings.length}`],
                ["Confirmed", `OK ${countBy("Confirmed")}`],
                ["Unclear", `Flag ${countBy("Unclear")}`],
                ["Missing - TBC", `TBC ${countBy("Missing - TBC")}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  filter === key
                    ? "border-[#E28338] bg-[#FFF1E2] text-[#111111]"
                    : "border-[#E3D6C3] bg-[#FAF8F5] text-[#4A433B]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "conflicts" ? (
        conflicts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5] p-5 text-center text-xs text-[#4A433B]">
            No contradictory scope pairs detected.
          </div>
        ) : (
          <div className="space-y-2.5">
            {conflicts.map((c) => (
              <div
                key={c.id}
                onClick={() => onSelect(c.id, c.spanA)}
                className="cursor-pointer rounded-xl border border-[#E28338]/50 bg-[#FFF1E2]/60 p-3"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#111111]">
                  <ShieldAlert className="h-4 w-4 text-[#E28338]" />
                  {c.title}
                </div>
                <p className="mt-1 text-xs text-[#3B342D]">{c.detail}</p>
              </div>
            ))}
          </div>
        )
      ) : visibleFindings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D5C3AA] bg-[#FAF8F5] p-5 text-center text-xs text-[#4A433B]">
          No items in this gate filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {visibleFindings.map((f) => {
            const active = selectedId === f.id;
            const tone =
              f.status === "Confirmed"
                ? "confirmed"
                : f.status === "Unclear"
                ? "unclear"
                : "missing";

            return (
              <div
                key={f.id}
                onClick={() => onSelect(f.id, f.span)}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  active
                    ? "border-[#E28338] bg-[#FFF1E2] ring-1 ring-[#E28338]"
                    : "border-[#E3D6C3] bg-[#FAF8F5] hover:border-[#F4A261]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6459]">
                      {f.category}
                    </p>
                    <p className="text-xs font-bold text-[#111111]">{f.title}</p>
                  </div>
                  <Badge tone={tone}>
                    {f.status === "Confirmed" ? (
                      <Check className="h-3 w-3" />
                    ) : f.status === "Unclear" ? (
                      <Clock className="h-3 w-3" />
                    ) : (
                      <AlertOctagon className="h-3 w-3" />
                    )}
                    {f.status}
                  </Badge>
                </div>

                <p className="mt-1.5 text-[11px] leading-relaxed text-[#3B342D]">
                  {f.note}
                </p>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="truncate rounded bg-[#F3ECE1] px-2 py-0.5 font-mono text-[10px] text-[#111111]">
                    {f.span ? `“${f.span.quote}”` : "Unanchored"}
                  </span>

                  <select
                    value={f.status}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onStatusChange(f.id, e.target.value as FindingStatus)
                    }
                    className="rounded border border-[#D5C3AA] bg-[#FFFDF9] px-1.5 py-0.5 text-[10px] font-semibold text-[#111111]"
                  >
                    <option value="Confirmed">Confirmed</option>
                    <option value="Unclear">Unclear</option>
                    <option value="Missing - TBC">Missing - TBC</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}