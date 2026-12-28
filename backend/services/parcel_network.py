"""Which parcels lose their ride when a truck is off the road.

Asks the public demo of Piggyback (github.com/Sathvik103/piggyback), a sample network of
trucks and parcels. A fleet's own trucks aren't in it, so a sample truck of about the same
size stands in. Only a size, a number of days and a slot number are used to choose and ask:
nothing about the fleet or its vehicles leaves Faisla.

The sample network never changes, so answers are kept for hours and most requests never
reach Piggyback. It runs on a small host that sleeps when idle, so a first answer can take
over half a minute. The question is asked in the background: if the answer isn't in after
a few seconds, `NotYet` is raised, and the browser asks again until it is.
"""

import asyncio
import logging
import time
from datetime import datetime, timedelta
from typing import Any, Callable, Literal, Optional

import httpx

from config import get_settings

logger = logging.getLogger(__name__)

Size = Literal["small", "medium", "large"]
# Piggyback's truck types and the words we show for them.
TYPES: dict[str, tuple[str, str]] = {
    "small": ("TATA407_14FT", "14 ft"),
    "medium": ("LCV_20FT", "20 ft"),
    "large": ("MXL_32FT", "32 ft"),
}
ANSWER_TTL_S = 6 * 3600
WAIT_S = 8.0  # how long one request waits for the answer
LISTED_PARCELS = 5
# Pick from trucks that leave within a day, so that even one day off the road shows something.
LEAVES_WITHIN_H = 24.0


class NotYet(Exception):
    """Still working on it, or Piggyback is still starting up. Ask again in a few seconds."""


class NetworkUnavailable(Exception):
    """Piggyback can't answer now, and asking again at once won't help."""


class ParcelNetwork:
    def __init__(self, base_url: str, transport: Optional[httpx.AsyncBaseTransport] = None):
        self.base_url = base_url.rstrip("/")
        self._transport = transport
        self._client: Optional[httpx.AsyncClient] = None
        self._lock = asyncio.Lock()
        self._answers: dict[tuple, tuple[float, dict]] = {}
        self._asking: dict[tuple, asyncio.Future] = {}
        self._tasks: set[asyncio.Task] = set()
        self._world: Optional[dict] = None  # this guest's scenario, trucks and city names

    # ---------------------------------------------------------------- talking to Piggyback

    async def _send(self, method: str, path: str, **kw) -> httpx.Response:
        if self._client is None:
            self._client = httpx.AsyncClient(base_url=self.base_url, transport=self._transport,
                                             timeout=20.0, headers={"User-Agent": "Faisla"})
        try:
            return await self._client.request(method, path, **kw)
        except httpx.TimeoutException as e:
            raise NotYet() from e
        except httpx.HTTPError as e:
            raise NetworkUnavailable(type(e).__name__) from e

    async def _json(self, method: str, path: str, **kw) -> Any:
        r = await self._send(method, path, **kw)
        if r.status_code in (401, 404, 409):  # expired, deleted, or left with this truck off the road
            raise _SessionOver()
        if r.is_error:
            raise NetworkUnavailable(f"{method} answered {r.status_code}")
        return r.json()

    async def _sign_in(self) -> dict:
        """A guest session in Piggyback's demo: a private copy of its sample network."""
        # While the host wakes it, the app doesn't answer: the host does, or nobody.
        health = await self._send("GET", "/health", timeout=8.0)
        if health.is_error:
            raise NotYet()
        guest = await self._send("POST", "/auth/guest")
        if guest.status_code == 503:
            raise NotYet()
        if guest.is_error:
            raise NetworkUnavailable(f"guest sign-in answered {guest.status_code}")
        sid = guest.json()["sandbox"]
        scenario, trucks, network = (
            await self._json("GET", f"/scenarios/{sid}"),
            await self._json("GET", f"/scenarios/{sid}/trucks"),
            await self._json("GET", f"/scenarios/{sid}/network"),
        )
        cities = {f["id"]: f["properties"]["name"] for f in network["features"] if f["properties"].get("kind") == "hub"}
        return {"sid": sid, "scenario": scenario, "trucks": trucks, "cities": cities}

    # ---------------------------------------------------------------- the question

    async def affected(self, size: Size, days: int, slot: int) -> dict:
        key = (size, days, slot)
        hit = self._answers.get(key)
        if hit and time.monotonic() - hit[0] < ANSWER_TTL_S:
            return hit[1]
        asking = self._asking.get(key)
        if asking is None:  # everyone with the same question shares one lookup
            asking = self._asking[key] = asyncio.get_running_loop().create_future()
            task = asyncio.create_task(self._look_up(key, asking))
            self._tasks.add(task)
            task.add_done_callback(self._tasks.discard)
        await asyncio.wait({asking}, timeout=WAIT_S)
        if not asking.done():
            raise NotYet()
        return asking.result()

    async def _look_up(self, key: tuple, asking: asyncio.Future) -> None:
        def answered(answer: dict) -> None:
            if len(self._answers) > 2000:
                self._answers.clear()
            self._answers[key] = (time.monotonic(), answer)
            self._asking.pop(key, None)
            asking.set_result(answer)

        try:
            async with self._lock:  # one guest session, so one question at a time
                try:
                    await self._ask(*key, answered)
                except _SessionOver:
                    # Guest sessions last two hours. Start another, once.
                    self._world = None
                    try:
                        await self._ask(*key, answered)
                    except _SessionOver as e:
                        raise NetworkUnavailable("a new guest session was refused") from e
        except Exception as e:
            if not isinstance(e, (NotYet, NetworkUnavailable)):
                logger.exception("Unexpected answer from the parcel network")
                self._world = None
                e = NetworkUnavailable(type(e).__name__)
            self._asking.pop(key, None)
            if not asking.done():
                asking.set_exception(e)
                asking.exception()  # nobody may be waiting for it any more

    async def _ask(self, size: Size, days: int, slot: int, answered: Callable[[dict], None]) -> None:
        if self._world is None:
            self._world = await self._sign_in()
        w = self._world
        now = float(w["scenario"]["now_h"])
        truck = _stand_in(w["trucks"], size, slot, now)
        path = f"/scenarios/{w['sid']}/trucks/{truck['truck_id']}/outages"
        out = await self._json("POST", path, json={"from_h": now, "until_h": now + 24.0 * days, "reason": "Shown in Faisla"})
        outage = max(out["outages"], key=lambda o: o["outage_id"])
        answered({**_answer(w, out, outage, size, days), "open_url": f"{self.base_url}/app/#/trucks"})
        # Put the truck back, so the next question about it starts from a clean network.
        try:
            await self._json("POST", f"{path}/{outage['outage_id']}/end")
        except (NotYet, NetworkUnavailable, _SessionOver):
            self._world = None


