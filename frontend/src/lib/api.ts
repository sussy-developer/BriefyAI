import {
  AnalyzeResponse,
  DomainArchetype,
  InputMode,
  ParsedMessage,
  ScopeConflict,
  ScopeFinding,
} from "../types/brief";

const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env
    ?.VITE_API_URL || "http://localhost:8000";

export async function checkApiHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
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
  projectName: string;
  rawText: string;
  inputMode: InputMode;
  cleanBoilerplate: boolean;
  archetype: DomainArchetype;
}): Promise<AnalyzeResponse> {
  try {
    const res = await fetch(`${API_BASE}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectName: payload.projectName,
        rawText: payload.rawText,
        voiceNoteMode: payload.inputMode === "Voice Note",
        hinglishPack: true,
        archetype: payload.archetype,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Partial<AnalyzeResponse>;
    const fallback = buildLocalAnalysis(
      payload.projectName,
      payload.rawText,
      payload.archetype,
      payload.inputMode,
      payload.cleanBoilerplate
    );
    return { ...fallback, ...data };
  } catch {
    return buildLocalAnalysis(
      payload.projectName,
      payload.rawText,
      payload.archetype,
      payload.inputMode,
      payload.cleanBoilerplate
    );
  }
}

function parseMessages(
  rawText: string,
  inputMode: InputMode,
  cleanBoilerplate: boolean
): ParsedMessage[] {
  const normalized =
    inputMode === "Voice Note"
      ? rawText.replace(
          /\b(also we need|and then|oh and by the way|actually ignore that)\b/gi,
          "\n$1"
        )
      : rawText;

  const lines = normalized
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const parsed: ParsedMessage[] = [];
  let idx = 0;

  for (const line of lines) {
    if (
      cleanBoilerplate &&
      /^(on\s.+wrote:|sent from my|best regards|confidentiality notice)/i.test(
        line
      )
    ) {
      continue;
    }
    const waMatch = line.match(
      /^\[?(\d{1,2}:\d{2})(?:,\s*[^\]]+)?\]?\s*([^:]+):\s*(.+)$/
    );
    if (waMatch) {
      parsed.push({
        id: `m-${idx++}`,
        timestamp: waMatch[1],
        sender: waMatch[2].trim(),
        text: waMatch[3].trim(),
      });
    } else {
      parsed.push({
        id: `m-${idx++}`,
        timestamp: inputMode === "Voice Note" ? `00:${String(idx * 12).padStart(2, "0")}` : "—",
        sender: inputMode === "Voice Note" ? "Voice Transcript" : "Client",
        text: line,
      });
    }
  }
  return parsed;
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

function buildLocalAnalysis(
  projectName: string,
  rawText: string,
  archetype: DomainArchetype,
  inputMode: InputMode,
  cleanBoilerplate: boolean
): AnalyzeResponse {
  const text = rawText.trim();
  const messages = parseMessages(text, inputMode, cleanBoilerplate);
  const lower = text.toLowerCase();

  const flaggedShorthand: string[] = [];
  for (const phrase of [
    "plz asap",
    "asap",
    "urgent hai",
    "budget tight",
    "same to same",
    "bare 15k",
  ]) {
    if (lower.includes(phrase)) flaggedShorthand.push(phrase);
  }

  const findings: ScopeFinding[] = [];
  const conflicts: ScopeConflict[] = [];

  if (
    lower.includes("home") ||
    lower.includes("shop") ||
    lower.includes("contact") ||
    lower.includes("cart")
  ) {
    findings.push({
      id: "f-pages",
      category: "Deliverables",
      title: "Pages & core features specified",
      status: "Confirmed",
      severity: "Low",
      note: "Anchored verbatim from client request.",
      span:
        findSpan(text, "Home, Shop, Contact") ||
        findSpan(text, "contact form") || {
          start: 0,
          end: Math.min(32, text.length),
          quote: text.slice(0, 32),
        },
    });
  }

  if (lower.includes("modern") || lower.includes("zara") || lower.includes("same to same")) {
    findings.push({
      id: "f-modern",
      category: "Design",
      title: 'Design aesthetic ("modern" / reference)',
      status: "Unclear",
      severity: "High",
      note: "Subjective styling claim — confirm exact layout references & IP rules.",
      span:
        findSpan(text, "modern online store") ||
        findSpan(text, "modern") ||
        findSpan(text, "same to same"),
    });
  }

  if (
    lower.includes("payment") ||
    lower.includes("checkout") ||
    archetype === "E-commerce Playbook"
  ) {
    findings.push({
      id: "f-payment",
      category: "Checkout",
      title: "Payment gateway & checkout flow",
      status: "Not specified",
      severity: "High",
      note: "To be confirmed (No citation found)",
    });
  }

  if (
    lower.includes("plz asap") ||
    lower.includes("urgent") ||
    lower.includes("asap")
  ) {
    findings.push({
      id: "f-timeline",
      category: "Timeline",
      title: 'Timeline & delivery date ("plz asap")',
      status: "Unclear",
      severity: "High",
      note: "Urgency without a fixed launch date or QA buffer.",
      span:
        findSpan(text, "plz asap") ||
        findSpan(text, "urgent") ||
        findSpan(text, "asap"),
    });
  }

  findings.push({
    id: "f-assets",
    category: "Content",
    title: "Content, copy & photography assets",
    status: "Not specified",
    severity: "Medium",
    note: "To be confirmed (No citation found)",
  });

  if (
    (lower.includes("no animations") && lower.includes("animation")) ||
    (lower.includes("static") && lower.includes("dashboard"))
  ) {
    conflicts.push({
      id: "c-conflict",
      title: "Potential Requirement Conflict",
      earlierTime: messages[0]?.timestamp || "Earlier",
      earlierQuote:
        findSpan(text, "no animations")?.quote ||
        findSpan(text, "static")?.quote ||
        "Earlier constraint",
      laterTime: messages[messages.length - 1]?.timestamp || "Later",
      laterQuote:
        findSpan(text, "smooth animations")?.quote ||
        findSpan(text, "dashboard")?.quote ||
        "Later requirement",
      clarification:
        "Should animations/static constraints be excluded strictly, or do you want lightweight motion with mobile performance guardrails?",
      spanA: findSpan(text, "no animations") || findSpan(text, "static"),
    });
  }

  const blockers = findings.filter((f) => f.status === "Not specified").length;
  const unclear = findings.filter((f) => f.status === "Unclear").length;
  const decisionHealth = Math.max(
    24,
    Math.min(96, 100 - blockers * 10 - unclear * 9 - conflicts.length * 14)
  );

  return {
    projectId: `BR-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    projectName: projectName.trim() || "Untitled Project",
    rawText: text,
    cleanedText: messages
      .map((m) => `${m.sender} · ${m.timestamp}: ${m.text}`)
      .join("\n"),
    messages,
    flaggedShorthand,
    archetype,
    decisionHealth,
    findings,
    conflicts,
    brief: {
      projectTitle: `${projectName.trim() || "Untitled Project"} — Verified Brief`,
      archetype,
      summary:
        "Compiled strictly from verified client statements. Unanchored requirements remain locked as To be confirmed until client sign-off.",
      budget: lower.includes("15k")
        ? "15k (Currency TBC)"
        : lower.includes("budget tight")
        ? "Tight / Range TBC"
        : "To be confirmed",
      timeline:
        lower.includes("asap") || lower.includes("urgent")
          ? "ASAP (Exact Date TBC)"
          : "To be confirmed",
      hostingOwner: "To be confirmed",
      deliverables: [
        { id: "d1", text: "Confirm sitemap & core pages", owner: "Studio", done: false },
        { id: "d2", text: "Supply brand copy & photography", owner: "Client", done: false },
        { id: "d3", text: "Lock payment gateway & checkout rules", owner: "TBC", done: false },
        { id: "d4", text: "Confirm hosting, domain & DNS owner", owner: "TBC", done: false },
      ],
    },
    blockerQuestions: [
      {
        id: "q1",
        question:
          "By 'modern', do you picture (A) clean & minimal, (B) bold animations, or (C) 1–2 example links?",
        options: ["(A) Clean & minimal", "(B) Bold animations", "(C) Share 1–2 links"],
      },
      {
        id: "q2",
        question: "What is your exact target launch date?",
        options: [
          "(A) Within 10 days (rush)",
          "(B) 2–3 weeks (standard)",
          "(C) Flexible next month",
        ],
      },
      {
        id: "q3",
        question: "Who will provide text, photography, and hosting access?",
        options: [
          "(A) Client provides all",
          "(B) Studio handles (+fee)",
          "(C) Decide on a quick call",
        ],
      },
    ],
  };
}