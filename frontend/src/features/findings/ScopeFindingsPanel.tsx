import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import { FindingStatus, ScopeFinding, SourceSpan } from "../../types/brief";
import { Badge } from "../../components/ui/Badge";

interface ScopeFindingsPanelProps {
  findings: ScopeFinding[];
  selectedId: string | null;
  onSelect: (id: string, span?: SourceSpan) => void;
  onStatusChange: (id: string, status: FindingStatus) => void;
}

export function ScopeFindingsPanel({
  findings,
  selectedId,
  onSelect,
  onStatusChange,
}: ScopeFindingsPanelProps) {
  const counts = {
    confirmed: findings.filter((f) => f.status === "Confirmed").length,
    unclear: findings.filter((f) => f.status === "Unclear").length,
    missing: findings.filter((f) => f.status === "Missing - TBC").length,
  };

  return (
    <section className="rounded-2xl border border-[#E8DEC8] bg-[#FFFDF9] p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#D97724]" />
          <h2 className="text-sm font-bold text-[#111111]">
            3. Scope Findings & Decision Debt
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="confirmed">Confirmed ({counts.confirmed})</Badge>
          <Badge variant="unclear">Unclear ({counts.unclear})</Badge>
          <Badge variant="missing">Missing · TBC ({counts.missing})</Badge>
        </div>
      </div>

      {findings.length === 0 ? (
        <p className="text-xs text-[#6B6257]">
          No findings yet. Paste a client chat and click{" "}
          <strong>Run Quote-or-Block</strong>.
        </p>
      ) : (
        <div className="space-y-2.5">
          {findings.map((f) => {
            const isSelected = selectedId === f.id;
            const icon =
              f.status === "Confirmed" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              ) : f.status === "Unclear" ? (
                <AlertTriangle className="h-4 w-4 text-[#C2410C]" />
              ) : (
                <HelpCircle className="h-4 w-4 text-[#991B1B]" />
              );

            return (
              <div
                key={f.id}
                onClick={() => onSelect(f.id, f.span)}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-[#F4A261] bg-[#FFF6EC] ring-1 ring-[#F4A261]"
                    : "border-[#E8DEC8] bg-[#FAF8F5] hover:border-[#F4A261]/70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {icon}
                    <div>
                      <p className="text-xs font-bold text-[#111111]">
                        {f.title}
                      </p>
                      <p className="text-[11px] text-[#6B6257]">{f.category}</p>
                    </div>
                  </div>

                  <select
                    value={f.status}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onStatusChange(f.id, e.target.value as FindingStatus)
                    }
                    className="rounded-lg border border-[#E5DACE] bg-[#FFFDF9] px-2 py-1 text-[11px] font-semibold text-[#111111] outline-none"
                  >
                    <option value="Confirmed">Confirmed</option>
                    <option value="Unclear">Unclear</option>
                    <option value="Missing - TBC">Missing - TBC</option>
                  </select>
                </div>

                <p className="mt-1.5 text-xs text-[#3D3630]">{f.note}</p>
                {f.span?.quote && (
                  <p className="mt-1.5 rounded-lg bg-[#F5EFE6] px-2 py-1 text-[11px] italic text-[#4A4239]">
                    “{f.span.quote}”
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}