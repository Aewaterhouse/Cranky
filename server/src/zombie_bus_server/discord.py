"""Posts ride summaries to a Discord channel webhook (set ZB_DISCORD_WEBHOOK)."""

import json
import logging
import urllib.request

from . import config

log = logging.getLogger(__name__)


def format_summary(plan_name: str, s: dict) -> str:
    """Builds the chat message for a finished crew ride (Zombie Bus or Watch Party)."""
    crew = ", ".join(f"{r['name']} {r['compliance']:.0%}" for r in s["riders"])
    watch = s.get("mode") == "watch"
    lines = [
        f"{'📺 **Watch Party**' if watch else '🧟 **Zombie Bus**'} · {plan_name} · score **{s['score']}**",
        *([] if watch else [f"{s['distance'] / 1000:.1f} km · armour {s['armour']} · sync {s['syncPct']}%"]),
        *(f"🏆 {a['award']}: {a['name']} ({a['why']})" for a in s["awards"]),
        f"Crew: {crew}",
    ]
    return "\n".join(lines)


def post(text: str) -> None:
    """Sends `text` to the webhook. Never raises: a chat failure must not break a ride."""
    if not config.DISCORD_WEBHOOK:
        return
    req = urllib.request.Request(
        config.DISCORD_WEBHOOK,
        data=json.dumps({"content": text[:1900]}).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "cranky"},
    )
    try:
        urllib.request.urlopen(req, timeout=10).close()
    except Exception as e:  # noqa: BLE001
        log.warning("Discord post failed: %s", e)
