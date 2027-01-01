import { FileAudio, Mic, Square, Upload, X } from "lucide-react";
import type { ChangeEvent, DragEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { DotArrowButton } from "../../components/ui/DotArrowButton";
import { MOTION_EASE, gsap, runMotion } from "../../lib/motion";
import type { AudioTranscriptionResponse, TextSpan } from "../../types/api";

interface DemoPreset {
  id: string;
  label: string;
  projectName: string;
  voiceNoteMode: boolean;
  hinglishPackEnabled: boolean;
  rawText: string;
}

const MAX_REQUEST_CHARS = 50_000;
const AUDIO_ACCEPT_ATTR =
  "audio/*,video/*,.mp3,.wav,.ogg,.opus,.m4a,.aac,.flac,.webm,.mp4,.amr,.3gp,.wma";

function pickRecorderMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "", ext: "webm" };
  }
  const candidates: readonly { mimeType: string; ext: string }[] = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
    { mimeType: "audio/mp4", ext: "m4a" },
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return { mimeType: "", ext: "webm" };
}

function formatRecordingTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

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
    label: "WhatsApp Conflict",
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
    label: "Redesign / Fix",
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
    label: "Complete E-commerce",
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
  onTranscribeAudio: (
    audio: Blob | File,
    filename: string,
    language: string,
  ) => void;
  onAudioError: (message: string) => void;
  isAnalyzing: boolean;
  isTranscribingAudio: boolean;
  audioMeta: AudioTranscriptionResponse | null;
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
  onTranscribeAudio,
  onAudioError,
  isAnalyzing,
  isTranscribingAudio,
  audioMeta,
  activeSpan,
  onClearActiveSpan,
  hasAnalysis,
  errorMessage,
}: RequestInputPanelProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelRecordingRef = useRef<boolean>(false);

  const [audioLanguage, setAudioLanguage] = useState<string>("auto");
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [isDraggingAudio, setIsDraggingAudio] = useState<boolean>(false);

  const audioFileInputId = useId();
  const audioLangSelectId = useId();

  const canRecordAudio =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";

  const isBusy = isAnalyzing || isTranscribingAudio;
  const trimmedLength = rawText.trim().length;
  const isOverLimit = rawText.length > MAX_REQUEST_CHARS;
  const canSubmit = trimmedLength > 0 && !isOverLimit && !isBusy && !isRecording;

  const hasValidSpan =
    activeSpan !== null &&
    activeSpan.start >= 0 &&
    activeSpan.end <= rawText.length &&
    activeSpan.start < activeSpan.end;

  const handlersRef = useRef({
    onTranscribeAudio,
    onAudioError,
    audioLanguage,
  });
  handlersRef.current = { onTranscribeAudio, onAudioError, audioLanguage };

  const stopMediaTracks = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stopMediaTracks();
    };
  }, []);

  const dispatchAudioUpload = (blob: Blob | File, filename: string) => {
    if (blob.size === 0) {
      handlersRef.current.onAudioError(
        "The selected audio clip is empty. Choose a valid audio or video file.",
      );
      return;
    }
    handlersRef.current.onTranscribeAudio(
      blob,
      filename,
      handlersRef.current.audioLanguage,
    );
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) {
      return;
    }
    dispatchAudioUpload(picked, picked.name || "client-audio");
  };

  const handleStartRecording = async () => {
    if (!canRecordAudio || isBusy || isRecording) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelRecordingRef.current = false;

      const { mimeType, ext } = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelRecordingRef.current;
        const recordedType =
          recorder.mimeType || mimeType || "audio/webm";
        const recordedBlob = new Blob(chunksRef.current, {
          type: recordedType,
        });
        chunksRef.current = [];
        recorderRef.current = null;
        stopMediaTracks();
        setIsRecording(false);

        if (!wasCancelled) {
          dispatchAudioUpload(recordedBlob, `voice-recording.${ext}`);
        }
      };

      recorder.onerror = () => {
        cancelRecordingRef.current = true;
        chunksRef.current = [];
        recorderRef.current = null;
        stopMediaTracks();
        setIsRecording(false);
        handlersRef.current.onAudioError(
          "Microphone recording failed. Check audio permissions or upload a file instead.",
        );
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
    } catch {
      stopMediaTracks();
      setIsRecording(false);
      handlersRef.current.onAudioError(
        "Microphone access was denied or unavailable. You can upload any audio file directly.",
      );
    }
  };

  const handleStopRecording = (cancel: boolean) => {
    cancelRecordingRef.current = cancel;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      stopMediaTracks();
      setIsRecording(false);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (isBusy || isRecording) {
      return;
    }
    if (Array.from(event.dataTransfer.types).includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setIsDraggingAudio(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingAudio(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) {
      return;
    }
    event.preventDefault();
    setIsDraggingAudio(false);
    if (isBusy || isRecording) {
      return;
    }
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      dispatchAudioUpload(dropped, dropped.name || "dropped-audio");
    }
  };

  useEffect(() => {
    return runMotion(sectionRef.current, () => {
      const tl = gsap.timeline();
      tl.fromTo(
        sectionRef.current,
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.34,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      ).fromTo(
        "[data-preset-pill]",
        { y: 6, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.24,
          stagger: 0.025,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
        "-=0.22",
      );
    });
  }, []);

  return (
    <section
      ref={sectionRef}
      className="studio-card overflow-hidden rounded-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#141418]/12 bg-[#F6F4FF]/70 px-5 py-4">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight text-[#141418]">
            Client Request Source
          </h2>
          <p className="mt-0.5 text-xs text-[#434956]">
            Original wording stays immutable for verbatim quote anchoring.
          </p>
        </div>
        <DotArrowButton
          label={
            isAnalyzing
              ? "Analyzing…"
              : hasAnalysis
                ? "Re-Analyze Brief"
                : "Analyze Request"
          }
          size="lg"
          onClick={onAnalyze}
          disabled={!canSubmit}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.05] bg-[#FAFBFD] px-5 py-3">
        <span className="mr-1 text-[11.5px] font-medium text-[#6C7382]">
          Samples:
        </span>
        {DEMO_PRESETS.map((preset) => (
          <button
            data-preset-pill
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
            className="studio-btn-trigger"
          >
            <span data-size="sm" className="studio-btn-surface">
              {preset.label}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.05] px-5 py-3 text-xs text-[#434956]">
        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={voiceNoteMode}
              onChange={(event) => onVoiceNoteModeChange(event.target.checked)}
              className="studio-switch"
            />
            <span className="font-medium text-[#141418]">
              Voice note segmentation
            </span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={hinglishPackEnabled}
              onChange={(event) =>
                onHinglishPackEnabledChange(event.target.checked)
              }
              className="studio-switch"
            />
            <span className="font-medium text-[#141418]">
              Hinglish &amp; shorthand pack
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={audioLangSelectId} className="sr-only">
            Audio speech language
          </label>
          <select
            id={audioLangSelectId}
            name="audio_language"
            value={audioLanguage}
            onChange={(event) => setAudioLanguage(event.target.value)}
            disabled={isBusy || isRecording}
            className="studio-select"
          >
            <option value="auto">Audio: Auto-detect</option>
            <option value="en">Audio: English</option>
            <option value="hi">Audio: Hindi / Hinglish</option>
            <option value="bn">Audio: Bengali / English</option>
          </select>

          <label htmlFor={audioFileInputId} className="sr-only">
            Upload client audio or video file
          </label>
          <input
            id={audioFileInputId}
            ref={fileInputRef}
            type="file"
            accept={AUDIO_ACCEPT_ATTR}
            onChange={handleFileChange}
            className="sr-only"
          />

          <button
            type="button"
            disabled={isBusy || isRecording}
            onClick={() => fileInputRef.current?.click()}
            className="studio-btn-trigger"
          >
            <span data-size="sm" className="studio-btn-surface">
              <Upload className="h-3.5 w-3.5 text-[#6E56CF]" aria-hidden="true" />
              <span>Upload Audio / Video</span>
            </span>
          </button>

          {canRecordAudio &&
            (!isRecording ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void handleStartRecording();
                }}
                className="studio-btn-trigger"
              >
                <span data-size="sm" className="studio-btn-surface">
                  <Mic className="h-3.5 w-3.5 text-[#6E56CF]" aria-hidden="true" />
                  <span>Record Voice</span>
                </span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStopRecording(false)}
                  className="studio-btn-trigger"
                >
                  <span
                    data-size="sm"
                    data-variant="warn"
                    className="studio-btn-surface tabular-nums"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>
                      Stop &amp; Audit ({formatRecordingTimer(recordingSeconds)})
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStopRecording(true)}
                  aria-label="Cancel voice recording"
                  className="studio-btn-trigger"
                >
                  <span
                    data-size="sm"
                    className="studio-btn-surface !px-2 text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>
            ))}
        </div>
      </div>

      <div
        className="relative p-4 sm:p-5"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {(isTranscribingAudio || audioMeta) && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#141418] bg-[#F6F4FF] px-3.5 py-2 text-xs text-[#141418] shadow-[3px_3px_0_#141418]"
          >
            {isTranscribingAudio ? (
              <div className="flex items-center gap-2 font-semibold text-[#5b43be]">
                <FileAudio className="h-4 w-4" aria-hidden="true" />
                <span>
                  Decoding audio with FFmpeg &amp; transcribing locally (Whisper)…
                </span>
              </div>
            ) : (
              audioMeta && (
                <div className="flex flex-wrap items-center gap-2">
                  <FileAudio className="h-4 w-4 text-[#5b43be]" aria-hidden="true" />
                  <span className="font-bold">
                    {audioMeta.filename || "Voice note"}
                  </span>
                  <span className="tabular-nums rounded-lg border-[1.5px] border-[#141418] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#141418] shadow-[1.5px_1.5px_0_#141418]">
                    {audioMeta.duration_seconds.toFixed(1)}s
                    {audioMeta.detected_language
                      ? ` · ${audioMeta.detected_language}`
                      : ""}
                    {` · whisper-${audioMeta.model}`}
                  </span>
                  <span className="text-[11px] font-medium text-[#434956]">
                    Verbatim transcript verified &amp; segmented below
                  </span>
                </div>
              )
            )}
          </div>
        )}

        <div className="relative">
          <label htmlFor="client-request-textarea" className="sr-only">
            Client request text
          </label>
          <textarea
            id="client-request-textarea"
            value={rawText}
            onChange={(event) => onRawTextChange(event.target.value)}
            rows={10}
            placeholder={
              "Paste a messy WhatsApp thread, email, or drop/upload any voice clip (.ogg, .opus, .mp3, .m4a, .wav, .webm, .mp4)…\n\nExample:\n[11:18, 29/12] Rohan: Need a modern online store with Home, Shop, Contact pages and cart option, plz asap, budget tight."
            }
            className="studio-field w-full resize-y rounded-xl p-3.5 font-mono text-[12px] leading-relaxed text-[#141418] placeholder:text-[#6C7382]"
          />
          {isDraggingAudio && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl border-2 border-dashed border-[#6E56CF] bg-[#F6F4FF]/90 text-xs font-semibold text-[#6E56CF]">
              Drop any audio or video voice clip to transcribe &amp; audit locally
            </div>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6C7382]">
          <span>
            Local FFmpeg + Whisper STT + spaCy verification · zero external calls
          </span>
          <span
            className={`tabular-nums ${
              isOverLimit ? "font-semibold text-rose-600" : ""
            }`}
          >
            {rawText.length.toLocaleString()} /{" "}
            {MAX_REQUEST_CHARS.toLocaleString()} chars
          </span>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 rounded-xl border-2 border-[#141418] bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 shadow-[3px_3px_0_#e11d48]"
          >
            {errorMessage}
          </div>
        )}

        {hasValidSpan && activeSpan && (
          <div className="mt-4 rounded-xl border-2 border-[#141418] bg-[#F6F4FF] p-3.5 shadow-[3px_3px_0_#141418]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#141418]">
                <span>Verbatim Evidence Anchor</span>
                <span className="tabular-nums rounded-lg border-[1.5px] border-[#141418] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#5b43be] shadow-[1.5px_1.5px_0_#141418]">
                  chars {activeSpan.start}–{activeSpan.end}
                </span>
                {activeSpan.sender && (
                  <span className="text-[11px] font-normal text-[#434956]">
                    Sender: {activeSpan.sender}
                  </span>
                )}
                {activeSpan.timestamp && (
                  <span className="text-[11px] font-normal text-[#6C7382]">
                    {activeSpan.timestamp}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClearActiveSpan}
                className="text-xs font-medium text-[#6E56CF] hover:underline"
              >
                Clear highlight
              </button>
            </div>
            <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-white p-3 font-mono text-xs leading-relaxed text-[#1E222B] ring-1 ring-black/[0.06]">
              {rawText.slice(0, activeSpan.start)}
              <mark className="rounded bg-amber-200 px-0.5 font-semibold text-[#141418]">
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
