"""Planned rides from intervals.icu: today's structured rides come back with a .zwo, intervals.icu mocked."""

from datetime import date

import httpx
import pytest
from test_accounts import auth, client
from test_intervals import ICU, KEY, FakeIcu, connect

from zombie_bus_server import intervals, intervals_plan

ZWO = (
    "<workout_file><name>3x10</name>"
    '<workout><SteadyState Duration="600" Power="0.9"/></workout></workout_file>'
)
STEPS = {"steps": [{"duration": 600, "power": {"value": 90, "units": "%ftp"}}]}
EVENTS = [
    {
        "id": 7,
        "type": "Ride",
        "name": "3x10",
        "start_date_local": "2026-12-13T00:00:00",
        "workout_doc": STEPS,
    },
    {"id": 8, "type": "Run", "name": "Jog", "start_date_local": "2026-12-13T00:00:00", "workout_doc": STEPS},
    {
        "id": 9,
        "type": "Ride",
        "name": "Coffee",
        "start_date_local": "2026-12-13T00:00:00",
        "workout_doc": None,
    },
    {
        "id": 6,
        "type": "VirtualRide",
        "name": "Z2",
        "start_date_local": "2026-12-12T00:00:00",
        "workout_doc": STEPS,
    },
]


class PlanIcu(FakeIcu):
    def __call__(self, req: httpx.Request) -> httpx.Response:
        p = req.url.path
        if p == "/api/v1/athlete/i42/events":
            self.calls.append(req)
            return httpx.Response(200, json=EVENTS)
        if p.startswith("/api/v1/athlete/i42/events/") and p.endswith("/download.zwo"):
            self.calls.append(req)
            return httpx.Response(200, text=ZWO)
        return super().__call__(req)


@pytest.fixture
def icu(monkeypatch):
    f = PlanIcu()
    monkeypatch.setattr(intervals, "transport", httpx.MockTransport(f))
    monkeypatch.setattr(intervals, "paused_until", 0.0)
    intervals_plan.cache.clear()
    with ICU.lock, ICU.db:
        ICU.db.execute("DELETE FROM intervals")
    return f


def test_planned_rides_with_steps_come_back_with_their_zwo(icu):
    _, h = auth("luke", "Luke")
    assert client.get("/api/intervals/planned", headers=h).json() == {"workouts": []}
    connect(h)
    ws = client.get("/api/intervals/planned", headers=h).json()["workouts"]
    assert [(w["id"], w["date"], w["name"]) for w in ws] == [
        (6, "2026-12-12", "Z2"),
        (7, "2026-12-13", "3x10"),
    ]
    assert ws[1]["zwo"] == ZWO
    q = next(c for c in icu.calls if c.url.path.endswith("/events")).url.params
    assert q["category"] == "WORKOUT"
    assert KEY not in client.get("/api/intervals/planned", headers=h).text


def test_planned_rides_are_cached_briefly(icu):
    _, h = auth("luke", "Luke")
    connect(h)
    t = 1000.0
    intervals_plan.planned(ICU, "luke", date(2026, 12, 13), t)
    n = len(icu.calls)
    intervals_plan.planned(ICU, "luke", date(2026, 12, 13), t + 60)
    assert len(icu.calls) == n
    intervals_plan.planned(ICU, "luke", date(2026, 12, 13), t + 3600)
    assert len(icu.calls) > n


def test_a_refused_key_says_connect_again(icu, monkeypatch):
    _, h = auth("luke", "Luke")
    connect(h)
    monkeypatch.setattr(intervals, "transport", httpx.MockTransport(lambda r: httpx.Response(401)))
    assert client.get("/api/intervals/planned", headers=h).status_code == 409
