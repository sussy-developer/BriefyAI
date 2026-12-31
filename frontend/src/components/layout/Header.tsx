import { RotateCcw, ShieldCheck } from "lucide-react";
import { Badge } from "../ui/Badge";

interface HeaderProps {
  apiOnline: boolean;
  projectId: string | null;
  decisionDebtScore: number | null;
  unanchoredRate: number;
  onReset: () => void;
}

export function Header({
  apiOnline,
  projectId,
  decisionDebtScore,
  unanchoredRate,
  onReset,
}: HeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E3D6C3] bg-[#FAF8F5]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E28338] bg-[#F4A261] text-[#111111]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-lg font-extrabold tracking-tight text-[#111111]">
              BriefReady
            </span>
            {projectId && (
              <span className="rounded bg-[#F3ECE1] px-2 py-0.5 font-mono text-[11px] text-[#4A433B]">
                {projectId}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {decisionDebtScore !== null && (
            <>
              <Badge tone="orange">Debt {decisionDebtScore}/100</Badge>
              <Badge tone={unanchoredRate === 0 ? "confirmed" : "missing"}>
                Unanchored {unanchoredRate}%
              </Badge>
            </>
          )}

          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#E3D6C3] bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#111111]">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? "bg-emerald-600" : "bg-[#E28338]"
              }`}
            />
            {apiOnline ? "FastAPI Live" : "Standby"}
          </div>

          <button
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E3D6C3] bg-[#F3ECE1] px-2.5 py-1 text-xs font-semibold text-[#111111] transition hover:border-[#F4A261] hover:bg-[#FFF1E2]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>
    </header>
  );
}