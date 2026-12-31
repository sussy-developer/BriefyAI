import { ShieldCheck } from "lucide-react";
import { Badge } from "../ui/Badge";

interface HeaderProps {
  apiOnline: boolean;
  decisionDebtScore: number | null;
}

export function Header({ apiOnline, decisionDebtScore }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E8DEC8] bg-[#FAF8F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3 md:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4A261] text-[#111111] shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-none text-[#111111]">
              BriefReady
            </h1>
            <p className="mt-0.5 text-xs text-[#5A5248]">
              Zero-Hallucination Scope Safety & Verified Brief Engine
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {decisionDebtScore !== null && (
            <Badge variant="accent">
              Decision Debt: {decisionDebtScore}/100
            </Badge>
          )}
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              apiOnline
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-[#E5DACE] bg-[#F5EFE6] text-[#111111]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? "bg-emerald-500" : "bg-[#F4A261]"
              }`}
            />
            {apiOnline ? "API Connected" : "API Offline (Local Mode)"}
          </div>
        </div>
      </div>
    </header>
  );
}