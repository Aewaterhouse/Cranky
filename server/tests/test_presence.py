from test_accounts import auth, client

from zombie_bus_server import config


def test_riding_now_lists_heartbeats_names_rooms_and_expires(monkeypatch):
    _, ali = auth("ali", "Ali")
    _, steve = auth("steve", "Steve")
    beat = {"ride": "Sweet Spot 2x20", "watts": 210, "secs": 300}
    assert client.post("/api/presence", json=beat, headers=ali).json() == {"ok": True}
    code = client.post("/api/rooms", json={"kind": "bus"}, headers=steve).json()["code"]
    client.post("/api/presence", json={"ride": "Group ride", "code": code, "sim": True}, headers=steve)

    now = client.get("/api/presence", headers=ali).json()
    assert [(r["name"], r["ride"]) for r in now] == [("Ali", "Sweet Spot 2x20"), ("Steve", "Zombie Bus")]
    assert now[0]["watts"] == 210 and now[0]["secs"] >= 300 and now[1]["sim"]

    client.delete("/api/presence", headers=steve)
    assert [r["name"] for r in client.get("/api/presence", headers=ali).json()] == ["Ali"]
    monkeypatch.setattr(config, "PRESENCE_TTL_S", -1)
    assert client.get("/api/presence", headers=ali).json() == []
