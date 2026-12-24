"""The optional Claude layer. The model is faked: no test calls the Anthropic API."""

import json
from types import SimpleNamespace as NS

import pytest
from fastapi.testclient import TestClient

from main import app
from services import claim_assistant

client = TestClient(app, raise_server_exceptions=False)
PH = {"Authorization": "Bearer dev-policyholder"}
CALC = {"repair_items": [{"category": "plastic", "cost": 12000}], "vehicle_age_years": 3, "idv": 600000, "deductible": 1000,
        "ncb_percentage": 35, "zero_depreciation": False, "renewal_premium": 18000, "ncb_protected": False}


def _msg(stop, *blocks):
    return NS(stop_reason=stop, content=list(blocks))


@pytest.fixture
def model(settings, monkeypatch):
    settings.anthropic_api_key = "test-key"
    fake = NS(replies=[], calls=[])

    async def create(**kw):
        fake.calls.append({**kw, "messages": list(kw["messages"])})
        r = fake.replies.pop(0)
        if isinstance(r, Exception):
            raise r
        return r

    monkeypatch.setattr(claim_assistant, "_get_client", lambda: NS(beta=NS(messages=NS(create=create))))
    return fake


def _chat(text="Should I claim?", **extra):
    return client.post("/api/v1/assistant/chat", headers=PH, json={"turns": [{"role": "user", "text": text}], **extra})


def test_off_without_a_key(settings):
    settings.anthropic_api_key = None
    assert client.get("/api/v1/assistant/status").json() == {"model_enabled": False}
    assert _chat().status_code == 503


def test_numbers_come_from_the_engine(model):
    model.replies = [_msg("tool_use", NS(type="tool_use", id="t1", name="calculate_claim", input=CALC)),
                     _msg("end_turn", NS(type="text", text="Pay it yourself."))]
    body = _chat().json()
    assert body["text"] == "Pay it yourself."
    # 12,000 plastic: 50% depreciation, 1,000 deductible, then 45% of 18,000 lost next year
    assert body["figures"]["insurer_pays"] == 5000
    assert body["figures"]["bonus_lost_next_renewal"] == 8100
    result = model.calls[1]["messages"][-1]["content"][0]
    assert result["tool_use_id"] == "t1" and json.loads(result["content"]) == body["figures"]


def test_ncb_protection_removes_the_bonus_loss():
    f = claim_assistant.run_calculation({**CALC, "ncb_protected": True})
    assert f["bonus_lost_next_renewal"] == 0 and f["claiming_saves_first_year"] == 5000


def test_bad_tool_input_goes_back_as_an_error(model):
    model.replies = [_msg("tool_use", NS(type="tool_use", id="t1", name="calculate_claim", input={**CALC, "ncb_percentage": 33})),
                     _msg("end_turn", NS(type="text", text="What is your bonus?"))]
    assert _chat().json()["figures"] is None
    assert model.calls[1]["messages"][-1]["content"][0]["is_error"] is True


def test_refusal_and_empty_answers(model):
    model.replies = [_msg("refusal")]
    assert "can’t help" in _chat().json()["text"]
    model.replies = [_msg("max_tokens")]
    assert _chat().status_code == 503


def test_identifying_fields_are_rejected(model):
    assert _chat(situation={"bill": 12000, "registration": "KA01AB1234"}).status_code == 422
    assert model.calls == []


def test_conversation_must_end_with_the_user(model):
    turns = [{"role": "user", "text": "hi"}, {"role": "assistant", "text": "hello"}]
    assert client.post("/api/v1/assistant/chat", headers=PH, json={"turns": turns}).status_code == 422
