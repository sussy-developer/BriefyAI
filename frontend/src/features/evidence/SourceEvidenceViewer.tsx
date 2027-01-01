import { useEffect, useMemo, useRef, useState } from "react";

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
    return "rounded bg-indigo-600 px-0.5 font-semibold text-white ring-2 ring-indigo-300";
  }
  if (finding.is_conflict) {
    return "rounded bg-rose-200/90 px-0.5 text-rose-950 hover:bg-rose-300";
  }
  if (finding.status === "unclear") {
    return "rounded bg-amber-200/90 px-0.5 text-amber-950 hover:bg-amber-300";
  }
  if (finding.category === "exclusion") {
    return "rounded bg-slate-200 px-0.5 text-slate-800 line-through hover:bg-slate-300";
  }
  return "rounded bg-emerald-200/80 px-0.5 text-emerald-950 hover:bg-emerald-300";
}

export function SourceEvidenceViewer({
  rawText,
  findings,
  activeFindingId,
  onSelectFinding,
}: SourceEvidenceViewerProps) {
  const [focusedOnly, setFocusedOnly] = useState<boolean>(false);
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

  useEffect(() => {
    if (activeFindingId && activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [activeFindingId]);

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
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Span Provenance
          </h2>
          <p className="text-xs text-slate-500">
            {anchoredCount} verbatim{" "}
            {anchoredCount === 1 ? "anchor" : "anchors"} linked to the immutable
            original request. Click any highlight to inspect.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setFocusedOnly(false)}
            className={`rounded-md px-2.5 py-1 transition ${
              !focusedOnly
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            All Anchors
          </button>
          <button
            type="button"
            onClick={() => setFocusedOnly(true)}
            className={`rounded-md px-2.5 py-1 transition ${
              focusedOnly
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Focused Only
          </button>
        </div>
      </div>

      {activeFinding && activeSpan ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-indigo-950">
            <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
              [{activeSpan.start}:{activeSpan.end}]
            </span>
            <span className="font-semibold">
              {activeFinding.is_conflict
                ? "Conflict"
                : activeFinding.category === "exclusion"
                  ? "Excluded"
                  : activeFinding.status}
            </span>
            <span className="text-indigo-700">· {activeFinding.category}</span>
            {activeSpan.sender && (
              <span className="text-indigo-700">· {activeSpan.sender}</span>
            )}
            {activeSpan.timestamp && (
              <span className="text-indigo-600">({activeSpan.timestamp})</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSelectFinding(null)}
            className="text-xs font-medium text-indigo-700 hover:underline"
          >
            Clear
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-300" /> Confirmed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-300" /> Unclear
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-300" /> Conflict
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" /> Excluded
          </span>
        </div>
      )}

      <div className="p-4">
        <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50/60 p-3 font-mono text-xs leading-relaxed text-slate-800">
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
                    key={chunk.key}
                    ref={isActive ? activeMarkRef : undefined}
                    type="button"
                    onClick={() =>
                      onSelectFinding(isActive ? null : finding.id)
                    }
                    title={`${finding.summary} [${start}:${end}]`}
                    className={`inline cursor-pointer text-left font-mono text-xs transition focus:outline-none focus:ring-2 focus:ring-indigo-400 ${highlightClass(finding, isActive)}`}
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
