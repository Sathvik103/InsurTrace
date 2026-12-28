"""Affected parcels: a small stand-in plays Piggyback, so no test calls the real one."""

import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from main import app
from services import parcel_network
from services.parcel_network import ParcelNetwork

URL = "/api/v1/fleet/affected-parcels"
FLEET = {"Authorization": "Bearer dev-fleet"}


def _parcel(i, deadline, priority="STANDARD", on_board=False):
    return {"shipment_id": f"S{i}", "deadline_h": deadline, "priority": priority, "dest_hub": "PNQ", "on_board": on_board}


class Piggyback:
    """Answers like Piggyback's API (api/app.py there), and remembers what it was asked."""

    def __init__(self):
        self.calls, self.off, self.guests = [], {}, 0
        self.asleep = 0
        self.session_over = False
        self.fail = {}  # "METHOD path-ending" -> status
        self.trucks = [
            {"truck_id": f"T{i}", "plate": f"MH 00 PB 000{i}", "vehicle_type": kind, "home_hub": "MUM", "next_departure_h": dep}
            for i, (kind, dep) in enumerate([("TATA407_14FT", 40.0), ("TATA407_14FT", 45.0), ("TATA407_14FT", 90.0),
                                             ("LCV_20FT", None)])
        ]

    def __call__(self, req: httpx.Request) -> httpx.Response:
        path = req.url.path
        self.calls.append((req.method, path, req.content.decode()))
        if self.asleep:
            self.asleep -= 1
            return httpx.Response(429, text="Too Many Requests")
        for k, status in self.fail.items():
            method, end = k.split(" ")
            if req.method == method and path.endswith(end):
                return httpx.Response(status, json={"detail": "no"})
        if path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        if path == "/auth/guest":
            self.guests += 1
            self.session_over = False
            self.off = {}
            return httpx.Response(201, json={"sandbox": f"g{self.guests}"}, headers={"set-cookie": f"pb_session=t{self.guests}; Path=/"})
        if self.session_over or req.headers.get("cookie") != f"pb_session=t{self.guests}":
            return httpx.Response(401, json={"detail": "sign in required"})
        tail = path.split("/", 3)[3] if path.count("/") > 2 else ""
        if tail == "":
            return httpx.Response(200, json={"now_h": 36.0, "start_at": "2026-11-02T00:00:00+05:30"})
        if tail == "trucks":
            return httpx.Response(200, json=self.trucks)
        if tail == "network":
            hubs = [("MUM", "Mumbai"), ("PNQ", "Pune")]
            return httpx.Response(200, json={"features": [{"id": i, "properties": {"kind": "hub", "name": n}} for i, n in hubs]
                                             + [{"id": "L1", "properties": {"kind": "lane"}}]})
        truck = tail.split("/")[1]
        if path.endswith("/end"):
            self.off.pop(truck, None)
            return httpx.Response(200, json={})
        if truck in self.off:
            return httpx.Response(409, json={"detail": "already off the road"})
        body = json.loads(req.content)
        self.off[truck] = body
        return httpx.Response(201, json={
            "truck_id": truck, "plate": f"MH 00 PB 000{truck[1:]}", "home_hub": "MUM", "now_h": 36.0,
            "trips": [
                {"route": ["PNQ", "MUM"], "departure_h": 10.0, "arrival_h": 20.0, "outage_id": None},
                {"route": ["MUM", "PNQ"], "departure_h": 34.0, "arrival_h": 38.0, "outage_id": 7},
                {"route": ["PNQ", "MUM"], "departure_h": 60.0, "arrival_h": 66.0, "outage_id": 7},
            ],
            "outages": [{"outage_id": 7, "parcels": [_parcel(1, 90), _parcel(2, 50, "EXPRESS", True),
                                                     *(_parcel(i, 100 + i, "ECONOMY") for i in range(3, 9))]}],
        })


@pytest.fixture
def pb(monkeypatch):
    fake = Piggyback()
    network = ParcelNetwork("https://pb.example", transport=httpx.MockTransport(fake))
    monkeypatch.setattr("routers.fleet.get_parcel_network", lambda: network)
    fake.network = network
    return fake


@pytest.fixture
def client():
    with TestClient(app, raise_server_exceptions=False) as c:  # one event loop for the whole test
        yield c


def _get(client, headers=FLEET, **q):
    return client.get(URL, headers=headers, params={"size": "small", "days": 3, **q})


