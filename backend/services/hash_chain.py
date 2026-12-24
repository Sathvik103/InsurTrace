"""
Integrity log: an append-only hash chain in the application's own database.

Each entry stores a record's fingerprint plus the hash of the entry before it,
so editing or removing any earlier entry breaks every link after it. Postgres
triggers (migration 004) also reject updates and deletes.

This is not a blockchain: one operator keeps the whole log, so someone with full
control of the database could rebuild it. Giving owners their entry hash as a
receipt is what makes such a rebuild detectable. Results are tagged HASH_CHAIN
and are never presented as Hyperledger Fabric.
"""

import datetime
import hashlib
import json
import logging
from typing import Any, Dict, List, Optional

from services.fabric_adapter import FabricAdapter
from services.fabric_client import validate_ledger_args

logger = logging.getLogger(__name__)

TABLE = "integrity_log"
GENESIS = "0" * 64
PAGE = 1000
APPEND_ATTEMPTS = 5


def entry_hash(entry: Dict[str, Any]) -> str:
    body = [int(entry["seq"]), entry["vehicle_id"], entry["event_type"], entry["entity_id"],
            entry["data_hash"], entry["event_time"], entry["prev_hash"]]
    return hashlib.sha256(json.dumps(body, separators=(",", ":")).encode("utf-8")).hexdigest()


class HashChainAdapter(FabricAdapter):
    mode = "hash_chain"

    def __init__(self, db: Any = None):
        self._db = db

    @property
    def db(self) -> Any:
        if self._db is None:
            from dependencies import supabase  # imported late: dependencies loads config first

            self._db = supabase
        return self._db

    def _unavailable(self, exc: Exception) -> Dict[str, Any]:
        logger.warning("Integrity log unavailable: %s", exc)
        return {"success": False, "network_mode": "UNAVAILABLE",
                "error": f"The integrity log could not be reached ({type(exc).__name__})."}

    def _tail(self) -> Optional[Dict[str, Any]]:
        rows = self.db.table(TABLE).select("*").order("seq", desc=True).limit(1).execute().data
        return rows[0] if rows else None

    def _find(self, entity_id: str) -> Optional[Dict[str, Any]]:
        rows = self.db.table(TABLE).select("*").eq("entity_id", entity_id).order("seq").limit(1).execute().data
        return rows[0] if rows else None

    def _entries(self) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        while True:
            page = self.db.table(TABLE).select("*").order("seq").range(len(out), len(out) + PAGE - 1).execute().data or []
            out.extend(page)
            if len(page) < PAGE:
                return out

    def is_network_active(self) -> bool:
        try:
            self._tail()
            return True
        except Exception:
            return False

    def get_peer_health(self) -> Dict[str, Any]:
        try:
            tail = self._tail()
        except Exception as e:
            return {"mode": self.mode, "network_status": "UNAVAILABLE",
                    "detail": f"The integrity log table could not be read ({type(e).__name__}). Apply migration 004."}
        count = int(tail["seq"]) if tail else 0
        return {"mode": self.mode, "network_status": "CONNECTED",
                "detail": f"Append-only hash chain in the app database, {count} {'entry' if count == 1 else 'entries'}. "
                          "Kept by this app, not a shared blockchain."}

    def record_event(self, vehicle_id, event_type, entity_id, local_hash, timestamp=None):
        validate_ledger_args(vehicle_id, event_type, entity_id, local_hash)
        event_time = timestamp or datetime.datetime.now(datetime.timezone.utc).isoformat()
        error: Exception = RuntimeError("no attempt made")
        for _ in range(APPEND_ATTEMPTS):
            try:
                existing = self._find(entity_id)
                if existing:
                    if existing["data_hash"] != local_hash:
                        return {"success": False, "network_mode": "HASH_CHAIN",
                                "error": "This record is already in the log with a different fingerprint."}
                    return self._committed(existing)
                tail = self._tail()
                entry = {"seq": int(tail["seq"]) + 1 if tail else 1, "vehicle_id": vehicle_id,
                         "event_type": event_type, "entity_id": entity_id, "data_hash": local_hash,
                         "event_time": event_time, "prev_hash": tail["entry_hash"] if tail else GENESIS}
                entry["entry_hash"] = entry_hash(entry)
                self.db.table(TABLE).insert(entry).execute()
                return self._committed(entry)
            except Exception as e:
                error = e
                # 23505: another save took this position first. Read the new tail and try again.
                if getattr(e, "code", None) != "23505":
                    break
        return self._unavailable(error)

    @staticmethod
    def _committed(entry: Dict[str, Any]) -> Dict[str, Any]:
        return {"success": True, "network_mode": "HASH_CHAIN", "transaction_id": entry["entry_hash"],
                "timestamp": entry["event_time"]}

    def get_vehicle_history(self, vehicle_id):
        try:
            rows = self.db.table(TABLE).select("*").eq("vehicle_id", vehicle_id).order("seq").execute().data or []
        except Exception as e:
            return self._unavailable(e)
        return {"success": True, "network_mode": "HASH_CHAIN", "history": rows}

    def broken_at(self) -> Optional[int]:
        """Position of the first entry that no longer fits the chain, or None when it is intact."""
        prev = GENESIS
        for i, e in enumerate(self._entries(), start=1):
            if int(e["seq"]) != i or e["prev_hash"] != prev or entry_hash(e) != e["entry_hash"]:
                return i
            prev = e["entry_hash"]
        return None

    def verify_event(self, vehicle_id, timestamp, entity_id):
        validate_ledger_args(vehicle_id, entity_id)
        try:
            entry = self._find(entity_id)
            broken = self.broken_at()
        except Exception as e:
            return self._unavailable(e)
        if broken is not None:
            return {"success": False, "network_mode": "HASH_CHAIN", "chain_broken": True,
                    "error": f"The integrity log itself was altered at entry {broken}."}
        if not entry:
            return {"success": False, "network_mode": "HASH_CHAIN", "error": "This record is not in the integrity log."}
        return {"success": True, "network_mode": "HASH_CHAIN", "localDataHash": entry["data_hash"],
                "transaction_id": entry["entry_hash"], "record": entry}
