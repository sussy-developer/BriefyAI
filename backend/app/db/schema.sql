-- BriefReady SQLite Schema (MVP)
-- Tables: projects, messages, requirements, evidence_spans, open_decisions

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT,
    client_name TEXT,
    archetype TEXT NOT NULL,
    decision_debt_score INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    raw_text TEXT NOT NULL,
    sender TEXT,
    message_timestamp TEXT,
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS requirements (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('confirmed', 'unclear', 'missing')),
    risk_reason TEXT,
    is_conflict INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evidence_spans (
    id TEXT PRIMARY KEY,
    requirement_id TEXT NOT NULL,
    start_offset INTEGER NOT NULL,
    end_offset INTEGER NOT NULL,
    verbatim_quote TEXT NOT NULL,
    FOREIGN KEY (requirement_id) REFERENCES requirements (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS open_decisions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    prompt TEXT NOT NULL,
    options_json TEXT NOT NULL,
    priority INTEGER NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

-- Stores the generated brief and information
-- not covered by the normalized project tables.

CREATE TABLE IF NOT EXISTS brief_documents (
    project_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    deliverables_json TEXT NOT NULL DEFAULT '[]',
    blocker_count INTEGER NOT NULL DEFAULT 0 CHECK (blocker_count >= 0),
    top_risks_json TEXT NOT NULL DEFAULT '[]',
    outreach_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

-- Indexes for frequently queried relationships.

CREATE INDEX IF NOT EXISTS idx_messages_project
ON messages(project_id);

CREATE INDEX IF NOT EXISTS idx_requirements_project
ON requirements(project_id);

CREATE INDEX IF NOT EXISTS idx_evidence_requirement
ON evidence_spans(requirement_id);

CREATE INDEX IF NOT EXISTS idx_decisions_project
ON open_decisions(project_id);
