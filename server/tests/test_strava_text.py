"""The Strava title and description: a short post per mode, one notable line, no segment lists or emojis."""

import copy

from strava_samples import BUS, FREE, FREE_PLACES, PREV, RACE, SOLO
from test_accounts import auth, client

from zombie_bus_server import app as app_mod
from zombie_bus_server.strava_ctx import ride_context
from zombie_bus_server.strava_text import describe, power_best


def test_power_best_is_the_familiar_duration_beaten_by_the_most():
    assert power_best(SOLO, PREV) == "New 15 s best: 640 W (was 600)."  # +6.7%, ahead of 5 s at +6.1%
    assert power_best(SOLO, {}) == ""  # a first ride has nothing to beat


def no_emoji(text: str) -> bool:
    return all(ord(c) < 0x2190 for c in text)


def test_race_post_leads_with_the_result():
    title, about = describe(
        RACE, "luke", "https://www.cranky.life/p/abc", {"prev": PREV, "places": FREE_PLACES}
    )
    assert title == "Nundah Crit · 3rd"
    assert about == (
        "3rd of 14 · 6 laps · 12.3 km · 40:00\nNP 248 W · avg 221 W\n\n"
        "New 15 s best: 640 W (was 600).\n"
        "Burned off 1.3 meat pies. Replace as needed.\n\n"
        "Postcard: https://www.cranky.life/p/abc\nRidden on Cranky · cranky.life"
    )
    dnf = {**RACE, "race": {**RACE["race"], "game": "race", "name": "Mount Coot-tha", "place": None}}
    title, about = describe(dnf, "luke")
    assert title == "Mount Coot-tha road race" and about.startswith("Did not finish · 6 laps")
    one = {**RACE, "race": {**RACE["race"], "game": "points", "laps": 1, "place": 1}}
    assert describe(one, "luke")[0] == "Nundah Crit points race · 1st"
    assert describe(one, "luke")[1].startswith("1st of 14 · 12.3 km")
    # The category goes to intervals.icu only, not Strava.
    assert describe(RACE, "luke", cat=True)[1].startswith("3rd of 14 · C cat · 6 laps")


def test_bus_ride_post():
    title, about = describe(BUS, "luke", "https://www.cranky.life/p/abc", {"prev": PREV})
    assert title == "Zombie Bus · Lunch Break Quickie · survived with a 42 m gap"
    assert about == (
        "Score 1234 · 15.3 km · NP 231 W\nCrew: Luke, Alex, Steve\n\n"
        "Won Iron Lungs (92% compliance).\nKept the horde 42 m back. They'll be fine.\n\n"
        "Postcard: https://www.cranky.life/p/abc\nRidden on Cranky · cranky.life"
    )


def test_free_ride_post_names_one_notable_segment_not_a_list():
    title, about = describe(FREE, "luke", ctx={"prev": PREV, "places": FREE_PLACES})
    assert title == "Mount Coot-tha · Cranky free ride"
    assert "Quickest of 4 in the crew on Mt Coot-tha Lookout climb: 6:52." in about
    assert "sprint" not in about and "39:51" not in about  # the other segments are left out
    _, about = describe(FREE, "luke")  # no crew placings: the climb's PR instead
    assert "PR on Mt Coot-tha Lookout climb: 6:52 (was 7:11)." in about


def test_solo_workout_post():
    title, about = describe(SOLO, "luke", ctx={"prev": PREV})
    assert title == "Sweet Spot 3x10 · Cranky workout"
    assert about.startswith("1:01:40 · NP 240 W · avg 220 W\nTSS 70 · IF 0.86 · 93% on plan\n\n")
    assert "New 15 s best: 640 W (was 600)." in about and "870 W" not in about
    assert about.endswith("\nRidden on Cranky · cranky.life")


