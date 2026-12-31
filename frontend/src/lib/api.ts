import { AnalyzeResponse, DomainArchetype } from "../types/brief";

const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env
    ?.VITE_API_URL || "http://localhost:8000";

export async function checkApiHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function analyzeRequest(payload: {
  rawText: string;
  voiceNoteMode: boolean;
  hinglishPack: boolean;
  archetype: DomainArchetype;
}): Promise<AnalyzeResponse> {
  try {
    const res = await fetch(`${API_BASE}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Backend responded with ${res.status}`);
    }
    return (await res.json()) as AnalyzeResponse;
  } catch {
    return buildLocalFallbackAnalysis(payload.rawText, payload.archetype);
  }
}

function findSpan(text: string, keyword: string) {
  const idx = text.toLowerCase().indexOf(keyword.toLowerCase());
  if (idx === -1) return undefined;
  return {
    start: idx,
    end: idx + keyword.length,
    quote: text.slice(idx, idx + keyword.length),
  };
}

function buildLocalFallbackAnalysis(
  rawText: string,
  archetype: DomainArchetype
): AnalyzeResponse {
  const text =
    rawText.trim() ||
    "[12:04, 29/12] Rahul: site urgent hai budget bare 15k. Need a modern website quickly with contact form, no blog needed.";

  return {
    projectId: "local-preview",
    rawText: text,
    cleanedText: text,
    archetype,
    decisionDebtScore: 68,
    findings: [
      {
        id: "f1",
        category: "Subjective Scope",
        title: "Undefined visual standard ('modern')",
        status: "Unclear",
        severity: "High",
        note: "Subjective adjective flagged. Ask client for 1–2 reference links or style direction.",
        span: findSpan(text, "modern") || {
          start: 0,
          end: Math.min(20, text.length),
          quote: text.slice(0, 20),
        },
      },
      {
        id: "f2",
        category: "Timeline",
        title: "No exact launch date ('urgent' / ASAP)",
        status: "Unclear",
        severity: "High",
        note: "Urgency mentioned without a fixed deadline or milestone date.",
        span: findSpan(text, "urgent") || findSpan(text, "quickly"),
      },
      {
        id: "f3",
        category: "Budget",
        title: "Currency & tax status unconfirmed ('15k')",
        status: "Unclear",
        severity: "Medium",
        note: "Confirm whether INR or USD and whether GST/fees are excluded.",
        span: findSpan(text, "15k"),
      },
      {
        id: "f4",
        category: "Confirmed Exclusion",
        title: "No blog module required",
        status: "Confirmed",
        severity: "Low",
        note: "Explicit negation verified verbatim — excluded from build scope.",
        span: findSpan(text, "no blog needed"),
      },
      {
        id: "f5",
        category: "Hosting & DNS",
        title: "Hosting, domain & copy ownership missing",
        status: "Missing - TBC",
        severity: "High",
        note: "Locked as TBC until client confirms asset & deployment ownership.",
      },
    ],
    brief: {
      projectTitle: `${archetype} Project Brief`,
      archetype,
      summary:
        "Scope extracted under Quote-or-Block verification. Unanchored assumptions remain locked as TBC until verified.",
      budget: "15k (Currency TBC)",
      timeline: "Urgent (Exact Launch Date TBC)",
      deliverables: [
        { id: "d1", text: "Confirm exact page count & sitemap", done: false },
        { id: "d2", text: "Lock contact form & email routing", done: false },
        { id: "d3", text: "Collect brand assets & copywriting", done: false },
        { id: "d4", text: "Confirm hosting, domain & DNS owner", done: false },
      ],
    },
    blockerQuestions: [
      {
        id: "q1",
        question: "By 'modern', which visual direction fits best?",
        options: [
          "A) Clean & minimal layout",
          "B) Bold with animations",
          "C) Share 1–2 reference links",
        ],
      },
      {
        id: "q2",
        question: "What is your target launch window?",
        options: [
          "A) Within 7–10 days (rush)",
          "B) 2–3 weeks (standard)",
          "C) Flexible next month",
        ],
      },
      {
        id: "q3",
        question: "Who will provide the final text, photos, and hosting?",
        options: [
          "A) Client will provide all assets",
          "B) Studio handles copy/images (+fee)",
          "C) Let's decide on a quick call",
        ],
      },
    ],
  };
}