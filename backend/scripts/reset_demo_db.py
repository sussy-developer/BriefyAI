"""Reset and optionally seed the local BriefReady SQLite database for demos.

Usage:
    cd backend
    ./.venv/bin/python scripts/reset_demo_db.py --seed
    ./.venv/bin/python scripts/reset_demo_db.py --empty
"""

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import get_settings
from app.db.connection import init_db
from app.db.repository import ProjectRepository
from app.engine.pipeline import BriefPipeline
from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse

DEMO_REQUESTS: tuple[AnalyzeRequest, ...] = (
    AnalyzeRequest(
        project_name="Rohan T-Shirt Store",
        raw_text=(
            "[11:18, 29/12] Rohan: hi bro\n"
            "[11:18, 29/12] Rohan: amar t-shirt brand er jonno ekta modern "
            "online store lagbe, no animations.\n"
            "[11:19, 29/12] Rohan: Home, Shop, Contact page thakbe r cart "
            "option chai. Actually, add smooth animations to every section.\n"
            "[11:20, 29/12] Rohan: urgent hai plz asap baniye dao, "
            "budget tight ache."
        ),
        voice_note_mode=False,
        hinglish_pack_enabled=True,
    ),
    AnalyzeRequest(
        project_name="Booking App Voice Note",
        raw_text=(
            "hi we need a mobile booking app with booking calendar and push "
            "notifications also maybe add dark mode later actually wait no "
            "we do not need a blog and launch before next Friday"
        ),
        voice_note_mode=True,
        hinglish_pack_enabled=True,
    ),
    AnalyzeRequest(
        project_name="Checkout Fix & Redesign",
        raw_text=(
            "We need a redesign of our existing website and bug fixes for the "
            "contact form. Just a small tweak — should only take a couple "
            "hours. Make it user-friendly and SEO-ready. Launch by EOD."
        ),
        voice_note_mode=False,
        hinglish_pack_enabled=True,
    ),
    AnalyzeRequest(
        project_name="Modern Website Inquiry",
        raw_text="Build a modern website quickly.",
        voice_note_mode=False,
        hinglish_pack_enabled=True,
    ),
    AnalyzeRequest(
        project_name="Complete Store Spec",
        raw_text=(
            "Build an ecommerce website with Razorpay checkout, GST invoicing, "
            "shipping zones, 15 products, and return flow. "
            "Budget is ₹50,000, launch on 2027-02-01. "
            "We already have the logo. My co-founder needs to sign off."
        ),
        voice_note_mode=False,
        hinglish_pack_enabled=True,
    ),
)


def resolve_default_db_path() -> Path:
    configured = get_settings().sqlite_db_path
    if configured.is_absolute():
        return configured
    return BACKEND_ROOT / configured


def reset_database(
    db_path: Path,
    *,
    seed: bool = True,
) -> list[AnalyzeResponse]:
    """Delete any existing SQLite DB, re-initialize schema, and optionally seed."""
    for candidate in (
        db_path,
        Path(f"{db_path}-wal"),
        Path(f"{db_path}-shm"),
    ):
        if candidate.exists():
            candidate.unlink()

    init_db(db_path)

    if not seed:
        return []

    pipeline = BriefPipeline()
    repo = ProjectRepository(db_path=db_path)
    seeded: list[AnalyzeResponse] = []
    for request in DEMO_REQUESTS:
        result = pipeline.analyze(request)
        repo.save_analysis(result)
        seeded.append(result)
    return seeded


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Reset and optionally seed the BriefReady SQLite database."
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--seed",
        action="store_true",
        help="Reset and populate 5 demo projects across all 4 archetypes (default).",
    )
    mode.add_argument(
        "--empty",
        action="store_true",
        help="Reset to a clean, empty SQLite database.",
    )
    parser.add_argument(
        "--db-path",
        type=Path,
        default=None,
        help="Optional override path for the SQLite database file.",
    )
    args = parser.parse_args()

    target_db = args.db_path or resolve_default_db_path()
    should_seed = not args.empty
    seeded = reset_database(target_db, seed=should_seed)

    if not should_seed:
        print(f"Reset complete (empty): {target_db}")
        return 0

    print(f"Reset & seeded {len(seeded)} demo briefs in {target_db}:")
    for item in seeded:
        print(
            f"  - {item.brief.title} "
            f"[{item.archetype.value}] | "
            f"debt={item.decision_debt.score}/100 | "
            f"blockers={item.decision_debt.blocker_count}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
