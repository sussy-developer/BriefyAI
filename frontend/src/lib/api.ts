import {
  AnalyzeResponse,
  DomainArchetype,
  ScopeConflict,
  ScopeFinding,
} from "../types/brief";

const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env
    ?.VITE_API_URL || "http://localhost:8000";

export async function checkApiHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${API_BASE}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    clearTimeout(timer);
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
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Partial<AnalyzeResponse>;
    return normalizeResponse(data, payload.rawText, payload.archetype);
  } catch {
    return buildEnginePreview(
      payload.rawText,
      payload.archetype,
      payload.voiceNoteMode,
      payload.hinglishPack
    );
  }
}

function normalizeResponse(
  data: Partial<AnalyzeResponse>,
  rawText: string,
  archetype: DomainArchetype
): AnalyzeResponse {
  const fallback = buildEnginePreview(rawText, archetype, false, true);
  return {
    projectId: data.projectId || fallback.projectId,
    rawText: data.rawText || rawText,
    cleanedText: data.cleanedText || rawText,
    archetype: data.archetype || archetype,
    decisionDebtScore:
      typeof data.decisionDebtScore === "number"
        ? data.decisionDebtScore
        : fallback.decisionDebtScore,
    unanchoredRate:
      typeof data.unanchoredRate === "number"
        ? data.unanchoredRate
        : fallback.unanchoredRate,
    findings: Array.isArray(data.findings) ? data.findings : fallback.findings,
    conflicts: Array.isArray(data.conflicts)
      ? data.conflicts
      : fallback.conflicts,
    brief: data.brief || fallback.brief,
    blockerQuestions: Array.isArray(data.blockerQuestions)
      ? data.blockerQuestions
      : fallback.blockerQuestions,
  };
}

function findSpan(text: string, term: string) {
  const idx = text.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return undefined;
  return {
    start: idx,
    end: idx + term.length,
    quote: text.slice(idx, idx + term.length),
  };
}

function buildEnginePreview(
  rawText: string,
  archetype: DomainArchetype,
  voiceNoteMode: boolean,
  hinglishPack: boolean
): AnalyzeResponse {
  const text = rawText.trim();
  const cleanedText = voiceNoteMode
    ? text.replace(/\s+/g, " ").replace(/([.!?])\s*/g, "$1\n")
    : text;

  const findings: ScopeFinding[] = [];
  const conflicts: ScopeConflict[] = [];

  const modernSpan = findSpan(text, "modern");
  if (modernSpan) {
    findings.push({
      id: "f-modern",
      category: "Visual Spec",
      title: "Subjective styling claim",
      status: "Unclear",
      severity: "High",
      note: "Adjective lacks layout references, typography tokens, or benchmark URLs.",
      span: modernSpan,
    });
  }

  const urgentSpan = findSpan(text, "urgent") || findSpan(text, "asap");
  if (urgentSpan) {
    findings.push({
      id: "f-urgent",
      category: "Schedule",
      title: "Unbounded rush timeline",
      status: "Unclear",
      severity: "High",
      note: "No launch date, QA buffer, or milestone sign-off window was provided.",
      span: urgentSpan,
    });
  }

  const budgetSpan =
    findSpan(text, "15k") || findSpan(text, "budget") || findSpan(text, "k");
  if (budgetSpan && hinglishPack) {
    findings.push({
      id: "f-budget",
      category: "Commercials",
      title: "Currency & GST/tax unverified",
      status: "Unclear",
      severity: "Medium",
      note: "Shorthand budget detected without INR/USD currency or revision cap.",
      span: budgetSpan,
    });
  }

  const noBlogSpan =
    findSpan(text, "no blog") || findSpan(text, "ignore blog");
  if (noBlogSpan) {
    findings.push({
      id: "f-negation",
      category: "Verified Exclusion",
      title: "Blog module explicitly excluded",
      status: "Confirmed",
      severity: "Low",
      note: "Negation gate verified verbatim; CMS blog will not be generated.",
      span: noBlogSpan,
    });
  }

  findings.push({
    id: "f-hosting",
    category: "Infra & Ownership",
    title: "DNS, hosting & copy owner missing",
    status: "Missing - TBC",
    severity: "High",
    note: "Blocked until client confirms domain registrar, hosting credentials, and final copy.",
  });

  const staticSpan = findSpan(text, "static");
  const dashboardSpan = findSpan(text, "dashboard");
  if (staticSpan && dashboardSpan) {
    conflicts.push({
      id: "c-1",
      title: "Static vs. Interactive Scope Conflict",
      detail: "Thread requests static delivery alongside authenticated dashboard state.",
      spanA: staticSpan,
      spanB: dashboardSpan,
    });
  }

  const unresolvedCount = findings.filter((f) => f.status !== "Confirmed").length;
  const decisionDebtScore = Math.min(95, 22 + unresolvedCount * 16);
  const unanchoredRate =
    findings.length === 0
      ? 0
      : Math.round(
          (findings.filter((f) => !f.span && f.status === "Confirmed").length /
            findings.length) *
            100
        );

  return {
    projectId: `br-${Date.now().toString(36)}`,
    rawText: text,
    cleanedText,
    archetype,
    decisionDebtScore,
    unanchoredRate,
    findings,
    conflicts,
    brief: {
      projectTitle: `${archetype} — Verified Scope`,
      archetype,
      summary:
        "Compiled strictly from verified client spans. Unresolved terms remain flagged or locked as TBC until sign-off.",
      budget: budgetSpan ? `${budgetSpan.quote} (Currency TBC)` : "TBC",
      timeline: urgentSpan ? "Rush window (Date TBC)" : "Milestone TBC",
      hostingOwner: "Client / Studio (TBC)",
      deliverables: [
        { id: "d1", text: "Lock sitemap & page inventory", owner: "Studio", done: false },
        { id: "d2", text: "Supply brand assets & copy deck", owner: "Client", done: false },
        { id: "d3", text: "Verify contact/lead form routing", owner: "Studio", done: false },
        { id: "d4", text: "Confirm DNS & production deploy owner", owner: "TBC", done: false },
      ],
    },
    blockerQuestions: [
      {
        id: "q1",
        question: "Which visual reference matches your expectation?",
        options: [
          "A) Minimal editorial layout",
          "B) High-contrast product showcase",
          "C) I will paste 1–2 links",
        ],
      },
      {
        id: "q2",
        question: "What is the hard launch deadline?",
        options: [
          "A) Within 7 days (rush scope)",
          "B) 2–3 weeks (standard QA)",
          "C) Flexible after kickoff",
        ],
      },
      {
        id: "q3",
        question: "Who owns hosting, DNS, and final text?",
        options: [
          "A) Client provides all",
          "B) Studio provisions (+fee)",
          "C) Confirm on call",
        ],
      },
    ],
  };
}