"""intervals.icu: connect with an API key, uploads, retries and FTP/weight, with intervals.icu mocked."""

import base64
import time

import httpx
import pytest
from test_accounts import auth, client
from test_strava_uploads import bus_ride, save

from zombie_bus_server import app as app_mod
from zombie_bus_server import intervals

ICU = app_mod.icu
FIT = base64.b64encode(b"\x0e\x10fitdata").decode()
KEY = "k3y"
ATHLETE = {
    "id": "i42",
    "name": "Luke B",
    "icu_weight": 71.44,
    "sportSettings": [
        {"types": ["Run"], "ftp": None},
        {"types": ["Ride", "VirtualRide"], "ftp": 250, "indoor_ftp": 241.6},
    ],
}


class FakeIcu:
    """Answers intervals.icu's endpoints for KEY and records every call."""

    def __init__(self):
        self.calls: list[httpx.Request] = []
        self.status = 201
        self.fail_next = 0

    def __call__(self, req: httpx.Request) -> httpx.Response:
        self.calls.append(req)
        if (
            req.headers.get("authorization")
            != "Basic " + base64.b64encode(f"API_KEY:{KEY}".encode()).decode()
        ):
            return httpx.Response(401, json={"error": "Unauthorized"})
        if self.fail_next:
            self.fail_next -= 1
            return httpx.Response(503, json={})
        p = req.url.path
        if req.method == "GET" and p in ("/api/v1/athlete/0", "/api/v1/athlete/i42"):
            return httpx.Response(200, json=ATHLETE)
        if req.method == "POST" and p == "/api/v1/athlete/i42/activities":
            return httpx.Response(self.status, json={"id": "x", "activities": [{"id": "i9001"}]})
        if req.method == "PUT" and p == "/api/v1/activity/i9001":
            return httpx.Response(200, json={"id": "i9001"})
        return httpx.Response(404, json={})

    def posts(self) -> list[httpx.Request]:
        return [c for c in self.calls if c.method == "POST"]


@pytest.fixture
def fake(monkeypatch):
    f = FakeIcu()
    monkeypatch.setattr(intervals, "transport", httpx.MockTransport(f))
    monkeypatch.setattr(intervals, "paused_until", 0.0)
    with ICU.lock, ICU.db:
        ICU.db.execute("DELETE FROM intervals")
        ICU.db.execute("DELETE FROM intervals_uploads")
    yield f
    with ICU.lock, ICU.db:  # other tests count luke's rides
        ICU.db.execute("DELETE FROM rides WHERE date LIKE '2026-12-01%'")


def connect(h: dict, key: str = KEY) -> httpx.Response:
    return client.post("/api/intervals/connect", json={"key": key}, headers=h)


def run(n: int, rider: str = "luke", steps: int = 10) -> dict:
    for i in range(steps):
        ICU.step(time.time() + 10**6 + i * 10**4)
        if ICU.rides(rider)[n]["status"] != "queued":
            break
    return ICU.rides(rider)[n]


def test_connect_checks_the_key_and_never_shows_it(fake):
    _, h = auth("luke", "Luke")
    assert connect(h, "wrong").status_code == 422
    assert client.get("/api/intervals", headers=h).json()["connected"] is False
    s = connect(h).json()
    assert s == {"connected": True, "athlete": "i42", "name": "Luke B", "auto": True}
    assert KEY not in client.get("/api/intervals", headers=h).text
    assert fake.calls[-1].headers["user-agent"].startswith("Cranky")
    assert client.put("/api/intervals/auto", json={"on": False}, headers=h).json()["auto"] is False
    assert client.post("/api/intervals/disconnect", headers=h).json()["connected"] is False


def test_ftp_and_weight_come_from_the_ride_sport_settings(fake):
    _, h = auth("luke", "Luke")
    assert client.get("/api/intervals/athlete", headers=h).status_code == 409
    connect(h)
    assert client.get("/api/intervals/athlete", headers=h).json() == {"ftp": 242, "weight": 71.4}


