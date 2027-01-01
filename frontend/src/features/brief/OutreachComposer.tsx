import { useEffect, useState } from "react";

import { OUTREACH_TONES } from "../../types/api";
import type { BlockerQuestion, OutreachTone } from "../../types/api";

const TONE_META: Record<OutreachTone, { label: string; hint: string }> = {
  whatsapp: {
    label: "WhatsApp",
    hint: "Short mobile reply format (1A, 2B)",
  },
  email: {
    label: "Email",
    hint: "Friendly structured follow-up with subject line",
  },
  formal: {
    label: "Formal",
    hint: "Proposal-ready commercial scope clarification",
  },
};

const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;

interface OutreachComposerProps {
  questions: BlockerQuestion[];
  outreachByTone: Record<OutreachTone, string>;
  selectedTone: OutreachTone;
  onToneChange: (tone: OutreachTone) => void;
  onCopyOutreach: (text: string, toneLabel: string) => Promise<void>;
}

function priorityBadge(priority: number): { label: string; className: string } {
  if (priority === 1) {
    return {
      label: "P1 · Conflict",
      className: "bg-rose-100 text-rose-800 ring-rose-200",
    };
  }
  if (priority === 2) {
    return {
      label: "P2 · Critical Blocker",
      className: "bg-amber-100 text-amber-900 ring-amber-200",
    };
  }
  if (priority === 3) {
    return {
      label: "P3 · Ambiguity",
      className: "bg-indigo-50 text-indigo-800 ring-indigo-200",
    };
  }
  return {
    label: `P${priority} · Detail`,
    className: "bg-slate-100 text-slate-700 ring-slate-200",
  };
}

export function OutreachComposer({
  questions,
  outreachByTone,
  selectedTone,
  onToneChange,
  onCopyOutreach,
}: OutreachComposerProps) {
  const generatedMessage = outreachByTone[selectedTone] ?? "";
  const [draftMessage, setDraftMessage] = useState<string>(generatedMessage);

  useEffect(() => {
    setDraftMessage(generatedMessage);
  }, [generatedMessage]);

  const isEdited = draftMessage !== generatedMessage;

  return (
    <div className="space-y-5">
      {/* Prioritized Blocker Questions */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Prioritized Client Questions ({questions.length})
            </h3>
            <p className="text-xs text-slate-500">
              Low-friction multiple-choice prompts ranked by risk (conflicts and
              critical blockers first). Never asks about already-confirmed facts.
            </p>
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-5 text-center">
            <h4 className="text-sm font-semibold text-emerald-900">
              No Open Blocker Questions
            </h4>
            <p className="mt-1 text-xs text-emerald-700">
              All detected scope requirements and playbook decisions are
              settled. Use the ready-to-send confirmation message below.
            </p>
          </div>
        ) : (
          <ol className="space-y-2.5">
            {questions.map((question, index) => {
              const badge = priorityBadge(question.priority);
              return (
                <li
                  key={question.id}
                  className="rounded-lg border border-slate-200 bg-white p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      Question {index + 1}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-900">
                    {question.prompt}
                  </p>
                  {question.options.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {question.options.map((option, optIdx) => {
                        const letter =
                          OPTION_LETTERS[optIdx] ?? String(optIdx + 1);
                        return (
                          <span
                            key={`${question.id}-${letter}`}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700 ring-1 ring-slate-200"
                          >
                            <span className="font-semibold text-indigo-700">
                              {letter}.
                            </span>
                            <span>{option}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Copyable Multi-Tone Outreach Draft */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Ready-to-Send Client Message
            </h3>
            <p className="text-xs text-slate-500">
              {TONE_META[selectedTone].hint}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Outreach tone switcher"
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
          >
            {OUTREACH_TONES.map((tone) => {
              const active = selectedTone === tone;
              return (
                <button
                  key={tone}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onToneChange(tone)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {TONE_META[tone].label}
                </button>
              );
            })}
          </div>
        </div>

        <label htmlFor="outreach-draft-textarea" className="sr-only">
          Client outreach message draft
        </label>
        <textarea
          id="outreach-draft-textarea"
          value={draftMessage}
          onChange={(event) => setDraftMessage(event.target.value)}
          rows={10}
          className="mt-3 w-full resize-y rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            {isEdited
              ? "Customized locally for copying (regenerate or reset anytime)."
              : "Synced automatically with resolved findings and blockers."}
          </span>

          <div className="flex items-center gap-2">
            {isEdited && (
              <button
                type="button"
                onClick={() => setDraftMessage(generatedMessage)}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
              >
                Reset Draft
              </button>
            )}
            <button
              type="button"
              disabled={!draftMessage.trim()}
              onClick={() => {
                void onCopyOutreach(draftMessage, TONE_META[selectedTone].label);
              }}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              Copy {TONE_META[selectedTone].label} Message
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
