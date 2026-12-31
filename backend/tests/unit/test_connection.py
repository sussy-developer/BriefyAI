import sqlite3

import pytest

from app.db.connection import get_connection, init_db


def test_init_db_creates_database(tmp_path):
    db_path = tmp_path / "nested" / "briefready.db"

    init_db(db_path)

    assert db_path.exists()

    with sqlite3.connect(db_path) as conn:
        tables = conn.execute(
            """
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            """
        ).fetchall()

    assert len(tables) == 6


def test_connection_commits_successful_operation(tmp_path):
    db_path = tmp_path / "test.db"
    init_db(db_path)

    with get_connection(db_path) as conn:
        conn.execute("CREATE TABLE test_data (value TEXT)")
        conn.execute("INSERT INTO test_data VALUES (?)", ("hello",))

    with sqlite3.connect(db_path) as conn:
        result = conn.execute("SELECT value FROM test_data").fetchone()

    assert result[0] == "hello"


def test_connection_rolls_back_failed_operation(tmp_path):
    db_path = tmp_path / "test.db"
    init_db(db_path)

    # Create the table before starting the transaction.
    with sqlite3.connect(db_path) as conn:
        conn.execute("CREATE TABLE rollback_test (value TEXT)")

    with pytest.raises(RuntimeError), get_connection(db_path) as conn:
        conn.execute(
            "INSERT INTO rollback_test VALUES (?)",
            ("temporary",),
        )
        raise RuntimeError("Simulated failure")

    with sqlite3.connect(db_path) as conn:
        result = conn.execute("SELECT COUNT(*) FROM rollback_test").fetchone()

    assert result[0] == 0


def test_foreign_keys_are_enabled(tmp_path):
    db_path = tmp_path / "test.db"
    init_db(db_path)

    with get_connection(db_path) as conn:
        result = conn.execute("PRAGMA foreign_keys").fetchone()

    assert result[0] == 1