def test_lists_stopped_trips_and_the_parcels_on_them(client, pb):
    r = _get(client)
    assert r.status_code == 200, r.text
    a = r.json()
    assert a["status"] == "ready" and a["days"] == 3
    assert a["truck"] == {"plate": "MH 00 PB 0000", "size": "14 ft", "home": "Mumbai"}
    assert [(t["route"], t["under_way"]) for t in a["trips"]] == [(["Mumbai", "Pune"], True), (["Pune", "Mumbai"], False)]
    assert a["open_url"] == "https://pb.example/app/#/trucks"
    assert a["trips"][1]["leaves_at"] == "2026-11-04T12:00+05:30"
    p = a["parcels"]
    assert (p["total"], p["express"], p["standard"], p["economy"], p["on_board"]) == (8, 1, 1, 6, 1)
    assert [x["id"] for x in p["most_urgent"]] == ["S2", "S1", "S3", "S4", "S5"]
    assert p["most_urgent"][0] == {"id": "S2", "priority": "EXPRESS", "to": "Pune", "due_in_h": 14.0}
    assert a["past_timetable"] is True  # 3 days from hour 36 is after its last arrival, hour 66
    assert _get(client, days=1).json()["past_timetable"] is False


def test_only_the_length_of_the_repair_is_sent(client, pb):
    _get(client, slot=1)
    bodies = [c[2] for c in pb.calls if c[2]]
    assert [json.loads(b) for b in bodies] == [{"from_h": 36.0, "until_h": 108.0, "reason": "Shown in Faisla"}]


def test_answers_are_kept_and_the_truck_is_put_back(client, pb):
    first = _get(client).json()
    asked = len(pb.calls)
    assert _get(client).json() == first
    assert len(pb.calls) <= asked + 1  # at most the truck being put back
    assert _get(client, days=5).status_code == 200  # would clash if it were still off the road
    assert pb.guests == 1


def test_other_vehicles_get_other_trucks_that_leave_soon(client, pb):
    plates = [_get(client, slot=i).json()["truck"]["plate"] for i in range(3)]
    assert plates == ["MH 00 PB 0000", "MH 00 PB 0001", "MH 00 PB 0000"]  # never the one that leaves in two days
    assert _get(client, size="medium").json()["truck"]["plate"] == "MH 00 PB 0003"  # none leave soon: any of that size
    assert _get(client, size="large").status_code == 503


def test_says_wait_while_piggyback_wakes(client, pb):
    pb.asleep = 1
    r = _get(client)
    assert (r.status_code, r.json()) == (202, {"status": "waiting"})
    assert _get(client).status_code == 200


def test_a_slow_answer_is_picked_up_later(client, pb, monkeypatch):
    monkeypatch.setattr(parcel_network, "WAIT_S", 0.01)
    real = pb.network._sign_in

    async def slow():
        await asyncio.sleep(0.2)
        return await real()

    monkeypatch.setattr(pb.network, "_sign_in", slow)
    assert _get(client).status_code == 202
    assert _get(client).status_code == 202  # joins the same lookup
    for _ in range(50):
        r = _get(client)
        if r.status_code == 200:
            break
    assert r.json()["parcels"]["total"] == 8 and pb.guests == 1


def test_an_expired_session_is_replaced(client, pb):
    _get(client)
    pb.session_over = True
    assert _get(client, days=4).status_code == 200
    assert pb.guests == 2


def test_a_truck_left_off_the_road_does_not_block_the_next_question(client, pb):
    pb.fail = {"POST /end": 500}
    assert _get(client).status_code == 200
    assert _get(client, days=4).status_code == 200


@pytest.mark.parametrize("fail", [{"POST /auth/guest": 429}, {"GET /trucks": 500}])
def test_a_refusal_is_reported_and_can_be_retried(client, pb, fail):
    pb.fail = fail
    r = _get(client)
    assert r.status_code == 503 and "can't answer right now" in r.json()["detail"]
    pb.fail = {}
    assert _get(client).status_code == 200


def test_a_changed_answer_is_an_error_not_a_crash(client, pb):
    pb.trucks = [{"unexpected": True}]
    assert _get(client).status_code == 503


def test_two_people_asking_share_one_lookup(pb):
    async def run():
        return await asyncio.gather(*(pb.network.affected("small", 3, 0) for _ in range(5)))

    assert len({json.dumps(a) for a in asyncio.run(run())}) == 1
    assert sum(c[0] == "POST" and c[1].endswith("/outages") for c in pb.calls) == 1


def test_fleets_only_and_sane_questions(client, pb):
    assert _get(client, headers={"Authorization": "Bearer dev-policyholder"}).status_code == 403
    assert _get(client, headers={"Authorization": "Bearer nonsense"}).status_code == 401
    for bad in ({"days": 0}, {"days": 366}, {"size": "huge"}, {"slot": -1}):
        assert _get(client, **bad).status_code == 422
    assert pb.calls == []


def test_can_be_switched_off(client, settings):
    settings.piggyback_url = ""
    assert _get(client).status_code == 503


def test_production_needs_https(settings):
    settings.environment, settings.allowed_origins, settings.piggyback_url = "production", "https://a.example", "http://pb.example"
    with pytest.raises(RuntimeError, match="PIGGYBACK_URL"):
        settings.validate_for_startup()
