import React from "react";
import { cn } from "../../lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  tone?: "confirmed" | "unclear" | "missing" | "cream" | "orange";
  className?: string;
}

export function Badge({ children, tone = "cream", className }: BadgeProps) {
  const map = {
    confirmed: "border-emerald-700/20 bg-emerald-50 text-emerald-950",
    unclear: "border-[#E28338]/45 bg-[#FFF1E2] text-[#7C2D12]",
    missing: "border-red-700/25 bg-[#FDECEC] text-[#7F1D1D]",
    cream: "border-[#E3D6C3] bg-[#F3ECE1] text-[#111111]",
    orange: "border-[#E28338] bg-[#F4A261] text-[#111111]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight",
        map[tone],
        className
      )}
    >
      {children}
    </span>
  );
}