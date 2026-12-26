"""Start-up stays light, and a save repeated after a lost answer never makes a second record."""

import os
import subprocess
import sys
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from database.mock_store import TableQueryBuilder, mock_db
from main import app

client = TestClient(app, raise_server_exceptions=False)
PH = {"Authorization": "Bearer dev-policyholder"}
OTHER = {"Authorization": "Bearer dev-fleet"}


def _claim(request_id, headers=PH, **over):
    return client.post("/api/v1/claims", headers=headers, json={
        "vehicle_id": "V-REAL-101", "estimated_repair_cost": 12000, "accident_description": "Gate scrape",
        **({"request_id": request_id} if request_id else {}), **over})


def _counts():
    return [len(mock_db.tables.get(t, [])) for t in ("claims", "accidents", "ledger_references")]


def test_the_claude_library_is_not_loaded_at_start_up():
    code = "import sys, main; sys.exit(1 if 'anthropic' in sys.modules else 0)"
    assert subprocess.run([sys.executable, "-c", code], cwd=Path(__file__).parents[1], env=dict(os.environ)).returncode == 0


def test_repeated_claim_is_one_record(fabric):
    rid, before = str(uuid.uuid4()), _counts()
    first, second = _claim(rid).json(), _claim(rid).json()
    assert first["id"] == second["id"] and first["claim_number"] == second["claim_number"]
    assert [a - b for a, b in zip(_counts(), before)] == [1, 1, 1]


def test_repeat_seals_a_record_the_first_try_could_not(fabric):
    rid = str(uuid.uuid4())
    assert _claim(rid).json()["ledger"]["sync_status"] == "PENDING"
    fabric.result = {"success": True, "network_mode": "REAL_FABRIC", "transaction_id": "a" * 64}
    assert _claim(rid).json()["ledger"]["sync_status"] == "COMMITTED"
    sealed = len(fabric.calls)
    assert _claim(rid).json()["ledger"]["sync_status"] == "COMMITTED"
    assert len(fabric.calls) == sealed, "a sealed record is not sent again"


def test_repeat_finishes_a_save_that_stopped_before_sealing(fabric):
    rid = str(uuid.uuid4())
    first = _claim(rid).json()
    mock_db.tables["ledger_references"] = [r for r in mock_db.tables["ledger_references"] if r["entity_id"] != first["id"]]
    again = _claim(rid).json()
    assert again["id"] == first["id"] and again["canonical_hash"] == first["canonical_hash"]


def test_changed_or_new_checks_are_separate_records(fabric):
    rid = str(uuid.uuid4())
    ids = {_claim(rid).json()["id"], _claim(rid, estimated_repair_cost=15000).json()["id"],
           _claim(str(uuid.uuid4())).json()["id"], _claim(None).json()["id"], _claim(None).json()["id"]}
    assert len(ids) == 5


def test_someone_elses_request_id_reveals_nothing(fabric):
    rid = str(uuid.uuid4())
    _claim(rid)
    assert _claim(rid, headers=OTHER).status_code == 404


def test_simultaneous_tries_share_one_record(fabric, monkeypatch):
    """The other try saves between our look-up and our insert, so the primary key rejects ours."""
    real = TableQueryBuilder.execute

    def execute(self):
        if self.operation == "INSERT" and self.table_name == "claims":
            real(self)
            raise RuntimeError("duplicate key value violates unique constraint")
        return real(self)

    monkeypatch.setattr(TableQueryBuilder, "execute", execute)
    before = _counts()
    assert _claim(str(uuid.uuid4())).status_code == 200
    assert _counts()[0] == before[0] + 1


def test_a_failed_insert_is_still_an_error(fabric, monkeypatch):
    real = TableQueryBuilder.execute

    def execute(self):
        if self.operation == "INSERT" and self.table_name == "claims":
            raise RuntimeError("database down")
        return real(self)

    monkeypatch.setattr(TableQueryBuilder, "execute", execute)
    assert _claim(str(uuid.uuid4())).status_code == 500


def test_repeated_car_is_one_car_and_still_owned():
    reg = f"KA05{uuid.uuid4().hex[:5].upper()}"
    body = {"registration_number": reg, "make": "Tata", "model": "Nexon", "manufacture_year": 2022, "request_id": str(uuid.uuid4())}
    first = client.post("/api/v1/vehicles", headers=PH, json=body)
    assert first.status_code == 200, first.text
    vid = first.json()["id"]
    # As if the first try stopped before recording the owner.
    mock_db.tables["ownership_history"] = [o for o in mock_db.tables["ownership_history"] if o["vehicle_id"] != vid]
    assert client.post("/api/v1/vehicles", headers=PH, json=body).json()["id"] == vid
    assert client.post("/api/v1/vehicles", headers=PH, json=body).json()["id"] == vid
    assert sum(o["vehicle_id"] == vid for o in mock_db.tables["ownership_history"]) == 1
    assert vid in {v["id"] for v in client.get("/api/v1/vehicles", headers=PH).json()}
    # A different request for the same plate is a real duplicate.
    assert client.post("/api/v1/vehicles", headers=PH, json={**body, "request_id": str(uuid.uuid4())}).status_code == 409
