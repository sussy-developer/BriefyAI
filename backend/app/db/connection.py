import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app.core.config import get_settings

SCHEMA_FILE = Path(__file__).with_name("schema.sql")


def init_db(db_path: Path | None = None) -> None:
    """Initialize SQLite schema if not already created."""
    target = db_path or get_settings().sqlite_db_path

    # Ensure the database directory exists.
    target.parent.mkdir(parents=True, exist_ok=True)

    schema_sql = SCHEMA_FILE.read_text(encoding="utf-8")

    with sqlite3.connect(target) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.executescript(schema_sql)


@contextmanager
def get_connection(
    db_path: Path | None = None,
) -> Iterator[sqlite3.Connection]:
    """Yield a SQLite connection with transaction management."""
    target = db_path or get_settings().sqlite_db_path

    target.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(target)
    conn.row_factory = sqlite3.Row

    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.execute("PRAGMA temp_store = MEMORY")

    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