def test_every_post_is_short_and_has_no_emojis():
    huge = copy.deepcopy(FREE)
    huge["segments"] = [dict(FREE["segments"][0], segment=f"s{i}", name=f"Climb {i}") for i in range(40)]
    for s in (huge, BUS, FREE, SOLO, RACE):
        title, about = describe(s, "luke", "https://www.cranky.life/p/abc", {"prev": PREV})
        assert len(about.split("\n")) <= 9 and no_emoji(title + about), title


def test_context_has_the_old_bests_and_the_crew_placings():
    _, h = auth("luke", "Luke")
    _, hs = auth("steve", "Steve")
    store = app_mod.store
    with store.lock, store.db:
        store.db.execute("DELETE FROM rides WHERE rider IN ('luke', 'steve')")
        store.db.execute("DELETE FROM efforts WHERE segment LIKE 'ctx:%'")
    old = {"record": {"date": "2026-11-01T00:00:00.000Z", "secs": 600, "best": {"60": 398, "5": 820}}}
    test = {"record": {"date": "2026-11-02T00:00:00.000Z", "secs": 600, "best": {"60": 999}}, "test": True}
    later = {"record": {"date": "2026-12-01T00:00:00.000Z", "secs": 600, "best": {"60": 999}}}
    for r in (old, test, later):
        assert client.post("/api/rides", json={"summary": r}, headers=h).status_code == 200
    for who, hh, secs in (("steve", hs, 400.0), ("luke", h, 450.0)):
        e = {
            "route": "ctx",
            "segment": "ctx:climb:0",
            "secs": secs,
            "watts": 300,
            "wkg": 4,
            "date": f"2026-11-0{1 if who == 'steve' else 2}T00:00:00Z",
        }
        assert client.post("/api/efforts", json={"efforts": [e]}, headers=hh).status_code == 200
    ride = {
        "record": {"date": "2026-11-15T00:00:00.000Z"},
        "segments": [{"segment": "ctx:climb:0", "secs": 390}],
    }
    ctx = ride_context(store, "luke", ride)
    assert ctx["prev"] == {60: 398, 5: 820}  # not the test ride, not the later one
    assert ctx["places"] == {"ctx:climb:0": (1, 2)}  # 390 s beats Steve's 400 s
    ctx = ride_context(store, "luke", {**ride, "segments": [{"segment": "ctx:climb:0", "secs": 420}]})
    assert ctx["places"]["ctx:climb:0"] == (2, 2)


def test_old_rides_in_games_that_have_gone_still_get_a_plain_post():
    ambo = {
        **copy.deepcopy(BUS),
        "group": {"mode": "ambo", "score": 4321, "riders": [{"id": "luke", "name": "Luke"}], "reviews": [1]},
    }
    title, about = describe(ambo, "luke")
    assert (
        title.startswith("Kidney Stone Express · ") and "Crew score 4321" in about and "Crew: Luke" in about
    )
    for mode in ("madness", "date", "climate", "watch", "last", "ttt", "quiz", "galley", "hunt"):
        title, about = describe({"group": {"mode": mode, "awards": [{"award": "X"}, "junk"]}}, "luke")
        assert " · Ride" in title and "Crew score" not in about and "X" not in about
    assert describe({"group": {"mode": "madness"}}, "luke")[0] == "VO2 Madness · Ride"


def test_an_old_bus_ride_with_scrap_still_posts_and_never_mentions_it():
    old = copy.deepcopy(BUS)
    old["group"]["scrap"] = 412
    title, about = describe(old, "luke")
    assert title.startswith("Zombie Bus · ") and "Score 1234" in about
    assert "scrap" not in (title + about).lower()


def test_an_old_bus_ride_with_servo_shop_fields_still_posts_and_never_mentions_the_shop():
    old = copy.deepcopy(BUS)
    old["group"] |= {"shop": True, "wares": ["plating", "ram"], "repel": 1, "syncw": 3}
    title, about = describe(old, "luke")
    assert title.startswith("Zombie Bus · ") and "Score 1234" in about
    assert not {"shop", "upgrade", "repellent"} & set((title + about).lower().split())
