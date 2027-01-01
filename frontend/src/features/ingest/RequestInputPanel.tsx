import { AlertTriangle, ArrowUpRight, Mic, Square, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { InputMode, ParsedMessage, SourceSpan } from "../../types/brief";

interface RequestInputPanelProps {
  rawText: string;
  setRawText: (v: string) => void;
  inputMode: InputMode;
  setInputMode: (m: InputMode) => void;
  cleanBoilerplate: boolean;
  setCleanBoilerplate: (v: boolean) => void;
  voiceAudioName?: string;
  setVoiceAudioName: (name?: string) => void;
  messages: ParsedMessage[];
  activeSpan?: SourceSpan;
  flaggedShorthand: string[];
  onAnalyze: () => void;
  loading: boolean;
}

const MODES: InputMode[] = ["WhatsApp Thread", "Voice Note", "Raw Text"];

export function RequestInputPanel({
  rawText,
  setRawText,
  inputMode,
  setInputMode,
  cleanBoilerplate,
  setCleanBoilerplate,
  voiceAudioName,
  setVoiceAudioName,
  messages,
  activeSpan,
  flaggedShorthand,
  onAnalyze,
  loading,
}: RequestInputPanelProps) {
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0;

  const toggleRecording = () => {
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (e: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onend: () => void;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (e: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onend: () => void;
            start: () => void;
            stop: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (e: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onend: () => void;
            start: () => void;
            stop: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!SpeechRec) {
      setVoiceAudioName("Browser speech API unavailable — paste transcript below");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript || "")
        .join(" ");
      setRawText(transcript);
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    setVoiceAudioName("Live Mic Recording");
    rec.start();
  };

  const highlightText = (text: string) => {
    if (!activeSpan?.quote) return text;
    const idx = text.toLowerCase().indexOf(activeSpan.quote.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark className="rounded bg-[#F4A261]/45 px-1 py-0.5 font-semibold text-[#111111]">
          {text.slice(idx, idx + activeSpan.quote.length)}
        </mark>
        {text.slice(idx + activeSpan.quote.length)}
      </>
    );
  };

  return (
    <section className="flex h-full flex-col justify-between rounded-3xl border border-[#E3D6C3]/80 bg-[#FFFDF9]/72 p-4 shadow-[0_14px_40px_rgba(17,17,17,0.06)] backdrop-blur-xl">
      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-base font-bold text-[#111111]">
              Original Request
            </h2>
            <span className="text-xs text-[#6B6257]">
              {messages.length} messages · {wordCount} words
            </span>
          </div>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={loading || !rawText.trim()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E28338]/80 bg-[#F4A261]/95 px-3 py-1.5 text-xs font-bold text-[#111111] shadow-[0_4px_14px_rgba(226,131,56,0.22)] transition hover:bg-[#E28338] disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Analyze"}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3D6C3]/75 pb-3">
          <div className="flex items-center gap-1 rounded-xl border border-[#E3D6C3]/60 bg-[#F3ECE1]/70 p-0.5 backdrop-blur-md">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setInputMode(m)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  inputMode === m
                    ? "bg-[#FFFDF9]/95 text-[#111111] shadow-xs"
                    : "text-[#5A5248] hover:text-[#111111]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCleanBoilerplate(!cleanBoilerplate)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111]"
          >
            <span>Clean Boilerplate</span>
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                cleanBoilerplate ? "bg-[#F4A261]" : "bg-[#D5C3AA]"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#111111] transition ${
                  cleanBoilerplate ? "translate-x-4" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>

        {inputMode === "Voice Note" && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E3D6C3]/80 bg-[#FAF8F5]/70 px-3 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleRecording}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  recording
                    ? "bg-[#111111] text-[#FAF8F5]"
                    : "bg-[#F4A261]/95 text-[#111111]"
                }`}
              >
                {recording ? (
                  <>
                    <Square className="h-3.5 w-3.5" /> Stop Mic
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" /> Record Voice Note
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3D6C3]/85 bg-[#FFFDF9]/80 px-3 py-1.5 text-xs font-semibold text-[#111111] hover:border-[#F4A261]"
              >
                <Upload className="h-3.5 w-3.5" /> Upload Audio
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setVoiceAudioName(file.name);
                }}
              />
            </div>

            {voiceAudioName && (
              <span className="truncate text-[11px] font-medium text-[#6B6257]">
                {voiceAudioName}
              </span>
            )}
          </div>
        )}

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={
            inputMode === "Voice Note"
              ? "Record with mic above or paste unpunctuated voice-note transcript..."
              : inputMode === "WhatsApp Thread"
              ? "Paste WhatsApp export with timestamps (e.g. [11:18] Client: ...)"
              : "Paste raw client email or scope message..."
          }
          className="mb-4 h-32 w-full resize-none rounded-2xl border border-[#E3D6C3]/85 bg-[#FAF8F5]/72 p-3 text-xs leading-relaxed text-[#111111] placeholder-[#8C8073] outline-none backdrop-blur-md focus:border-[#E28338] focus:bg-[#FFFDF9]/90"
        />

        {messages.length > 0 && (
          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl border border-[#E3D6C3]/75 bg-[#FAF8F5]/75 px-3.5 py-2.5 backdrop-blur-md"
              >
                <div className="mb-0.5 text-[11px] font-medium text-[#6B6257]">
                  {m.sender} · {m.timestamp}
                </div>
                <p className="text-sm leading-relaxed text-[#111111]">
                  {highlightText(m.text)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {flaggedShorthand.length > 0 && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#E28338]/55 bg-[#FFF1E2]/80 px-3 py-2 text-xs font-semibold text-[#111111] backdrop-blur-md">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#E28338]" />
          <span>Shorthand Flagged: {flaggedShorthand.join(" · ")}</span>
        </div>
      )}
    </section>
  );
}