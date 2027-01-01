<div align="center">

<a href="https://github.com/sussy-developer/BriefyAI">
  <img src="docs/readme-hero.svg" alt="BriefReady — Local-First Scope Audit Studio" width="100%" />
</a>

<br />
<br />

<p>
  <img src="https://img.shields.io/badge/FastAPI-0.115+-6E56CF?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_19-Vite_+_TS-4C8BF5?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/spaCy_+_RapidFuzz-Deterministic-141418?style=for-the-badge&logo=spacy&logoColor=white" alt="spaCy" />
  <img src="https://img.shields.io/badge/faster--whisper-Local_STT-10B981?style=for-the-badge&logo=openai&logoColor=white" alt="faster-whisper" />
  <img src="https://img.shields.io/badge/Tests-231_Passing-059669?style=for-the-badge" alt="231 Tests Passing" />
  <img src="https://img.shields.io/badge/Benchmark-10%2F10_Clean-F29D79?style=for-the-badge&labelColor=141418" alt="10/10 Benchmark" />
</p>

<h3>
  <strong>No Login. No API Tax. Zero Hallucinations.</strong>
  <strong>Link : </strong> <a href="https://briefy-ai-nine.vercel.app/">https://briefy-ai-nine.vercel.app//</a>
</h3>

<p>
  <strong>BriefReady</strong> is a local-first, deterministic scope-audit studio built for freelancers and independent teams.<br />
  Drop in chaotic WhatsApp threads, client emails, or Hinglish/English voice notes—and walk out with <strong>verbatim-anchored engineering briefs</strong>, <strong>TBC-guarded deliverables</strong>, and <strong>ready-to-send clarification outreach</strong> in milliseconds.
</p>

<p>
  <a href="#-quick-start"><strong>Quick Start</strong></a> ·
  <a href="#-the-deterministic-engine"><strong>Engine Pipeline</strong></a> ·
  <a href="#-decision-debt-formula"><strong>Decision Debt</strong></a> ·
  <a href="#-deploy-render--vercel"><strong>Deploy Live</strong></a> ·
  <a href="#-api-reference"><strong>API Docs</strong></a>
</p>

</div>

---

## ✨ Why BriefReady Hits Different

Most AI tools read a messy client chat and cheerfully **invent** requirements the client never agreed to. **BriefReady does the exact opposite**—every claim must prove itself against the original text or get blocked.

| 🛡️ Guarantee | ⚡ What It Actually Does |
| :--- | :--- |
| **Quote-or-Block Verification Gate** | Every `confirmed` or `unclear` finding must anchor to a **verbatim substring** and exact `[start, end)` character offset in the immutable client message (via exact indexing + strictly guarded RapidFuzz alignment). Unanchored candidates are **blocked** and downgraded to `missing`. |
| **Zero Silent Assumptions** | Negated phrases (`"no animations"`, `"without login"`) become **explicit exclusions** instead of disappearing or turning into scope. Hedged phrases (`"maybe later"`, `"may not be needed"`) are flagged `unclear`. |
| **Cross-Turn Conflict Radar** | Contradictions across messages (e.g., `"no animations"` vs. `"add smooth animations"`, clashing page counts, budgets, or launch dates) flag **both sides** as `unclear` + `is_conflict=True`—never picking a winner behind your back. |
| **4 Smart Domain Playbooks** | Auto-detects `website`, `ecommerce`, `app`, or `redesign` (with manual override) and audits omitted real-world traps: payment gateway, GST/tax, iOS vs. Android, live backup, and definition of done. |
| **100% Local Voice + Text Stack** | Powered by FastAPI, spaCy (`en_core_web_sm`), RapidFuzz, FFmpeg + `faster-whisper` (any-format audio/video uploads + live browser mic recording), and SQLite—**zero external LLM API keys required**. |

---

## ⚙️ The Deterministic Engine

<div align="center">
  <img src="docs/readme-pipeline.svg" alt="BriefReady 4-Stage Deterministic Pipeline" width="100%" />
</div>

<details>
<summary><strong>🔍 Peek inside the full 9-stage execution flow</strong></summary>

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

</details>

---

## 📊 Decision Debt Formula

Decision Debt is a transparent `0–100` scope risk score (`0` = ready to quote, `100` = maximum unresolved risk; Studio Health = `100 - score`):

| Signal | Weight | Notes |
| :--- | :---: | :--- |
| **Conflict (`is_conflict=True`)** | `+12 pts` | Counts as a blocker |
| **Critical missing decision** | `+10 pts` | `timeline`, `budget`, `deliverable`, `responsibility`, `approval`, or core playbook traps *(blocker)* |
| **Non-conflict `unclear` / ambiguous item** | `+6 pts` | Hedged or half-stated scope |
| **Secondary missing domain detail** | `+4 pts` | Important polish/ops gaps |
| **Confirmed requirement or exclusion** | `0 pts` | Grounded and ready to build |

> Totals up to `80` are exact linear sums. Totals above `80` compress smoothly into `81..100` via `80 + round(20 * excess / (excess + 40))` so resolving blockers on high-risk threads gives an instant, visible score drop.

---

## 🚀 Quick Start

### 1️⃣ Start the Backend (FastAPI + SQLite + Whisper)

