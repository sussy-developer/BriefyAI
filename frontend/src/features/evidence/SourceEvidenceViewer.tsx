import { useEffect, useMemo, useRef, useState } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion, runMotion } from "../../lib/motion";
import type { FindingItem, TextSpan } from "../../types/api";

interface SourceEvidenceViewerProps {
  rawText: string;
  findings: FindingItem[];
  activeFindingId: string | null;
  onSelectFinding: (findingId: string | null) => void;
}

interface HighlightSegment {
  finding: FindingItem;
  start: number;
  end: number;
}

function isValidSpan(span: TextSpan | null, textLength: number): span is TextSpan {
  return (
    span !== null &&
    span.start >= 0 &&
    span.end <= textLength &&
    span.start < span.end
  );
}

function buildNonOverlappingHighlights(
  findings: FindingItem[],
  textLength: number,
  activeFindingId: string | null,
  focusedOnly: boolean,
): HighlightSegment[] {
  const anchored: HighlightSegment[] = [];
  for (const finding of findings) {
    if (isValidSpan(finding.evidence, textLength)) {
      anchored.push({
        finding,
        start: finding.evidence.start,
        end: finding.evidence.end,
      });
    }
  }

  if (focusedOnly) {
    if (!activeFindingId) {
      return [];
    }
    const active = anchored.find((seg) => seg.finding.id === activeFindingId);
    return active ? [active] : [];
  }

  const prioritized = [...anchored].sort((a, b) => {
    const aActive = a.finding.id === activeFindingId ? 0 : 1;
    const bActive = b.finding.id === activeFindingId ? 0 : 1;
    if (aActive !== bActive) {
      return aActive - bActive;
    }

    const aRank = a.finding.is_conflict
      ? 0
      : a.finding.status === "unclear"
        ? 1
        : 2;
    const bRank = b.finding.is_conflict
      ? 0
      : b.finding.status === "unclear"
        ? 1
        : 2;
    if (aRank !== bRank) {
      return aRank - bRank;
    }

    if (a.start !== b.start) {
      return a.start - b.start;
    }
    return b.end - b.start - (a.end - a.start);
  });

  const accepted: HighlightSegment[] = [];
  for (const candidate of prioritized) {
    const overlaps = accepted.some(
      (used) => candidate.start < used.end && candidate.end > used.start,
    );
    if (!overlaps) {
      accepted.push(candidate);
    }
  }

  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

function highlightClass(finding: FindingItem, isActive: boolean): string {
  if (isActive) {
    return "rounded-sm bg-[#141418] px-1 py-0.5 font-medium text-white ring-2 ring-[#6E56CF]/35";
  }
  if (finding.is_conflict) {
    return "rounded-sm bg-rose-100 px-0.5 text-rose-950 underline decoration-rose-400/70 decoration-wavy hover:bg-rose-200/80";
  }
  if (finding.status === "unclear") {
    return "rounded-sm bg-amber-100 px-0.5 text-amber-950 hover:bg-amber-200/80";
  }
  if (finding.category === "exclusion") {
    return "rounded-sm bg-slate-200/80 px-0.5 text-[#334155] line-through hover:bg-slate-300/80";
  }
  return "rounded-sm bg-emerald-100/85 px-0.5 text-emerald-950 hover:bg-emerald-200/80";
}

export function SourceEvidenceViewer({
  rawText,
  findings,
  activeFindingId,
  onSelectFinding,
}: SourceEvidenceViewerProps) {
  const [focusedOnly, setFocusedOnly] = useState<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const anchorBannerRef = useRef<HTMLDivElement | null>(null);
  const textBoxRef = useRef<HTMLDivElement | null>(null);
  const activeMarkRef = useRef<HTMLButtonElement | null>(null);

  const activeFinding = useMemo(
    () => findings.find((item) => item.id === activeFindingId) ?? null,
    [findings, activeFindingId],
  );

  const activeSpan =
    activeFinding && isValidSpan(activeFinding.evidence, rawText.length)
      ? activeFinding.evidence
      : null;

  const segments = useMemo(
    () =>
      buildNonOverlappingHighlights(
        findings,
        rawText.length,
        activeFindingId,
        focusedOnly,
      ),
    [findings, rawText.length, activeFindingId, focusedOnly],
  );

  const anchoredCount = useMemo(
    () => findings.filter((item) => isValidSpan(item.evidence, rawText.length)).length,
    [findings, rawText.length],
  );

  // Aperture panel reveal + sequential Quote-or-Block evidence highlight scan
  useEffect(() => {
    return runMotion(sectionRef.current, () => {
      const tl = gsap.timeline();
      tl.fromTo(
        sectionRef.current,
        { clipPath: "inset(0 0 8% 0 round 16px)", y: 10, opacity: 0 },
        {
          clipPath: "inset(0 0 0% 0 round 16px)",
          y: 0,
          opacity: 1,
          duration: 0.38,
          ease: MOTION_EASE.expo,
          clearProps: "clipPath,transform,opacity",
        },
      ).fromTo(
        "[data-evidence-mark]",
        { opacity: 0.25 },
        {
          opacity: 1,
          duration: 0.28,
          stagger: { amount: 0.26, from: "start" },
          ease: MOTION_EASE.expo,
          clearProps: "opacity",
        },
        "-=0.18",
      );
    });
  }, [rawText]);

  useEffect(() => {
    if (!activeFindingId) {
      return;
    }
    if (activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest",
      });
      if (!prefersReducedMotion()) {
        gsap.fromTo(
          activeMarkRef.current,
          { opacity: 0.6 },
          {
            opacity: 1,
            duration: 0.22,
            ease: MOTION_EASE.expo,
            clearProps: "opacity",
          },
        );
      }
    }
    if (anchorBannerRef.current && !prefersReducedMotion()) {
      gsap.fromTo(
        anchorBannerRef.current,
        { clipPath: "inset(0 0 100% 0)", opacity: 0 },
        {
          clipPath: "inset(0 0 0% 0)",
          opacity: 1,
          duration: 0.24,
          ease: MOTION_EASE.expo,
          clearProps: "clipPath,opacity",
        },
      );
    }
  }, [activeFindingId]);

  useEffect(() => {
    if (!textBoxRef.current || prefersReducedMotion()) {
      return;
    }
    const tween = gsap.fromTo(
      textBoxRef.current,
      { opacity: 0.65 },
      { opacity: 1, duration: 0.2, ease: "power2.out", clearProps: "opacity" },
    );
    return () => {
      tween.kill();
    };
  }, [focusedOnly]);

  const chunks: Array<
    | { kind: "text"; key: string; text: string }
    | { kind: "span"; key: string; segment: HighlightSegment }
  > = [];

  let cursor = 0;
  for (const segment of segments) {
    if (segment.start > cursor) {
      chunks.push({
        kind: "text",
        key: `t-${cursor}-${segment.start}`,
        text: rawText.slice(cursor, segment.start),
      });
    }
    chunks.push({
      kind: "span",
      key: `s-${segment.finding.id}-${segment.start}`,
      segment,
    });
    cursor = segment.end;
  }
  if (cursor < rawText.length) {
    chunks.push({
      kind: "text",
      key: `t-${cursor}-${rawText.length}`,
      text: rawText.slice(cursor),
    });
  }

  return (
    <section
      ref={sectionRef}
      className="studio-card overflow-hidden rounded-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#141418]/12 bg-[#F6F4FF]/70 px-5 py-4">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight text-[#141418]">
            Span Provenance
          </h2>
          <p className="mt-0.5 text-xs text-[#434956]">
            <span className="tabular-nums font-bold text-[#141418]">
              {anchoredCount}
            </span>{" "}
            verbatim {anchoredCount === 1 ? "anchor" : "anchors"} linked to the
            original request
          </p>
        </div>

        <div className="inline-flex rounded-full border-2 border-[#141418] bg-[#EFF2F8] p-0.5 text-[11.5px] font-semibold shadow-[2px_2px_0_#141418]">
          <button
            type="button"
            onClick={() => setFocusedOnly(false)}
            className={`rounded-full px-3 py-1 transition-colors ${
              !focusedOnly
                ? "border-[1.5px] border-[#141418] bg-[#5b43be] text-white"
                : "border-[1.5px] border-transparent text-[#434956] hover:text-[#141418]"
            }`}
          >
            All Anchors
          </button>
          <button
            type="button"
            onClick={() => setFocusedOnly(true)}
            className={`rounded-full px-3 py-1 transition-colors ${
              focusedOnly
                ? "border-[1.5px] border-[#141418] bg-[#5b43be] text-white"
                : "border-[1.5px] border-transparent text-[#434956] hover:text-[#141418]"
            }`}
          >
            Focused Only
          </button>
        </div>
      </div>

      {activeFinding && activeSpan ? (
        <div
          ref={anchorBannerRef}
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#141418]/15 bg-[#EAE4FF]/70 px-5 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 text-[#141418]">
            <span className="tabular-nums rounded-md border-[1.5px] border-[#141418] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#5b43be]">
              [{activeSpan.start}:{activeSpan.end}]
            </span>
            <span className="font-bold capitalize">
              {activeFinding.is_conflict
                ? "Conflict"
                : activeFinding.category === "exclusion"
                  ? "Excluded"
                  : activeFinding.status}
            </span>
            <span className="rounded-full border border-[#141418]/20 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#141418]">
              {activeFinding.category}
            </span>
            {activeSpan.sender && (
              <span className="font-medium text-[#434956]">{activeSpan.sender}</span>
            )}
            {activeSpan.timestamp && (
              <span className="text-[#6C7382]">({activeSpan.timestamp})</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSelectFinding(null)}
            className="studio-btn-trigger"
          >
            <span data-size="sm" className="studio-btn-surface">
              Clear
            </span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-4 border-b-2 border-[#141418]/10 bg-[#FAFBFD] px-5 py-2.5 text-[11.5px] font-semibold text-[#141418]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#141418] bg-emerald-400" />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#141418] bg-amber-400" />
            Unclear
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#141418] bg-rose-400" />
            Conflict
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#141418] bg-slate-300" />
            Excluded
          </span>
        </div>
      )}

      <div className="p-4 sm:p-5">
        <div
          ref={textBoxRef}
          className="studio-field h-60 min-h-36 max-h-[34rem] resize-y overflow-y-auto whitespace-pre-wrap break-words rounded-xl p-4 font-mono text-[12px] leading-relaxed text-[#1E222B]"
        >
          {chunks.length === 0
            ? rawText
            : chunks.map((chunk) => {
                if (chunk.kind === "text") {
                  return <span key={chunk.key}>{chunk.text}</span>;
                }
                const { finding, start, end } = chunk.segment;
                const isActive = finding.id === activeFindingId;
                return (
                  <button
                    data-evidence-mark
                    key={chunk.key}
                    ref={isActive ? activeMarkRef : undefined}
                    type="button"
                    onClick={() =>
                      onSelectFinding(isActive ? null : finding.id)
                    }
                    title={`${finding.summary} [${start}:${end}]`}
                    className={`inline cursor-pointer text-left font-mono text-[12px] transition focus-visible:outline-2 focus-visible:outline-[#6E56CF] ${highlightClass(finding, isActive)}`}
                  >
                    {rawText.slice(start, end)}
                  </button>
                );
              })}
        </div>
      </div>
    </section>
  );
}
