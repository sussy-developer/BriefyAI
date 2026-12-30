export type ScopeStatus = "confirmed" | "unclear" | "missing";

export type ProjectArchetype = "website" | "ecommerce" | "app" | "redesign";

export type OutreachTone = "whatsapp" | "email" | "formal";

export interface TextSpan {
  start: number;
  end: number;
  quote: string;
  sender?: string | null;
  timestamp?: string | null;
}

export interface FindingItem {
  id: string;
  category: string;
  summary: string;
  status: ScopeStatus;
  evidence?: TextSpan | null;
  risk_reason?: string | null;
  is_conflict: boolean;
}

export interface BlockerQuestion {
  id: string;
  prompt: string;
  options: string[];
  priority: number;
}

export interface DecisionDebtSummary {
  score: number;
  blocker_count: number;
  top_risks: string[];
}

export interface BriefDocument {
  title: string;
  archetype: ProjectArchetype;
  confirmed_items: FindingItem[];
  unclear_items: FindingItem[];
  missing_items: FindingItem[];
  deliverables: string[];
}

export interface AnalyzeRequestPayload {
  raw_text: string;
  project_name?: string;
  client_name?: string;
  archetype_override?: ProjectArchetype;
  voice_note_mode: boolean;
  hinglish_pack_enabled: boolean;
}

export interface AnalyzeResponse {
  project_id: string;
  raw_text: string;
  archetype: ProjectArchetype;
  brief: BriefDocument;
  decision_debt: DecisionDebtSummary;
  questions: BlockerQuestion[];
  outreach_by_tone: Record<OutreachTone, string>;
}
