export type FindingStatus = "Confirmed" | "Unclear" | "Missing - TBC";

export type DomainArchetype =
  | "Website / Landing"
  | "E-commerce Store"
  | "Web / Mobile App"
  | "Redesign / Bug Fix";

export type OutreachTone =
  | "WhatsApp Casual"
  | "Client Email"
  | "Agency Formal";

export interface SourceSpan {
  start: number;
  end: number;
  quote: string;
  sender?: string;
  timestamp?: string;
}

export interface ScopeFinding {
  id: string;
  category: string;
  title: string;
  status: FindingStatus;
  severity: "High" | "Medium" | "Low";
  note: string;
  span?: SourceSpan;
  conflictWith?: string;
}

export interface BlockerQuestion {
  id: string;
  question: string;
  options: [string, string, string];
  selected?: string;
}

export interface BriefDraft {
  projectTitle: string;
  archetype: DomainArchetype;
  summary: string;
  budget: string;
  timeline: string;
  deliverables: { id: string; text: string; done: boolean }[];
}

export interface AnalyzeResponse {
  projectId: string;
  rawText: string;
  cleanedText: string;
  archetype: DomainArchetype;
  decisionDebtScore: number;
  findings: ScopeFinding[];
  brief: BriefDraft;
  blockerQuestions: BlockerQuestion[];
}