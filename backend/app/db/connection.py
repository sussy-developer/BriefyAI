import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app.core.config import get_settings

SCHEMA_FILE = Path(__file__).with_name("schema.sql")


def init_db(db_path: Path | None = None) -> None:
    """Initialize SQLite schema if not already created."""
    target = db_path or get_settings().sqlite_db_path
    schema_sql = SCHEMA_FILE.read_text(encoding="utf-8")
    with sqlite3.connect(target) as conn:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.executescript(schema_sql)


@contextmanager
def get_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Yield a parameterized-query SQLite connection."""
    target = db_path or get_settings().sqlite_db_path
    conn = sqlite3.connect(target)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
