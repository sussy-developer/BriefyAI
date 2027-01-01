import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  History,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { DomainArchetype } from "../../types/brief";

interface HeaderProps {
  view: "hub" | "workspace";
  onBackToHub: () => void;
  archetype: DomainArchetype;
  setArchetype: (a: DomainArchetype) => void;
  decisionHealth: number | null;
  projectName: string;
  onRenameProject: (name: string) => void;
  onCopyBrief: () => void;
  onToggleHistory: () => void;
  onShare: () => void;
}

const PLAYBOOKS: DomainArchetype[] = [
  "E-commerce Playbook",
  "Website / Landing",
  "Web / Mobile App",
  "Redesign / Bug Fix",
];

export function Header({
  view,
  onBackToHub,
  archetype,
  setArchetype,
  decisionHealth,
  projectName,
  onRenameProject,
  onCopyBrief,
  onToggleHistory,
  onShare,
}: HeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    onCopyBrief();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#E3D6C3]/75 bg-[#FAF8F5]/75 shadow-[0_8px_30px_rgba(17,17,17,0.04)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-6">
        <div className="flex flex-wrap items-center gap-3">
          {view === "workspace" && (
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E3D6C3]/85 bg-[#FFFDF9]/75 px-2.5 py-1.5 text-xs font-semibold text-[#111111] shadow-xs backdrop-blur-md transition hover:border-[#F4A261] hover:bg-[#FFFDF9]/95"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Projects
            </button>
          )}

          <div className="flex items-center gap-2 border-r border-[#E3D6C3]/80 pr-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F4A261]/90 text-[#111111] shadow-[0_4px_14px_rgba(226,131,56,0.28)]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-[#111111]">
              BriefReady
            </span>
          </div>

          {view === "hub" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-50/75 px-3 py-1 text-xs font-semibold text-emerald-950 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Browser-Local · Private
            </span>
          ) : (
            <>
              <div className="relative">
                <select
                  value={archetype}
                  onChange={(e) =>
                    setArchetype(e.target.value as DomainArchetype)
                  }
                  className="appearance-none rounded-xl border border-[#E3D6C3]/85 bg-[#FFFDF9]/75 py-1.5 pl-3 pr-7 text-xs font-semibold text-[#111111] outline-none backdrop-blur-md transition hover:border-[#F4A261]"
                >
                  {PLAYBOOKS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4A433B]" />
              </div>

              {decisionHealth !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E3D6C3]/85 bg-[#FFFDF9]/75 px-3 py-1 text-xs font-semibold text-[#111111] backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#F4A261]" />
                  Decision Health {decisionHealth}/100
                </div>
              )}
            </>
          )}
        </div>

        {view === "workspace" && (
          <div className="hidden items-center gap-1.5 rounded-full border border-[#E3D6C3]/65 bg-[#FFFDF9]/60 px-3 py-1 text-xs text-[#6B6257] backdrop-blur-md md:flex">
            <span>Projects /</span>
            <input
              value={projectName}
              onChange={(e) => onRenameProject(e.target.value)}
              aria-label="Project name"
              className="w-44 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-semibold text-[#111111] outline-none hover:border-[#E3D6C3] focus:border-[#F4A261] focus:bg-[#FFFDF9]/90"
            />
          </div>
        )}

        <div className="flex items-center gap-2">
          {view === "workspace" && (
            <>
              <button
                type="button"
                onClick={onShare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3D6C3]/85 bg-[#FFFDF9]/75 px-3 py-1.5 text-xs font-semibold text-[#111111] backdrop-blur-md transition hover:border-[#F4A261] hover:bg-[#FFFDF9]/95"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>

              <button
                type="button"
                onClick={onToggleHistory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3D6C3]/85 bg-[#FFFDF9]/75 px-3 py-1.5 text-xs font-semibold text-[#111111] backdrop-blur-md transition hover:border-[#F4A261] hover:bg-[#FFFDF9]/95"
              >
                <History className="h-3.5 w-3.5" />
                View History
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E28338]/80 bg-[#F4A261]/95 px-3.5 py-1.5 text-xs font-bold text-[#111111] shadow-[0_6px_18px_rgba(226,131,56,0.25)] transition hover:bg-[#E28338]"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied" : "Copy Brief"}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}