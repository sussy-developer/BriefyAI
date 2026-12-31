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

export interface ScopeConflict {
  id: string;
  title: string;
  detail: string;
  spanA?: SourceSpan;
  spanB?: SourceSpan;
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

export interface DeliverableItem {
  id: string;
  text: string;
  owner: "Client" | "Studio" | "TBC";
  done: boolean;
}

export interface BriefDraft {
  projectTitle: string;
  archetype: DomainArchetype;
  summary: string;
  budget: string;
  timeline: string;
  hostingOwner: string;
  deliverables: DeliverableItem[];
}

export interface AnalyzeResponse {
  projectId: string;
  rawText: string;
  cleanedText: string;
  archetype: DomainArchetype;
  decisionDebtScore: number;
  unanchoredRate: number;
  findings: ScopeFinding[];
  conflicts: ScopeConflict[];
  brief: BriefDraft;
  blockerQuestions: BlockerQuestion[];
}