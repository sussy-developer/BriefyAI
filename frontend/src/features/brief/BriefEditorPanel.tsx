import { Copy, Download, Plus, Printer, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import { MOTION_EASE, gsap, runMotion } from "../../lib/motion";
import { EXPORT_FORMATS, OUTREACH_TONES } from "../../types/api";
import type {
  AnalyzeResponse,
  BriefUpdateRequest,
  ExportFormat,
  OutreachTone,
} from "../../types/api";

const FORMAT_LABELS: Record<ExportFormat, string> = {
  markdown: "Markdown (.md)",
  plain_text: "Plain Text (.txt)",
};

const TONE_LABELS: Record<OutreachTone, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  formal: "Formal",
};

const CONFIRMED_SUFFIX_RE = /\s*\(Confirmed\)$/i;
const TBC_SUFFIX_RE = /\s*\(To be confirmed(?:\s+—\s+conflict)?\)$/i;

interface DraftDeliverable {
  uid: number;
  text: string;
}

interface BriefEditorPanelProps {
  analysis: AnalyzeResponse;
  selectedTone: OutreachTone;
  onToneChange: (tone: OutreachTone) => void;
  isSavingBrief: boolean;
  onSaveBrief: (payload: BriefUpdateRequest) => Promise<void>;
  isExporting: boolean;
  onExportBrief: (
    format: ExportFormat,
    tone: OutreachTone,
    action: "copy" | "download",
  ) => Promise<void>;
  onPrintBrief: () => void;
}

function toggleDeliverableTag(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (CONFIRMED_SUFFIX_RE.test(trimmed)) {
    return trimmed.replace(CONFIRMED_SUFFIX_RE, " (To be confirmed)");
  }
  if (TBC_SUFFIX_RE.test(trimmed)) {
    return trimmed.replace(TBC_SUFFIX_RE, " (Confirmed)");
  }
  return `${trimmed} (Confirmed)`;
}

function isConfirmedDeliverable(text: string): boolean {
  return CONFIRMED_SUFFIX_RE.test(text.trim());
}

