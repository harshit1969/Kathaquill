"""Private, append-only archive; no dependency on Amazon after import."""
import hashlib
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def root():
    path = Path(os.environ.get("MARGINS_DATA_DIR", "~/.local/share/kathaquill-margins")).expanduser()
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    return path


def connect(path=None):
    conn = sqlite3.connect(path or root() / "archive.sqlite3", timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS entries (
            id TEXT PRIMARY KEY, asin TEXT NOT NULL, title TEXT NOT NULL,
            author TEXT NOT NULL, location TEXT NOT NULL, highlight TEXT NOT NULL,
            note TEXT NOT NULL, color TEXT NOT NULL, first_seen TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS by_book ON entries(asin);
        CREATE TABLE IF NOT EXISTS sync_status (
            key TEXT PRIMARY KEY, value TEXT NOT NULL
        );
    """)
    return conn


def retain(conn, book, items):
    """Import without deleting missing records. Repeating a sync is idempotent."""
    changes = 0
    stamp = now()
    with conn:
        for row in items:
            quote, note = row.get("highlight", "").strip(), row.get("note", "").strip()
            if not quote and not note:
                continue
            location = row.get("location", "").strip()
            source_id = row.get("source_id", "").strip()
            # Prefer stable annotation IDs; otherwise distinguish different highlights at one location.
            key = source_id or json.dumps([location, quote or note], ensure_ascii=False)
            id_ = hashlib.sha256((book["asin"] + "\x00" + key).encode()).hexdigest()
            values = (id_, book["asin"], book["title"], book.get("author", ""), location,
                      quote, note, row.get("color", ""), stamp, stamp)
            cursor = conn.execute("""
                INSERT INTO entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET title=excluded.title, author=excluded.author,
                    location=excluded.location, highlight=CASE WHEN excluded.highlight='' THEN entries.highlight ELSE excluded.highlight END,
                    note=CASE WHEN excluded.note='' THEN entries.note ELSE excluded.note END,
                    color=excluded.color, updated_at=excluded.updated_at
                WHERE entries.title<>excluded.title OR entries.author<>excluded.author
                    OR entries.location<>excluded.location OR (excluded.highlight<>'' AND entries.highlight<>excluded.highlight)
                    OR (excluded.note<>'' AND entries.note<>excluded.note) OR entries.color<>excluded.color
            """, values)
            changes += cursor.rowcount
    return changes


def set_status(conn, **kwargs):
    with conn:
        conn.executemany("INSERT INTO sync_status VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                         [(k, json.dumps(v, ensure_ascii=False)) for k, v in kwargs.items()])


def snapshot(conn):
    rows = [dict(row) for row in conn.execute("SELECT * FROM entries ORDER BY first_seen DESC, asin, location, id")]
    status = {row["key"]: json.loads(row["value"]) for row in conn.execute("SELECT * FROM sync_status")}
    return {"entries": rows, "status": status}
