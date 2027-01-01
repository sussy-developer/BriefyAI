import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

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
}: BriefEditorPanelProps) {
  const { brief } = analysis;
  const nextUidRef = useRef<number>(1);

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
    <div className="space-y-5">
      {/* Editable Title & Deliverables */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Editable Project Brief &amp; Checklist
            </h3>
            <p className="text-xs text-slate-500">
              Edit the title or deliverables list and save to SQLite. Unverified
              items default to <strong>(To be confirmed)</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasUnsavedChanges && (
              <button
                type="button"
                disabled={isSavingBrief}
                onClick={handleReset}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              disabled={!hasUnsavedChanges || isSavingBrief}
              onClick={() => {
                void handleSave();
              }}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isSavingBrief ? "Saving…" : "Save Brief Changes"}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="brief-title-editor"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Brief Title
          </label>
          <input
            id="brief-title-editor"
            type="text"
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            maxLength={160}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {validationError && (
          <p className="text-xs font-medium text-rose-600">{validationError}</p>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Deliverables Checklist ({draftDeliverables.length})
            </span>
            <span className="text-[11px] text-slate-500">
              Toggle checkbox to switch Confirmed / To be confirmed
            </span>
          </div>

          {draftDeliverables.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
              No deliverables listed yet. Add one below.
            </div>
          ) : (
            <ul className="space-y-2">
              {draftDeliverables.map((item) => {
                const confirmed = isConfirmedDeliverable(item.text);
                return (
                  <li
                    key={item.uid}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <input
                      type="checkbox"
                      aria-label={`Toggle confirmed status for ${item.text}`}
                      checked={confirmed}
                      onChange={() => handleToggleDeliverable(item.uid)}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <input
                      type="text"
                      aria-label="Deliverable description"
                      value={item.text}
                      onChange={(event) =>
                        handleDeliverableChange(item.uid, event.target.value)
                      }
                      className="w-full rounded px-1.5 py-1 text-xs text-slate-900 focus:bg-slate-50 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDeliverable(item.uid)}
                      aria-label="Remove deliverable"
                      className="shrink-0 rounded px-1.5 py-0.5 text-xs font-medium text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <form
            onSubmit={handleAddDeliverable}
            className="mt-2.5 flex items-center gap-2"
          >
            <input
              type="text"
              value={newDeliverable}
              onChange={(event) => setNewDeliverable(event.target.value)}
              placeholder="Add deliverable (tagged To be confirmed by default)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="submit"
              disabled={!newDeliverable.trim()}
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Add
            </button>
          </form>
        </div>
      </div>

      {/* Export Controls (Backed by POST /api/projects/{id}/export) */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Export Brief &amp; Client Questions
            </h3>
            <p className="text-xs text-slate-500">
              Rendered from the saved brief via FastAPI with your chosen format
              and outreach tone.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(event) =>
                setExportFormat(event.target.value as ExportFormat)
              }
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-400 focus:outline-none"
            >
              {EXPORT_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {FORMAT_LABELS[fmt]}
                </option>
              ))}
            </select>

            <select
              aria-label="Export outreach tone"
              value={selectedTone}
              onChange={(event) =>
                onToneChange(event.target.value as OutreachTone)
              }
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-400 focus:outline-none"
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
            >
              {isExporting ? "Exporting…" : "Copy Export"}
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                void onExportBrief(exportFormat, selectedTone, "download");
              }}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              Download File
            </button>
          </div>
        </div>

        {hasUnsavedChanges && (
          <p className="mt-2 text-xs text-amber-700">
            You have unsaved edits above — click{" "}
            <strong>Save Brief Changes</strong> before exporting to include
            them.
          </p>
        )}
      </div>

      {/* Structured Brief Snapshot */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
          <h4 className="text-xs font-semibold text-emerald-900">
            Confirmed ({brief.confirmed_items.length})
          </h4>
          <ul className="mt-1.5 space-y-1 text-xs text-emerald-950/90">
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

        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3">
          <h4 className="text-xs font-semibold text-amber-900">
            Unclear / Conflict ({brief.unclear_items.length})
          </h4>
          <ul className="mt-1.5 space-y-1 text-xs text-amber-950/90">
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

        <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-3">
          <h4 className="text-xs font-semibold text-rose-900">
            Missing ({brief.missing_items.length})
          </h4>
          <ul className="mt-1.5 space-y-1 text-xs text-rose-950/90">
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