export function BriefEditorPanel({
  analysis,
  selectedTone,
  onToneChange,
  isSavingBrief,
  onSaveBrief,
  isExporting,
  onExportBrief,
  onPrintBrief,
}: BriefEditorPanelProps) {
  const { brief } = analysis;
  const nextUidRef = useRef<number>(1);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const buildDraftList = (entries: string[]): DraftDeliverable[] =>
    entries.map((text) => ({
      uid: nextUidRef.current++,
      text,
    }));

  const [draftTitle, setDraftTitle] = useState<string>(brief.title);
  const [draftDeliverables, setDraftDeliverables] = useState<
    DraftDeliverable[]
  >(() => buildDraftList(brief.deliverables));
  const [newDeliverable, setNewDeliverable] = useState<string>("");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("markdown");
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setDraftTitle(brief.title);
    setDraftDeliverables(buildDraftList(brief.deliverables));
    setValidationError(null);
  }, [analysis.project_id, brief.title, brief.deliverables]);

  useEffect(() => {
    return runMotion(rootRef.current, () => {
      gsap.fromTo(
        "[data-brief-block]",
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.28,
          stagger: 0.04,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      );
    });
  }, [analysis.project_id]);

  const cleanedDraftDeliverables = useMemo(
    () =>
      draftDeliverables
        .map((item) => item.text.trim())
        .filter((text) => text.length > 0),
    [draftDeliverables],
  );

  const hasUnsavedChanges = useMemo(() => {
    if (draftTitle.trim() !== brief.title) {
      return true;
    }
    if (cleanedDraftDeliverables.length !== brief.deliverables.length) {
      return true;
    }
    return cleanedDraftDeliverables.some(
      (entry, index) => entry !== brief.deliverables[index],
    );
  }, [draftTitle, brief.title, cleanedDraftDeliverables, brief.deliverables]);

  const handleDeliverableChange = (uid: number, value: string) => {
    setDraftDeliverables((prev) =>
      prev.map((item) => (item.uid === uid ? { ...item, text: value } : item)),
    );
  };

  const handleToggleDeliverable = (uid: number) => {
    setDraftDeliverables((prev) =>
      prev.map((item) =>
        item.uid === uid
          ? { ...item, text: toggleDeliverableTag(item.text) }
          : item,
      ),
    );
  };

  const handleRemoveDeliverable = (uid: number) => {
    setDraftDeliverables((prev) => prev.filter((item) => item.uid !== uid));
  };

  const handleAddDeliverable = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newDeliverable.trim();
    if (!trimmed) {
      return;
    }
    const tagged =
      CONFIRMED_SUFFIX_RE.test(trimmed) || TBC_SUFFIX_RE.test(trimmed)
        ? trimmed
        : `${trimmed} (To be confirmed)`;

    setDraftDeliverables((prev) => [
      ...prev,
      { uid: nextUidRef.current++, text: tagged },
    ]);
    setNewDeliverable("");
  };

  const handleReset = () => {
    setDraftTitle(brief.title);
    setDraftDeliverables(buildDraftList(brief.deliverables));
    setValidationError(null);
  };

  const handleSave = async () => {
    const trimmedTitle = draftTitle.trim();
    if (!trimmedTitle) {
      setValidationError("Brief title cannot be empty.");
      return;
    }
    setValidationError(null);
    await onSaveBrief({
      title: trimmedTitle,
      deliverables: cleanedDraftDeliverables,
    });
  };

  return (
    <div ref={rootRef} className="space-y-5 pb-1 pr-1">
      {/* Editable Title & Deliverables */}
      <div
        data-brief-block
        className="space-y-4 rounded-2xl border-2 border-[#141418] bg-[#F6F4FF]/70 p-4 shadow-[4px_4px_0_#141418] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold tracking-tight text-[#141418]">
              Project Brief &amp; Deliverables Checklist
            </h3>
            <p className="text-xs text-[#6C7382]">
              Unverified items default to{" "}
              <span className="font-medium text-[#141418]">
                (To be confirmed)
              </span>
              .
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasUnsavedChanges && (
              <button
                type="button"
                disabled={isSavingBrief}
                onClick={handleReset}
                className="studio-btn-trigger"
              >
                <span className="studio-btn-surface">Reset</span>
              </button>
            )}
            <button
              type="button"
              disabled={!hasUnsavedChanges || isSavingBrief}
              onClick={() => {
                void handleSave();
              }}
              className="studio-btn-trigger"
            >
              <span data-variant="primary" className="studio-btn-surface">
                {isSavingBrief ? "Saving…" : "Save Brief Changes"}
              </span>
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="brief-title-editor"
            className="mb-1.5 block text-xs font-medium text-[#434956]"
          >
            Brief title
          </label>
          <input
            id="brief-title-editor"
            type="text"
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            maxLength={160}
            className="studio-field font-display w-full rounded-xl bg-white px-3.5 py-2 text-lg font-medium text-[#141418]"
          />
        </div>

        {validationError && (
          <p className="text-xs font-medium text-rose-600">{validationError}</p>
        )}

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="tabular-nums text-xs font-semibold text-[#141418]">
              Deliverables ({draftDeliverables.length})
            </span>
            <span className="text-[11.5px] text-[#6C7382]">
              Toggle checkbox to switch Confirmed / To be confirmed
            </span>
          </div>

          {draftDeliverables.length === 0 ? (
            <div className="rounded-xl border border-dashed border-black/[0.12] bg-white p-5 text-center text-xs text-[#6C7382]">
              No deliverables listed yet. Add one below.
            </div>
          ) : (
            <ul className="space-y-2">
              {draftDeliverables.map((item) => {
                const confirmed = isConfirmedDeliverable(item.text);
                return (
                  <li
                    key={item.uid}
                    className="flex items-center gap-2.5 rounded-xl border-2 border-[#141418] bg-white px-3 py-2 shadow-[2px_2px_0_#141418]"
                  >
                    <input
                      type="checkbox"
                      aria-label={`Toggle confirmed status for ${item.text}`}
                      checked={confirmed}
                      onChange={() => handleToggleDeliverable(item.uid)}
                      className="studio-checkbox"
                    />
                    <input
                      type="text"
                      aria-label="Deliverable description"
                      value={item.text}
                      onChange={(event) =>
                        handleDeliverableChange(item.uid, event.target.value)
                      }
                      className="w-full rounded-md px-1.5 py-1 text-xs text-[#141418] focus:bg-[#FAFBFD] focus:outline-none focus:ring-2 focus:ring-[#6E56CF]/20"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDeliverable(item.uid)}
                      aria-label="Remove deliverable"
                      className="shrink-0 rounded-full p-1 text-[#8A92A1] transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <form
            onSubmit={handleAddDeliverable}
            className="mt-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={newDeliverable}
              onChange={(event) => setNewDeliverable(event.target.value)}
              placeholder="Add deliverable (tagged To be confirmed by default)…"
              className="studio-field w-full rounded-full bg-white px-4 py-2 text-xs text-[#141418] placeholder:text-[#6C7382]"
            />
            <button
              type="submit"
              disabled={!newDeliverable.trim()}
              className="studio-btn-trigger shrink-0"
            >
              <span className="studio-btn-surface">
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </span>
            </button>
          </form>
        </div>
      </div>

      {/* Export Controls */}
      <div
        data-brief-block
        className="rounded-2xl border-2 border-[#141418] bg-white p-4 shadow-[4px_4px_0_#141418] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold tracking-tight text-[#141418]">
              Export Brief &amp; Questions
            </h3>
            <p className="text-xs text-[#6C7382]">
              Rendered from the saved brief with your chosen format and outreach
              tone.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              name="export_format"
              aria-label="Export format"
              value={exportFormat}
              onChange={(event) =>
                setExportFormat(event.target.value as ExportFormat)
              }
              className="studio-select"
            >
              {EXPORT_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {FORMAT_LABELS[fmt]}
                </option>
              ))}
            </select>

            <select
              name="export_tone"
              aria-label="Export outreach tone"
              value={selectedTone}
              onChange={(event) =>
                onToneChange(event.target.value as OutreachTone)
              }
              className="studio-select"
            >
              {OUTREACH_TONES.map((tone) => (
                <option key={tone} value={tone}>
                  Tone: {TONE_LABELS[tone]}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                void onExportBrief(exportFormat, selectedTone, "copy");
              }}
              className="studio-btn-trigger"
            >
              <span className="studio-btn-surface">
                <Copy className="h-3.5 w-3.5" />
                <span>{isExporting ? "Exporting…" : "Copy Export"}</span>
              </span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                void onExportBrief(exportFormat, selectedTone, "download");
              }}
              className="studio-btn-trigger"
            >
              <span data-variant="primary" className="studio-btn-surface">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onPrintBrief}
              className="studio-btn-trigger"
            >
              <span className="studio-btn-surface">
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print PDF</span>
              </span>
            </button>
          </div>
        </div>

        {hasUnsavedChanges && (
          <p className="mt-2.5 text-xs text-amber-800">
            You have unsaved edits above — click{" "}
            <strong className="font-semibold">Save Brief Changes</strong> before
            exporting or printing to include them.
          </p>
        )}
      </div>

      {/* Structured Brief Snapshot */}
      <div data-brief-block className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-[#141418] bg-emerald-50/75 p-3.5 shadow-[4px_4px_0_#141418]">
          <h4 className="tabular-nums text-xs font-bold text-emerald-950">
            Confirmed ({brief.confirmed_items.length})
          </h4>
          <ul className="mt-2 space-y-1.5 text-xs text-emerald-950/90">
            {brief.confirmed_items.length === 0 ? (
              <li className="text-emerald-700/80">None confirmed yet.</li>
            ) : (
              brief.confirmed_items.map((item) => (
                <li key={item.id} className="leading-snug">
                  • {item.summary}
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="rounded-2xl border-2 border-[#141418] bg-amber-50/75 p-3.5 shadow-[4px_4px_0_#141418]">
          <h4 className="tabular-nums text-xs font-bold text-amber-950">
            Unclear / Conflict ({brief.unclear_items.length})
          </h4>
          <ul className="mt-2 space-y-1.5 text-xs text-amber-950/90">
            {brief.unclear_items.length === 0 ? (
              <li className="text-amber-700/80">None flagged.</li>
            ) : (
              brief.unclear_items.map((item) => (
                <li key={item.id} className="leading-snug">
                  • {item.is_conflict ? "[Conflict] " : ""}
                  {item.summary}
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="rounded-2xl border-2 border-[#141418] bg-rose-50/75 p-3.5 shadow-[4px_4px_0_#e11d48]">
          <h4 className="tabular-nums text-xs font-bold text-rose-950">
            Missing ({brief.missing_items.length})
          </h4>
          <ul className="mt-2 space-y-1.5 text-xs text-rose-950/90">
            {brief.missing_items.length === 0 ? (
              <li className="text-rose-700/80">No missing decisions.</li>
            ) : (
              brief.missing_items.map((item) => (
                <li key={item.id} className="leading-snug">
                  • {item.summary}
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
