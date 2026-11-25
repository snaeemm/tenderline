"""SQLite persistence (stdlib sqlite3). One file; survives container restarts via a volume."""
from __future__ import annotations

import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parents[1] / "var"))
DB_PATH = DATA_DIR / "fleet_bid_review.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS tenders (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0,
  requirements_json TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, tender_id TEXT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('tender','bid')), filename TEXT NOT NULL, path TEXT NOT NULL,
  sha256 TEXT NOT NULL, status TEXT NOT NULL, error TEXT, extraction_json TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tender_id TEXT NOT NULL, document_id TEXT,
  field TEXT, action TEXT NOT NULL, old_value TEXT, new_value TEXT, reason TEXT,
  reviewer TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS briefs (
  tender_id TEXT PRIMARY KEY, summary_md TEXT, clarifications_json TEXT, facts_json TEXT,
  source TEXT, generated_at TEXT, updated_at TEXT);
"""


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def new_id() -> str:
    return uuid.uuid4().hex[:12]


def init() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as c:
        c.executescript(SCHEMA)


@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def row(r: sqlite3.Row | None) -> dict | None:
    if r is None:
        return None
    d = dict(r)
    for k in list(d):
        if k.endswith("_json") and d[k]:
            d[k[:-5]] = json.loads(d.pop(k))
        elif k.endswith("_json"):
            d[k[:-5]] = d.pop(k)
    return d


def audit(conn, tender_id, reviewer, action, document_id=None, field=None, old=None, new=None, reason=None):
    conn.execute("INSERT INTO audit_log (tender_id, document_id, field, action, old_value, new_value, reason, reviewer, at)"
                 " VALUES (?,?,?,?,?,?,?,?,?)",
                 (tender_id, document_id, field, action, None if old is None else str(old),
                  None if new is None else str(new), reason, reviewer, now()))
