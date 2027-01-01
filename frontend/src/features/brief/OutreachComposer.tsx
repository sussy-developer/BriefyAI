import { Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion, runMotion } from "../../lib/motion";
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
      className: "bg-rose-100 text-rose-950",
    };
  }
  if (priority === 2) {
    return {
      label: "P2 · Critical Blocker",
      className: "bg-amber-100 text-amber-950",
    };
  }
  if (priority === 3) {
    return {
      label: "P3 · Ambiguity",
      className: "bg-[#F3F0FF] text-[#3F2B96]",
    };
  }
  return {
    label: `P${priority} · Detail`,
    className: "bg-[#EFF2F8] text-[#141418]",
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

  const rootRef = useRef<HTMLDivElement | null>(null);
  const pillIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const toneRefs = useRef<Partial<Record<OutreachTone, HTMLButtonElement | null>>>(
    {},
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasMountedToneRef = useRef<boolean>(false);

  useEffect(() => {
    setDraftMessage(generatedMessage);
  }, [generatedMessage]);

  useEffect(() => {
    return runMotion(rootRef.current, () => {
      gsap.fromTo(
        "[data-question-card]",
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.28,
          stagger: 0.03,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      );
    });
  }, [questions.length]);

  const moveTonePill = useCallback(
    (animate: boolean) => {
      const pill = pillIndicatorRef.current;
      const btn = toneRefs.current[selectedTone];
      if (!pill || !btn) {
        return;
      }
      const x = btn.offsetLeft - 4;
      const width = btn.offsetWidth;
      if (!animate || prefersReducedMotion()) {
        gsap.set(pill, { x, width, opacity: 1 });
        return;
      }
      gsap.to(pill, {
        x,
        width,
        opacity: 1,
        duration: 0.24,
        ease: MOTION_EASE.expo,
        overwrite: "auto",
      });
    },
    [selectedTone],
  );

  useEffect(() => {
    const animate = hasMountedToneRef.current;
    hasMountedToneRef.current = true;
    moveTonePill(animate);

    if (animate && textareaRef.current && !prefersReducedMotion()) {
      gsap.fromTo(
        textareaRef.current,
        { opacity: 0.6 },
        {
          opacity: 1,
          duration: 0.2,
          ease: "power2.out",
          clearProps: "opacity",
        },
      );
    }

    const handleResize = () => moveTonePill(false);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [moveTonePill]);

  const isEdited = draftMessage !== generatedMessage;

  return (
    <div ref={rootRef} className="space-y-5">
      {/* Prioritized Blocker Questions */}
      <div>
        <div className="mb-3">
          <h3 className="text-[14px] font-semibold tracking-tight text-[#141418]">
            Prioritized Client Questions ({questions.length})
          </h3>
          <p className="mt-0.5 text-xs text-[#6C7382]">
            Low-friction multiple-choice prompts ranked by risk. Never asks
            about already-confirmed facts.
          </p>
        </div>

        {questions.length === 0 ? (
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-6 text-center">
            <h4 className="text-[15px] font-semibold text-emerald-950">
              No Open Blocker Questions
            </h4>
            <p className="mt-1 text-xs text-emerald-800">
              All detected scope requirements and playbook decisions are
              settled. Use the ready-to-send confirmation message below.
            </p>
          </div>
        ) : (
          <ol className="space-y-4 pt-2 pr-3 pb-3 pl-1.5">
            {questions.map((question, index) => {
              const badge = priorityBadge(question.priority);
              return (
                <li
                  data-question-card
                  key={question.id}
                  className="finding-card-shell"
                >
                  <div className="finding-card-surface">
                    <div className="rounded-[10px] bg-gradient-to-br from-[#F5F2FF] to-[#EEF4FF] px-3.5 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="tabular-nums text-xs font-semibold text-[#434956]">
                          Question {index + 1}
                        </span>
                        <span className={`studio-chip ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-2 text-[14px] leading-snug font-semibold tracking-tight text-[#141418]">
                        {question.prompt}
                      </p>
                    </div>
                    {question.options.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 px-3 py-3">
                        {question.options.map((option, optIdx) => {
                          const letter =
                            OPTION_LETTERS[optIdx] ?? String(optIdx + 1);
                          return (
                            <span
                              key={`${question.id}-${letter}`}
                              className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#141418] bg-white px-2.5 py-1 text-xs font-semibold text-[#141418] shadow-[2px_2px_0_#141418]"
                            >
                              <span className="font-bold text-[#5b43be]">
                                {letter}.
                              </span>
                              <span>{option}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Copyable Multi-Tone Outreach Draft */}
      <div className="rounded-2xl border-2 border-[#141418] bg-[#F6F4FF]/70 p-4 shadow-[4px_4px_0_#141418] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-bold tracking-tight text-[#141418]">
              Ready-to-Send Client Message
            </h3>
            <p className="text-xs text-[#434956]">
              {TONE_META[selectedTone].hint}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Outreach tone switcher"
            className="relative inline-flex rounded-full border-2 border-[#141418] bg-white p-1 shadow-[2px_2px_0_#141418]"
          >
            <span
              ref={pillIndicatorRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full border-[1.5px] border-[#141418] bg-[#5b43be] opacity-0"
            />
            {OUTREACH_TONES.map((tone) => {
              const active = selectedTone === tone;
              return (
                <button
                  key={tone}
                  ref={(el) => {
                    toneRefs.current[tone] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onToneChange(tone)}
                  className={`relative z-10 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "text-white"
                      : "text-[#434956] hover:text-[#141418]"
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
          ref={textareaRef}
          id="outreach-draft-textarea"
          value={draftMessage}
          onChange={(event) => setDraftMessage(event.target.value)}
          rows={10}
          className="studio-field mt-3.5 w-full resize-y rounded-xl bg-white p-3.5 font-mono text-[12px] leading-relaxed text-[#141418]"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11.5px] text-[#6C7382]">
            {isEdited
              ? "Customized locally for copying (reset anytime)."
              : "Synced automatically with resolved findings and blockers."}
          </span>

          <div className="flex items-center gap-2">
            {isEdited && (
              <button
                type="button"
                onClick={() => setDraftMessage(generatedMessage)}
                className="studio-btn-trigger"
              >
                <span className="studio-btn-surface">Reset Draft</span>
              </button>
            )}
            <button
              type="button"
              disabled={!draftMessage.trim()}
              onClick={() => {
                void onCopyOutreach(draftMessage, TONE_META[selectedTone].label);
              }}
              className="studio-btn-trigger"
            >
              <span data-variant="primary" className="studio-btn-surface">
                <Copy className="h-3.5 w-3.5" />
                <span>Copy {TONE_META[selectedTone].label} Message</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
