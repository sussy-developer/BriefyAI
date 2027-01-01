export const SCOPE_STATUSES = ["confirmed", "unclear", "missing"] as const;
export type ScopeStatus = (typeof SCOPE_STATUSES)[number];

export const PROJECT_ARCHETYPES = [
  "website",
  "ecommerce",
  "app",
  "redesign",
] as const;
export type ProjectArchetype = (typeof PROJECT_ARCHETYPES)[number];

export const OUTREACH_TONES = ["whatsapp", "email", "formal"] as const;
export type OutreachTone = (typeof OUTREACH_TONES)[number];

export const EXPORT_FORMATS = ["markdown", "plain_text"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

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
  evidence: TextSpan | null;
  risk_reason: string | null;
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

export interface AnalyzeResponse {
  project_id: string;
  raw_text: string;
  archetype: ProjectArchetype;
  brief: BriefDocument;
  decision_debt: DecisionDebtSummary;
  questions: BlockerQuestion[];
  outreach_by_tone: Record<OutreachTone, string>;
}

export interface ProjectSummary {
  id: string;
  name: string | null;
  client_name: string | null;
  archetype: ProjectArchetype;
  decision_debt_score: number;
  created_at: string;
}

export interface AnalyzeRequest {
  raw_text: string;
  project_name?: string | null;
  client_name?: string | null;
  archetype_override?: ProjectArchetype | null;
  voice_note_mode?: boolean;
  hinglish_pack_enabled?: boolean;
}

export interface ItemUpdateRequest {
  status?: ScopeStatus | null;
  summary?: string | null;
}

export interface BriefUpdateRequest {
  title?: string | null;
  summary?: string | null;
  deliverables?: string[] | null;
}

export interface ExportRequest {
  format?: ExportFormat;
  tone?: OutreachTone;
}

export interface ExportResponse {
  project_id: string;
  format: ExportFormat;
  tone: OutreachTone;
  filename: string;
  content: string;
}

export interface AudioTranscriptionResponse {
  transcript: string;
  duration_seconds: number;
  detected_language: string | null;
  filename: string | null;
  model: string;
}

export interface HealthResponse {
  status: string;
  app?: string;
  environment?: string;
}
