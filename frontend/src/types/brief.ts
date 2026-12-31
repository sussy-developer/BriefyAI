export type FindingStatus = "Confirmed" | "Unclear" | "Not specified";

export type DomainArchetype =
  | "E-commerce Playbook"
  | "Website / Landing"
  | "Web / Mobile App"
  | "Redesign / Bug Fix";

export type InputMode = "WhatsApp Thread" | "Voice Note" | "Raw Text";

export type OutreachTone = "WhatsApp" | "Email" | "Formal";

export interface SourceSpan {
  start: number;
  end: number;
  quote: string;
  sender?: string;
  timestamp?: string;
}

export interface ParsedMessage {
  id: string;
  sender: string;
  timestamp: string;
  text: string;
}

export interface ScopeConflict {
  id: string;
  title: string;
  earlierTime: string;
  earlierQuote: string;
  laterTime: string;
  laterQuote: string;
  clarification: string;
  spanA?: SourceSpan;
}

export interface ScopeFinding {
  id: string;
  category: string;
  title: string;
  status: FindingStatus;
  severity: "High" | "Medium" | "Low";
  note: string;
  span?: SourceSpan;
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

export interface ProjectWorkspaceData {
  id: string;
  name: string;
  archetype: DomainArchetype;
  updatedAt: string;
  rawText: string;
  inputMode: InputMode;
  cleanBoilerplate: boolean;
  voiceAudioName?: string;
  messages: ParsedMessage[];
  flaggedShorthand: string[];
  decisionHealth: number | null;
  findings: ScopeFinding[];
  conflicts: ScopeConflict[];
  brief: BriefDraft | null;
  blockerQuestions: BlockerQuestion[];
}

export interface AnalyzeResponse {
  projectId: string;
  projectName: string;
  rawText: string;
  cleanedText: string;
  messages: ParsedMessage[];
  flaggedShorthand: string[];
  archetype: DomainArchetype;
  decisionHealth: number;
  findings: ScopeFinding[];
  conflicts: ScopeConflict[];
  brief: BriefDraft;
  blockerQuestions: BlockerQuestion[];
}