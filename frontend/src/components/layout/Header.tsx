import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

interface HeaderProps {
  apiOnline: boolean | null;
}

export function Header({ apiOnline }: HeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <span className="text-base font-bold tracking-tight text-slate-900">BriefReady</span>
          <span className="text-xs text-slate-500">Zero-Hallucination Scope Safety</span>
        </div>
        <Badge variant={apiOnline === true ? "confirmed" : apiOnline === false ? "missing" : "neutral"}>
          {apiOnline === true ? "API Connected" : apiOnline === false ? "API Offline" : "Checking API..."}
        </Badge>
      </div>
    </header>
  );
}
