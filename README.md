# BriefReady — Zero-Hallucination Scope Safety & Brief Engine

Turns chaotic WhatsApp threads, client emails, and voice-note transcripts into verified, editable project briefs — without ever silently inventing missing requirements.

## Project Architecture (Modular Monorepo)

```text
brief/
├── backend/                     # FastAPI + Python Intelligence Engine + SQLite
│   ├── app/
│   │   ├── main.py              # FastAPI app factory, CORS, SQLite lifespan init
│   │   ├── core/                # Config (Pydantic Settings) & domain exceptions
│   │   ├── schemas/             # Shared Pydantic v2 contracts (requests, responses, spans)
│   │   ├── db/                  # SQLite connection, schema.sql, repository interface
│   │   ├── api/                 # Dependencies & REST routes (/health, /projects, /brief)
│   │   └── engine/              # Modular Python NLP & verification pipeline
│   │       ├── cleaning/        # Track 1 (Rajarshi): thread_cleaner.py, voice_segmenter.py
│   │       ├── extraction/      # Track 1 (Rajarshi): nlp_pipeline.py, shorthand_pack.py
│   │       ├── verification/    # Track 2 (Parnavo): quote_gate.py, negation_filter.py
│   │       ├── playbooks/       # Track 2 (Parnavo): archetypes.py
│   │       ├── risk/            # Track 2 (Parnavo): conflict_detector.py, decision_debt.py
│   │       ├── generation/      # Track 2/3: brief_builder.py, outreach_builder.py
│   │       └── pipeline.py      # Top-level BriefPipeline orchestrator
│   └── tests/                   # unit/, integration/, benchmarks/
└── frontend/                    # React + Vite + TypeScript + Tailwind + shadcn/ui + Lucide
    └── src/
        ├── types/               # TS contracts mirroring backend/app/schemas/
        ├── lib/                 # cn() utility & FastAPI HTTP client
        ├── components/          # Shared UI primitives (ui/) & Header (layout/)
        └── features/            # Feature slices: ingest/, evidence/, findings/, brief/
```

## Team Track Ownership

| Track | Member | Primary Modules |
|---|---|---|
| **Track 1 — Extraction & NLP** | **Rajarshi** | `backend/app/engine/cleaning/`, `backend/app/engine/extraction/`, `backend/tests/benchmarks/` |
| **Track 2 — Verification & Risk** | **Parnavo Goswami** | `backend/app/engine/verification/`, `playbooks/`, `risk/`, `generation/`, `schemas/` |
| **Track 3 — UI, API & Deploy** | **Moulick** | `backend/app/api/`, `backend/app/db/`, `frontend/src/` |

## Quick Environment Setup & Verification

### 1. Backend (Python 3.12 + FastAPI)
```bash
cd backend
./.venv/bin/uvicorn app.main:app --reload --port 8000
# Tests & lint:
./.venv/bin/pytest -v
./.venv/bin/ruff check app tests
```

### 2. Frontend (React + Vite + Tailwind)
```bash
cd frontend
npm run dev
# Build & typecheck:
npm run typecheck && npm run build
```
