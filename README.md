# BriefReady

**BriefReady** is a local-first, deterministic scope-scoping workspace for freelancers and small studios. It turns messy client messages (WhatsApp threads, emails, and run-on voice-note transcripts) into quote-verified project briefs, TBC-guarded deliverables checklists, and prioritized client clarification questions—without inventing unstated requirements.

## Core Guarantees
- **Quote-or-Block Verification Gate:** Every `confirmed` or `unclear` finding must anchor to a verbatim substring and exact `[start, end)` character offset in the immutable original request (verified via exact indexing and strictly guarded RapidFuzz alignment). Unanchored candidates are blocked and downgraded to `missing`.
- **No Silent Assumptions:** Negated clauses (`"no animations"`, `"without login"`) are tagged as explicit exclusions rather than dropped or turned into deliverables; hedged wording (`"maybe later"`, `"may not be needed"`) is flagged `unclear`.
- **Cross-Turn Conflict Detection:** Contradictions across messages (e.g., `"no animations"` vs. `"add smooth animations"`, conflicting page counts, dates, or budgets) flag both sides as `unclear` + `is_conflict=True` without picking a winner automatically.
- **Smart Domain Playbooks:** Automatically infers `website`, `ecommerce`, `app`, or `redesign` (with manual override) and audits omitted domain traps (payment gateway, GST/tax, iOS vs. Android, live backup, definition of done, etc.).
- **Local & Private:** Runs 100% locally with FastAPI, spaCy (`en_core_web_sm`), RapidFuzz, FFmpeg + `faster-whisper` (any-format audio/video transcription & browser mic recording), and SQLite—no external LLM API keys required.

## Deterministic Engine Pipeline
```text
raw_text (or audio/mic upload → FFmpeg 16kHz wav → faster-whisper STT)
  → clean_thread (+ optional segment_voice_transcript)
  → extract_candidates (spaCy) + detect_informal_shorthand (core + Hinglish/Benglish)
  → filter_negations_and_hedges (spaCy dependency + clause scoping)
  → verify_candidates (3-tier Quote-or-Block Gate)
  → detect_archetype + audit_missing_decisions (4 domain playbooks)
  → detect_conflicts
  → score_decision_debt + build_outreach_questions (WhatsApp / Email / Formal)
  → build_brief (TBC-guarded BriefDocument & deliverables checklist)
```

## Transparent Decision Debt Formula

Decision Debt is a heuristic `0–100` risk score (`0` = ready to quote, `100` = maximum unresolved risk; UI Health = `100 - score`):

* **Conflict (`is_conflict=True`):** `+12` pts *(counts as blocker)*
* **Critical missing decision** (`timeline`, `budget`, `deliverable`, `responsibility`, `approval`, or core domain blocker traps): `+10` pts *(counts as blocker)*
* **Non-conflict unclear/ambiguous item:** `+6` pts
* **Secondary missing domain detail:** `+4` pts
* **Confirmed requirement or confirmed exclusion:** `0` pts
* Totals up to `80` are exact linear sums; totals above `80` compress smoothly into `81..100` via `80 + round(20 * excess / (excess + 40))` so resolving blockers on high-debt requests produces an immediate score drop.

## Project Structure

* `backend/` — FastAPI app, SQLite persistence (`app/db/`), Pydantic v2 contracts (`app/schemas/`), deterministic NLP/verification & local Whisper audio engine (`app/engine/`), benchmark and demo-DB scripts (`scripts/run_benchmark.py`, `scripts/reset_demo_db.py`), and 228 unit/integration tests (`tests/`).
* `frontend/` — React + TypeScript + Vite + Tailwind CSS workspace (`src/features/`, `src/lib/briefApi.ts`, `src/types/api.ts`) proxying `/api` to `http://127.0.0.1:8000`.

## Quick Start

### 1. Backend (FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python -m spacy download en_core_web_sm
./.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173`. The header status pill will turn **Local API Online · Private**.

## Deployment (Render + Vercel)

1. **Backend on Render** (uses [`render.yaml`](render.yaml) and [`backend/Dockerfile`](backend/Dockerfile)):
   - In Render, click **New → Blueprint** and connect this repository.
   - Render builds the Docker image with `ffmpeg`, `en_core_web_sm`, and the `tiny` Whisper model pre-baked (sized for Render's 512 MB free tier), auto-seeds the 5 demo briefs if SQLite doesn't exist yet, and checks `/api/health`.
   - Set `CORS_ORIGINS` (comma-separated or JSON array) if you attach a custom frontend domain; `CORS_ORIGIN_REGEX=^https://.*\.vercel\.app$` already allows Vercel preview & production domains.
   - *(Optional, Starter plan+)* Uncomment the `disk:` block in `render.yaml` and set `SQLITE_DB_PATH=/var/data/briefready.db` to persist SQLite across redeploys.

2. **Frontend on Vercel** (uses [`frontend/vercel.json`](frontend/vercel.json)):
   - In Vercel, import the repository and set **Root Directory** to `frontend`.
   - Add environment variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com` and deploy.

### 3. Reset or Seed Demo Database (Optional)
```bash
cd backend
./.venv/bin/python scripts/reset_demo_db.py --seed   # Pre-populate 5 demo briefs (all 4 archetypes)
./.venv/bin/python scripts/reset_demo_db.py --empty  # Start with a clean empty SQLite database
```

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend liveness check |
| `GET` | `/api/projects` | List saved projects from SQLite |
| `POST` | `/api/projects/analyze` | Run full deterministic Quote-or-Block pipeline & persist |
| `POST` | `/api/projects/transcribe` | Transcode any audio/video upload via FFmpeg & transcribe locally via Whisper |
| `POST` | `/api/projects/analyze-audio` | One-step transcribe + `voice_note_mode=true` pipeline & persist |
| `GET` | `/api/projects/{project_id}` | Fetch saved project brief, findings, debt, and outreach |
| `PATCH` | `/api/projects/{project_id}/items/{item_id}` | Human override for finding status/summary + live debt rescore |
| `PATCH` | `/api/projects/{project_id}/brief` | Save manual edits to brief title and deliverables checklist |
| `POST` | `/api/projects/{project_id}/export` | Render saved brief + outreach in `markdown` or `plain_text` |

## Verification & Benchmark Commands

```bash
# Backend lint, benchmark regression & tests (228 tests)
cd backend
./.venv/bin/ruff check app tests scripts
./.venv/bin/pytest -v
./.venv/bin/python scripts/run_benchmark.py

# Frontend typecheck & production build
cd ../frontend
npm run typecheck
npm run build
```

## Deterministic Benchmark Results (10 Curated Cases)

- **Cases Passed:** `10/10`
- **Verbatim Quote Grounding:** `56/56` (Quote-or-Block Gate)
- **Zero-Hallucination Missing Clean:** `10/10`
- **Archetype / Conflict / Exclusion Accuracy:** `10/10`
- **Run-to-Run Determinism:** `10/10`
- **Latency:** `203.41 ms` spaCy cold load; `8.1 ms` mean warm (`8.12 ms` p50, `13.01 ms` p95/max)

See `DISCLOSURES.md` for open-source library and AI-assistance disclosures.
