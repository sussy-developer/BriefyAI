import type { TextSpan } from "../../types/api";

interface DemoPreset {
  id: string;
  label: string;
  projectName: string;
  voiceNoteMode: boolean;
  hinglishPackEnabled: boolean;
  rawText: string;
}

const MAX_REQUEST_CHARS = 50_000;

const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: "vague-website",
    label: "Vague Website",
    projectName: "Modern Website Inquiry",
    voiceNoteMode: false,
    hinglishPackEnabled: true,
    rawText: "Build a modern website quickly.",
  },
  {
    id: "rohan-whatsapp",
    label: "WhatsApp Conflict (E-commerce)",
    projectName: "Rohan T-Shirt Store",
    voiceNoteMode: false,
    hinglishPackEnabled: true,
    rawText:
      "[11:18, 29/12] Rohan: hi bro\n" +
      "[11:18, 29/12] Rohan: amar t-shirt brand er jonno ekta modern online store lagbe, no animations.\n" +
      "[11:19, 29/12] Rohan: Home, Shop, Contact page thakbe r cart option chai. Actually, add smooth animations to every section.\n" +
      "[11:20, 29/12] Rohan: urgent hai plz asap baniye dao, budget tight ache.",
  },
  {
    id: "voice-app",
    label: "Voice Note (App)",
    projectName: "Booking App Voice Note",
    voiceNoteMode: true,
    hinglishPackEnabled: true,
    rawText:
      "hi we need a mobile booking app with booking calendar and push notifications " +
      "also maybe add dark mode later " +
      "actually wait no we do not need a blog and launch before next Friday",
  },
  {
    id: "redesign-fix",
    label: "Redesign / Bug Fix",
    projectName: "Checkout Fix & Redesign",
    voiceNoteMode: false,
    hinglishPackEnabled: true,
    rawText:
      "We need a redesign of our existing website and bug fixes for the contact form. " +
      "Just a small tweak — should only take a couple hours. " +
      "Make it user-friendly and SEO-ready. Launch by EOD.",
  },
  {
    id: "clear-ecommerce",
    label: "Complete E-commerce (0 Debt)",
    projectName: "Complete Store Spec",
    voiceNoteMode: false,
    hinglishPackEnabled: true,
    rawText:
      "Build an ecommerce website with Razorpay checkout, GST invoicing, " +
      "shipping zones, 15 products, and return flow. " +
      "Budget is ₹50,000, launch on 2027-02-01. " +
      "We already have the logo. My co-founder needs to sign off.",
  },
];

interface RequestInputPanelProps {
  rawText: string;
  onRawTextChange: (value: string) => void;
  voiceNoteMode: boolean;
  onVoiceNoteModeChange: (enabled: boolean) => void;
  hinglishPackEnabled: boolean;
  onHinglishPackEnabledChange: (enabled: boolean) => void;
  onApplyPreset: (preset: {
    projectName: string;
    rawText: string;
    voiceNoteMode: boolean;
    hinglishPackEnabled: boolean;
  }) => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
  activeSpan: TextSpan | null;
  onClearActiveSpan: () => void;
  hasAnalysis: boolean;
  errorMessage: string | null;
}

export function RequestInputPanel({
  rawText,
  onRawTextChange,
  voiceNoteMode,
  onVoiceNoteModeChange,
  hinglishPackEnabled,
  onHinglishPackEnabledChange,
  onApplyPreset,
  onAnalyze,
  isAnalyzing,
  activeSpan,
  onClearActiveSpan,
  hasAnalysis,
  errorMessage,
}: RequestInputPanelProps) {
  const trimmedLength = rawText.trim().length;
  const isOverLimit = rawText.length > MAX_REQUEST_CHARS;
  const canSubmit = trimmedLength > 0 && !isOverLimit && !isAnalyzing;

  const hasValidSpan =
    activeSpan !== null &&
    activeSpan.start >= 0 &&
    activeSpan.end <= rawText.length &&
    activeSpan.start < activeSpan.end;

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Original Client Request
          </h2>
          <p className="text-xs text-slate-500">
            Paste raw WhatsApp chats, emails, or transcripts. Original wording is
            preserved verbatim for quote anchoring.
          </p>
        </div>
        <button
          type="button"
          onClick={onAnalyze}
          disabled={!canSubmit}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {isAnalyzing
            ? "Analyzing…"
            : hasAnalysis
              ? "Re-Analyze as New Brief"
              : "Analyze Request"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Try sample:
        </span>
        {DEMO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onApplyPreset({
                projectName: preset.projectName,
                rawText: preset.rawText,
                voiceNoteMode: preset.voiceNoteMode,
                hinglishPackEnabled: preset.hinglishPackEnabled,
              })
            }
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 px-4 py-2.5 text-xs text-slate-700">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={voiceNoteMode}
            onChange={(event) => onVoiceNoteModeChange(event.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span className="font-medium">Voice Transcript Segmentation</span>
          <span className="text-slate-400">
            (splits run-on pasted transcripts)
          </span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={hinglishPackEnabled}
            onChange={(event) =>
              onHinglishPackEnabledChange(event.target.checked)
            }
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span className="font-medium">Hinglish / Shorthand Pack</span>
        </label>
      </div>

      <div className="p-4">
        <label htmlFor="client-request-textarea" className="sr-only">
          Client request text
        </label>
        <textarea
          id="client-request-textarea"
          value={rawText}
          onChange={(event) => onRawTextChange(event.target.value)}
          rows={11}
          placeholder={
            "Paste a messy client message here...\n\nExample:\n[11:18, 29/12] Rohan: Need a modern online store with Home, Shop, Contact pages and cart option, plz asap, budget tight."
          }
          className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/50 p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Deterministic local NLP · Zero hallucination · Quote-or-Block
            verified
          </span>
          <span className={isOverLimit ? "font-semibold text-rose-600" : ""}>
            {rawText.length.toLocaleString()} /{" "}
            {MAX_REQUEST_CHARS.toLocaleString()} chars
          </span>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        {hasValidSpan && activeSpan && (
          <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-900">
                <span>Verbatim Evidence Anchor</span>
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-normal text-indigo-700 ring-1 ring-indigo-200">
                  chars {activeSpan.start}–{activeSpan.end}
                </span>
                {activeSpan.sender && (
                  <span className="text-[11px] font-normal text-indigo-700">
                    Sender: {activeSpan.sender}
                  </span>
                )}
                {activeSpan.timestamp && (
                  <span className="text-[11px] font-normal text-indigo-700">
                    {activeSpan.timestamp}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClearActiveSpan}
                className="text-xs font-medium text-indigo-700 hover:underline"
              >
                Clear highlight
              </button>
            </div>
            <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-white p-2.5 font-mono text-xs leading-relaxed text-slate-700 ring-1 ring-indigo-100">
              {rawText.slice(0, activeSpan.start)}
              <mark className="rounded bg-amber-200 px-0.5 font-semibold text-slate-900">
                {rawText.slice(activeSpan.start, activeSpan.end)}
              </mark>
              {rawText.slice(activeSpan.end)}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
