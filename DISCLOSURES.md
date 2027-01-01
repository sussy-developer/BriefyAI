# Submission Integrity & Tool Disclosures

In accordance with event General Rules (Rules 5, 6, and 7), this file documents open-source frameworks, project scaffolding templates, and AI assistance used for **BriefReady**.

## 1. Open-Source Libraries & Frameworks
- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Lucide React, `clsx`, `tailwind-merge`, `class-variance-authority` (shadcn/ui conventions).
- **Backend & Intelligence:** Python 3.12, FastAPI, Uvicorn, Pydantic v2, pydantic-settings, spaCy (`en_core_web_sm`), RapidFuzz, faster-whisper (`base`), FFmpeg, python-multipart, SQLite (`sqlite3`), pytest, httpx, Ruff.

## 2. Scaffolding / Boilerplate Disclosure
- Initial repository directory scaffolding, Pydantic schema contracts, SQLite schema boilerplate, FastAPI health endpoint, and minimal React shell templates were generated prior to/during environment setup to establish clean modular boundaries across the 3 team tracks.
- Core product logic (`engine/` modules, SQLite persistence implementation, UI feature logic, and benchmark evaluations) is developed within the official build window.

## 3. AI Tool Usage
- AI coding assistance was used during planning, presentation preparation, modular environment scaffolding, iterative implementation review, and test authoring, with all logic verified through automated tests and local execution.