class _SessionOver(Exception):
    """The guest session can't be used any more."""


def _stand_in(trucks: list[dict], size: Size, slot: int, now: float) -> dict:
    """The same slot always gets the same truck, and neighbouring slots get different ones."""
    same = sorted((t for t in trucks if t["vehicle_type"] == TYPES[size][0]), key=lambda t: t["plate"])
    soon = [t for t in same if t["next_departure_h"] is not None and t["next_departure_h"] <= now + LEAVES_WITHIN_H]
    pool = soon or same
    if not pool:
        raise NetworkUnavailable("no sample truck of this size")
    return pool[slot % len(pool)]


def _answer(w: dict, truck: dict, outage: dict, size: Size, days: int) -> dict:
    now, cities = truck["now_h"], w["cities"]
    start = datetime.fromisoformat(w["scenario"]["start_at"])
    parcels = sorted(outage["parcels"], key=lambda p: p["deadline_h"])
    count = {k: sum(p["priority"] == k for p in parcels) for k in ("EXPRESS", "STANDARD", "ECONOMY")}
    last = max((t["arrival_h"] for t in truck["trips"]), default=now)
    return {
        "truck": {"plate": truck["plate"], "size": TYPES[size][1], "home": cities.get(truck["home_hub"], truck["home_hub"])},
        "days": days,
        "trips": [
            {"route": [cities.get(h, h) for h in t["route"]],
             "leaves_at": (start + timedelta(hours=t["departure_h"])).isoformat(timespec="minutes"),
             "under_way": t["departure_h"] < now}
            for t in truck["trips"] if t["outage_id"] == outage["outage_id"]
        ],
        "parcels": {
            "total": len(parcels),
            "express": count["EXPRESS"], "standard": count["STANDARD"], "economy": count["ECONOMY"],
            "on_board": sum(bool(p["on_board"]) for p in parcels),
            "most_urgent": [
                {"id": p["shipment_id"], "priority": p["priority"], "to": cities.get(p["dest_hub"], p["dest_hub"]),
                 "due_in_h": round(p["deadline_h"] - now, 1)}
                for p in parcels[:LISTED_PARCELS]
            ],
        },
        # The sample timetable is only a few days long. True when the truck would still be off after its last trip in it.
        "past_timetable": now + 24.0 * days > last,
    }


_network: Optional[ParcelNetwork] = None


def get_parcel_network() -> Optional[ParcelNetwork]:
    """None when no Piggyback address is set."""
    global _network
    url = get_settings().piggyback_url
    if not url:
        return None
    if _network is None or _network.base_url != url.rstrip("/"):
        _network = ParcelNetwork(url)
    return _network
