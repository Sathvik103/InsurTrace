"""
Safe repeats for saves.

A browser that gives up waiting cannot know whether its save went through, so it
sends the same request_id again. Record IDs are derived from it, and the primary
key then allows only one copy, even when both attempts run at the same moment.
"""

import uuid
from typing import Any, Optional

from dependencies import supabase

_NAMESPACE = uuid.UUID("6f1b7c1e-2f0a-4d0e-9a53-5b0f6d3c8a10")


def record_id(profile_id: str, request_id: Optional[uuid.UUID], kind: str, content: str = "") -> str:
    """Same person, request and content: same ID. Without a request_id every save is new."""
    if request_id is None:
        return str(uuid.uuid4())
    return str(uuid.uuid5(_NAMESPACE, f"{profile_id}|{request_id}|{kind}|{content}"))


def find(table: str, row_id: str) -> Optional[dict]:
    rows = supabase.table(table).select("*").eq("id", row_id).execute().data
    return rows[0] if rows else None


def insert_once(table: str, row: dict[str, Any]) -> dict:
    """Inserts the row, or returns the one an earlier or simultaneous attempt already saved."""
    existing = find(table, row["id"])
    if existing:
        return existing
    try:
        return supabase.table(table).insert(row).execute().data[0]
    except Exception:
        existing = find(table, row["id"])
        if existing:
            return existing
        raise
