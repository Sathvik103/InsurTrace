"""The app's own append-only integrity log: sealing, verification and tamper detection."""

import pytest
from fastapi.testclient import TestClient

from database.mock_store import MockDatabaseStore, mock_db
from main import app
from services import fabric_adapter
from services.hash_chain import GENESIS, TABLE, HashChainAdapter

client = TestClient(app, raise_server_exceptions=False)
PH = {"Authorization": "Bearer dev-policyholder"}
ADMIN = {"Authorization": "Bearer dev-admin"}
H = "ab" * 32


@pytest.fixture
def chain():
    mock_db.tables[TABLE] = []
    adapter = HashChainAdapter(mock_db)
    fabric_adapter.set_fabric_adapter(adapter)
    yield adapter
    fabric_adapter.set_fabric_adapter(None)
    mock_db.tables[TABLE] = []


def _save():
    res = client.post("/api/v1/claims", headers=PH, json={"vehicle_id": "V-REAL-101", "estimated_repair_cost": 42500})
    assert res.status_code == 200, res.text
    return res.json()


def _verify(claim_id):
    return client.get(f"/api/v1/admin/verify-claim/{claim_id}", headers=PH).json()


def test_saved_claim_is_sealed_and_verifies(chain):
    claim = _save()
    assert claim["ledger"]["sync_status"] == "COMMITTED"
    assert claim["ledger"]["network_mode"] == "HASH_CHAIN"  # never labelled as Fabric
    body = _verify(claim["id"])
    assert body["status"] == "VERIFIED" and body["network_mode"] == "HASH_CHAIN"
    assert body["transaction_id"] == claim["blockchain_tx_id"]


def test_entries_link_to_the_one_before(chain):
    _save(), _save(), _save()
    rows = mock_db.tables[TABLE]
    assert [r["seq"] for r in rows] == [1, 2, 3]
    assert rows[0]["prev_hash"] == GENESIS
    assert rows[1]["prev_hash"] == rows[0]["entry_hash"] and rows[2]["prev_hash"] == rows[1]["entry_hash"]
    assert chain.broken_at() is None


def test_changed_record_is_detected(chain):
    claim = _save()
    client.post(f"/api/v1/admin/tamper-claim/{claim['id']}", headers=ADMIN)
    assert _verify(claim["id"])["status"] == "INTEGRITY_VERIFICATION_FAILED"


@pytest.mark.parametrize("attack", ["edit", "delete"])
def test_altered_log_is_detected(chain, attack):
    first, second = _save(), _save()
    if attack == "edit":
        mock_db.tables[TABLE][0]["data_hash"] = H
    else:
        del mock_db.tables[TABLE][0]
    assert _verify(second["id"])["status"] == "LOG_ALTERED"


def test_recording_twice_adds_one_entry(chain):
    a = chain.record_event("V1", "CLAIM_CREATED", "C1", H)
    b = chain.record_event("V1", "CLAIM_CREATED", "C1", H)
    assert a["transaction_id"] == b["transaction_id"] and len(mock_db.tables[TABLE]) == 1
    assert chain.record_event("V1", "CLAIM_CREATED", "C1", "cd" * 32)["success"] is False


def test_lost_race_retries_on_the_new_tail(chain, monkeypatch):
    class Conflict(Exception):
        code = "23505"

    real, calls = chain._tail, []

    def racing_tail():
        calls.append(1)
        if len(calls) == 1:
            raise Conflict()
        return real()

    monkeypatch.setattr(chain, "_tail", racing_tail)
    assert chain.record_event("V1", "CLAIM_CREATED", "C1", H)["success"] is True
    assert len(calls) == 2


def test_missing_table_leaves_record_pending():
    """Deploying before migration 004 must not break saving."""
    class NoTable:
        def table(self, name):
            raise RuntimeError("relation does not exist")

    adapter = HashChainAdapter(NoTable())
    fabric_adapter.set_fabric_adapter(adapter)
    try:
        assert _save()["ledger"]["sync_status"] == "PENDING"
        assert adapter.get_peer_health()["network_status"] == "UNAVAILABLE"
    finally:
        fabric_adapter.set_fabric_adapter(None)


def test_pages_through_a_long_log(monkeypatch):
    monkeypatch.setattr("services.hash_chain.PAGE", 3)
    adapter = HashChainAdapter(MockDatabaseStore())
    for i in range(8):
        adapter.record_event("V1", "CLAIM_CREATED", f"C{i}", H)
    assert len(adapter._entries()) == 8 and adapter.broken_at() is None


def test_auto_mode_uses_the_log_without_a_gateway(settings):
    settings.fabric_mode, settings.gateway_url = "auto", None
    assert fabric_adapter.build_fabric_adapter().mode == "hash_chain"