```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python -m spacy download en_core_web_sm
./.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2️⃣ Start the Frontend (React 19 + Vite + Tailwind v4)

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open **`http://127.0.0.1:5173`** — the studio header status pill turns green (**`API Online`**) as soon as FastAPI responds!

### 3️⃣ Seed or Reset the Demo Database *(Optional)*

```bash
cd backend
./.venv/bin/python scripts/reset_demo_db.py --seed   # Populate 5 realistic demo briefs across all 4 archetypes
./.venv/bin/python scripts/reset_demo_db.py --empty  # Start with a fresh empty SQLite database
```

---

## 🌐 Deploy Live (Render + Vercel)

Ship the full stack to production in minutes—zero infrastructure headaches:

1. **Backend on Render** (configured via [`render.yaml`](render.yaml) & [`backend/Dockerfile`](backend/Dockerfile)):
   - In Render, click **New → Blueprint** and connect this repository.
   - Render builds the Docker image with `ffmpeg`, `en_core_web_sm`, the `tiny` Whisper model, and the 5 seeded demo briefs pre-baked—plus `GZipMiddleware`, spaCy warm-up at boot, and `/api/health` probing.
   - `CORS_ORIGIN_REGEX=^https://.*\.vercel\.app$` automatically allows Vercel preview & production domains. *(Add `CORS_ORIGINS` if you attach a custom domain, or uncomment `disk:` in `render.yaml` on Starter+ for persistent `/var/data/briefready.db`.)*
2. **Frontend on Vercel** (configured via [`frontend/vercel.json`](frontend/vercel.json)):
   - Import the repository in Vercel and set **Root Directory** to `frontend`.
   - Set **`VITE_API_BASE_URL`** to `https://<your-render-service>.onrender.com` and click **Deploy**.

---

## 🔌 API Reference

| Method | Endpoint | What It Does |
| :---: | :--- | :--- |
| `GET` | `/api/health` | Backend liveness probe |
| `GET` | `/api/projects` | List saved projects from SQLite |
| `POST` | `/api/projects/analyze` | Run full deterministic Quote-or-Block pipeline & persist |
| `POST` | `/api/projects/transcribe` | Decode any audio/video upload via FFmpeg & transcribe locally via Whisper |
| `POST` | `/api/projects/analyze-audio` | One-step transcribe + `voice_note_mode=true` pipeline & persist |
| `GET` | `/api/projects/{project_id}` | Fetch saved brief, findings, Decision Debt, and outreach drafts |
| `PATCH` | `/api/projects/{project_id}/items/{item_id}` | Human override for finding status/summary + live debt rescore |
| `PATCH` | `/api/projects/{project_id}/brief` | Save manual edits to brief title and deliverables checklist |
| `POST` | `/api/projects/{project_id}/export` | Export saved brief + outreach in `markdown` or `plain_text` |

---

## 🧪 Verification & Benchmark Scorecard

```bash
# Backend lint, benchmark regression & full test suite (231 tests)
cd backend
./.venv/bin/ruff check app tests scripts
./.venv/bin/pytest -v
./.venv/bin/python scripts/run_benchmark.py

# Frontend typecheck & production bundle
cd ../frontend
npm run typecheck
npm run build
```

| Benchmark Metric (10 Curated Cases) | Result |
| :--- | :---: |
| **Cases Passed** | `10 / 10` |
| **Verbatim Quote Grounding** | `56 / 56` |
| **Zero-Hallucination Missing Clean** | `10 / 10` |
| **Archetype / Conflict / Exclusion Accuracy** | `10 / 10` |
| **Run-to-Run Determinism** | `10 / 10` |
| **Warm Engine Latency** | `8.1 ms` mean (`8.12 ms` p50 · `13.01 ms` p95) |

---

## 🗂️ Project Architecture

```text
BriefyAI/
├── backend/
│   ├── app/
│   │   ├── api/           # FastAPI routes (health, projects, brief, audio upload)
│   │   ├── core/          # Pydantic settings & CORS configuration
│   │   ├── db/            # SQLite schema, connection pragmas & repository
│   │   └── engine/        # Cleaning, Whisper STT, spaCy NLP, Quote-or-Block, Risk & Brief builder
│   ├── scripts/           # Benchmark runner & demo DB seeder
│   ├── tests/             # 231 unit & integration tests
│   └── Dockerfile         # Render-ready image (FFmpeg + spaCy + Whisper tiny + seeded DB)
├── frontend/
│   ├── fonts/             # BPdotsSquare dot-matrix display font
│   ├── src/
│   │   ├── components/    # Studio Header, Sidebar, HealthRing, CustomCursor, DotArrowButton
│   │   ├── features/      # LandingPage, RequestInputPanel, ScopeFindingsPanel, BriefEditor, Outreach
│   │   └── lib/           # API client with automatic preconnect & GSAP motion helpers
│   └── vercel.json        # SPA rewrite configuration
├── docs/                  # Custom studio-styled README SVG hero & pipeline graphics
└── render.yaml            # One-click Render Blueprint
```

<div align="center">
  <br />
  <sub>See <a href="DISCLOSURES.md">DISCLOSURES.md</a> for open-source library and AI-assistance disclosures.</sub>
</div>
