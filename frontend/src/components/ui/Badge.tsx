import React from "react";
import { cn } from "../../lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "confirmed" | "unclear" | "missing" | "neutral" | "accent";
  className?: string;
}

export function Badge({
  children,
  variant = "neutral",
  className,
}: BadgeProps) {
  const styles = {
    confirmed: "bg-emerald-50 text-emerald-900 border-emerald-200",
    unclear: "bg-[#FFF3E6] text-[#9A3412] border-[#FDBA74]",
    missing: "bg-[#FEECEB] text-[#991B1B] border-[#FCA5A5]",
    neutral: "bg-[#F5EFE6] text-[#111111] border-[#E5DACE]",
    accent: "bg-[#FDE4CF] text-[#111111] border-[#F4A261]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}