def test_upload_sends_the_fit_with_the_strava_title_and_makes_a_virtual_ride(fake):
    _, h = auth("luke", "Luke")
    connect(h)
    n = save(h, bus_ride("2026-12-01T06:00:00.000Z"))
    assert (
        client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h).json()["status"] == "queued"
    )
    assert run(n) == {"status": "done", "activity": "i9001", "error": None}
    up = fake.posts()[-1]
    assert up.url.params["name"] == "🧟 Zombie Bus · Bus Quick 30 · survived with a 42 m gap"
    assert up.url.params["external_id"] == f"cranky-luke-{n}" and up.url.params["description"]
    assert b"\x0e\x10fitdata" in up.content and b'name="file"' in up.content
    put = next(c for c in fake.calls if c.method == "PUT")
    assert b'"type":"VirtualRide"' in put.content
    # A re-send never uploads twice.
    assert client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h).json()["status"] == "done"
    ICU.step(time.time() + 10**7)
    assert len(fake.posts()) == 1


def test_an_icu_duplicate_counts_as_done_without_retyping(fake):
    _, h = auth("luke", "Luke")
    connect(h)
    fake.status = 200
    n = save(h, bus_ride("2026-12-01T07:00:00.000Z"))
    client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h)
    assert run(n)["status"] == "done"
    assert not any(c.method == "PUT" for c in fake.calls)


def test_failures_back_off_then_show_retry_and_a_retry_uploads(fake):
    _, h = auth("luke", "Luke")
    connect(h)
    n = save(h, bus_ride("2026-12-01T08:00:00.000Z"))
    client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h)
    fake.fail_next = 1
    now = time.time()
    ICU.step(now)
    assert ICU.rides("luke")[n]["status"] == "queued"
    assert ICU.step(now + 30) == 0  # not due for a minute
    fake.fail_next = 99
    job = run(n, steps=20)
    assert job["status"] == "failed" and "kept failing" in job["error"]
    fake.fail_next = 0
    client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h)
    assert run(n)["status"] == "done"


def test_a_refused_key_fails_at_once_and_a_rate_limit_waits(fake, monkeypatch):
    _, h = auth("luke", "Luke")
    connect(h)
    n = save(h, bus_ride("2026-12-01T09:00:00.000Z"))
    client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h)
    with ICU.lock, ICU.db:
        ICU.db.execute("UPDATE intervals SET key = 'revoked'")
    assert run(n)["error"] == "Connect intervals.icu again in Rider → Settings"
    connect(h)
    m = save(h, bus_ride("2026-12-01T10:00:00.000Z"))
    client.post(f"/api/intervals/upload/{m}", json={"fit": FIT}, headers=h)
    fake_429 = httpx.MockTransport(lambda r: httpx.Response(429, headers={"retry-after": "120"}))
    monkeypatch.setattr(intervals, "transport", fake_429)
    now = time.time()
    ICU.step(now)
    assert ICU.rides("luke")[m]["status"] == "queued" and intervals.paused_until >= now + 119
    assert ICU.step(now + 60) == 0


def test_who_may_upload_what(fake):
    _, h = auth("luke", "Luke")
    _, hs = auth("steve", "Steve")
    n = save(h, bus_ride("2026-12-01T11:00:00.000Z"))
    assert client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=h).status_code == 409
    connect(h)
    connect(hs)
    assert client.post(f"/api/intervals/upload/{n}", json={"fit": FIT}, headers=hs).status_code == 404
    test = save(h, {**bus_ride("2026-12-01T12:00:00.000Z"), "test": True})
    assert client.post(f"/api/intervals/upload/{test}", json={"fit": FIT}, headers=h).status_code == 422
    short = save(h, bus_ride("2026-12-01T13:00:00.000Z", secs=20))
    assert client.post(f"/api/intervals/upload/{short}", json={"fit": FIT}, headers=h).status_code == 422
    kept = save(h, {**bus_ride("2026-12-01T14:00:00.000Z"), "noStrava": True})
    assert (
        client.post(f"/api/intervals/upload/{kept}", json={"fit": FIT, "auto": True}, headers=h).status_code
        == 409
    )
    assert client.post(f"/api/intervals/upload/{kept}", json={"fit": FIT}, headers=h).status_code == 200
    assert client.get("/api/intervals/rides", headers=hs).json() == {"connected": True, "rides": {}}
