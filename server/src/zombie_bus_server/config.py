"""All server tunables in one place. Game numbers are first-pass guesses; see docs/decisions.md."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CONTENT = ROOT / "content"
# The built client. Test runs point this elsewhere (ZB_CLIENT_DIST) so they never rebuild under a live server.
CLIENT_DIST = Path(os.environ.get("ZB_CLIENT_DIST", ROOT / "client" / "dist"))
DB_PATH = Path(os.environ.get("ZB_DB", ROOT / "server" / "zombie_bus.db"))

TICK_HZ = 2
NP_WINDOW_S = 30  # normalised power rolls over this many seconds
STATS_EVERY_S = 1  # each rider's ride so far goes out on the tick this often
TIME_SCALE = float(os.environ.get("ZB_TIME_SCALE", "1"))
COUNTDOWN_S = 5
MAX_RIDERS = 6
TARGET_CAP = 1.5  # no target or band edge is ever over this share of FTP
# The power curve's durations (s), as the client's curveDurations; stored rides are re-measured at these.
CURVE_DURATIONS = (
    1,
    2,
    3,
    5,
    8,
    10,
    15,
    20,
    30,
    45,
    60,
    90,
    120,
    180,
    240,
    300,
    420,
    600,
    900,
    1200,
    1800,
    2400,
    3600,
)
ACT_LIMIT = (8, 4.0)  # a rider's game inputs (`act`): at most this many in this many seconds
ROOM_IDLE_S = 600
PRESENCE_TTL_S = 40  # a rider drops off "Riding now" this long after their last heartbeat
DISCORD_WEBHOOK = os.environ.get("ZB_DISCORD_WEBHOOK", "")
BACKUP_DIR = Path(os.environ.get("ZB_BACKUPS", DB_PATH.parent / "backups"))
BACKUP_EVERY_S = 24 * 3600  # a backup older than this is replaced at startup
BACKUP_HOUR = int(os.environ.get("ZB_BACKUP_HOUR", "17"))  # server time; 17 UTC is 3 or 4 am in Brisbane
BACKUP_KEEP = 14
FILE_MAX_BYTES = 8_000_000  # one download (.fit, JSON, postcard PNG) built by the client
FILE_KEEP_S = 600  # how long a download link works
FILE_PER_RIDER = 6  # downloads kept per rider; the oldest goes first
BODY_MAX_CHARS = 200  # a rider body string (look.body) is about 80
PUBLIC_URL = os.environ.get("PUBLIC_URL", "https://www.cranky.life").rstrip("/")  # links leaving the app
STRAVA_CLIENT_ID = os.environ.get("STRAVA_CLIENT_ID", "")
STRAVA_CLIENT_SECRET = os.environ.get("STRAVA_CLIENT_SECRET", "")  # stays on the server
STRAVA_STATE_S = 600  # a Connect with Strava click must come back within this
STRAVA_REFRESH_EARLY_S = 3600  # refresh a rider's access token when it has less than this left
STRAVA_TIMEOUT_S = 30
STRAVA_STEP_S = 5  # the upload worker wakes this often
STRAVA_POLL_S = 4  # between checks on an upload Strava is still processing
STRAVA_POLLS = 75  # checks before a slow upload counts as a failed try
STRAVA_RETRY_S = 60  # first wait after a failed try; it doubles each time
STRAVA_RETRY_MAX_S = 3600
STRAVA_TRIES = 8  # failed tries before a ride shows Retry in History
STRAVA_MIN_SECS = 30  # rides shorter than this are not saved, so never uploaded
STRAVA_PIE_KJ = 420  # a meat pie's worth of kJ at the pedals, for the silly line (the client's funStats)
STRAVA_LIST_MAX = 4  # items per group of a Strava description before "+ N more" (a game result: twice)
STRAVA_TEXT_MAX = 1500  # characters a description aims to stay under; groups are cut tighter until it does
STRAVA_RATE_MARGIN = 10  # stop calling Strava this many requests short of either rate limit
INTERVALS_API = "https://intervals.icu/api/v1"
INTERVALS_TIMEOUT_S = 60  # an upload is processed while we wait
INTERVALS_RETRY_S = 60  # first wait after a failed upload; it doubles each time
INTERVALS_RETRY_MAX_S = 3600
INTERVALS_TRIES = 8  # failed tries before a ride shows Retry in History
INTERVALS_PLAN_CACHE_S = 300  # a rider's planned workouts are fetched again after this
INTERVALS_PLAN_DAYS = 3  # planned workouts from yesterday to this many days ahead (the device picks today)
INTERVALS_PLAN_MAX = 6  # most workout files downloaded per fetch
ROOM_RESUME_MAX_AGE_S = 900  # a snapshot older than this is dropped at startup
SNAPSHOT_S = 5  # real seconds between snapshots of a running room
STALE_DATA_S = 3.0  # real seconds without data before a rider reads as zero power

TIER_FACTOR = {"hard": 1.0, "medium": 0.9, "easy": 0.8}
TIERS = ["hard", "medium", "easy"]
# Rep stepper: up to double a workout's default reps while the ride stays under REP_CAP_S (client CFG.reps)
REP_CAP_S = 7200
REP_MAX_FACTOR = 2

# Rider states
FELL_AFTER_S = 30
FELL_COOLDOWN_S = 60
FELL_GRACE_S = 30  # nobody falls off in the ride's first seconds
FELL_STEP_GRACE_S = 10  # nor in the first seconds of a block, while ERG ramps to the new target
FELL_FREE_EVENTS = ("warmup", "cooldown")
# While riders are off the bus everyone still on it carries them: targets rise by FELL_LOAD per fallen
# rider, up to FELL_LOAD_MAX in all. The 150% FTP cap still applies.
FELL_LOAD = 0.05
FELL_LOAD_MAX = 0.15
HAUL_S = 20
HAUL_MIN = 0.85
SPECTATOR_NO_POWER_S = 60

# Cadence sync
SYNC_RPM = 5
SYNC_HOLD_S = 8
SYNC_MIN_CADENCE = 30
TUNE_MULT = 1.25

# Bus and horde. Gap changes at GAP_K * (group compliance - neutral) m/s; neutral depends on the event.
# Pulling away uses GAP_K_AWAY instead, so a crew riding clean in ERG keeps the horde in sight.
V_MIN = 6.0
V_MAX = 20.0
LIMP_MULT = 0.6
GAP_K = 20.0
GAP_K_AWAY = 6.0
NEUTRAL = {
    "warmup": 0.5,
    "cooldown": 0.5,
    "servo": 0.3,
    "longhaul": 0.8,
    "rampup": 0.82,
    "surge": 0.85,
    "roadblock": None,
}
LONGHAUL_CREEP = 0.02  # neutral rises per minute into a long haul
LONGHAUL_CREEP_MAX = 0.1
SURGE_UNDER_NEUTRAL = 0.95
SURGE_GRAB = 12
SHAKE_COMPLIANCE = 0.8
SHAKE_GAP = 15
TUNE_GAP_BONUS = 1.0
GAP_START = 30
GAP_MAX = 70
HIT_DAMAGE = 5
HIT_KNOCKBACK = 25

# Difficulty: shifts every event's neutral compliance, closes the gap at `creep` m/s whatever the crew does,
# scales armour damage and the final score, and sets the compliance a rider falls off under. Tuned on
# simulated ERG crews (compliance 0.9 to 1.0, cadences out of sync) over every bus plan: easy never loses
# armour, normal ends near half (often less), hard is doomed without streak air support, nightmare is doomed.
DIFFICULTY = {
    "easy": {"neutral": -0.08, "damage": 0.6, "score": 0.8, "creep": 0.5, "fell": 0.5},
    "normal": {"neutral": 0.0, "damage": 1.0, "score": 1.0, "creep": 1.1, "fell": 0.6},
    "hard": {"neutral": 0.05, "damage": 1.3, "score": 1.25, "creep": 0.8, "fell": 0.65},
    "nightmare": {"neutral": 0.1, "damage": 1.7, "score": 1.6, "creep": 1.2, "fell": 0.7},
}

# Nitro: near-perfect group riding charges it; when full it fires by itself.
NITRO_MIN = 0.95  # group compliance needed to charge
NITRO_CHARGE_S = 75  # seconds of charging to fill
NITRO_DECAY_S = 150  # seconds to drain when the crew is below NITRO_MIN
NITRO_S = 15  # boost length
NITRO_SPEED = 1.3
NITRO_GAP = 2.5  # extra m/s of gap while boosting
NITRO_EVENTS = ("longhaul", "rampup", "surge")

# Streak rewards: unbroken clean group riding earns air support, in order, then the streak starts again.
STREAK_MIN = 0.9  # group compliance that keeps the streak alive
STREAK_GRACE_S = 3  # seconds under STREAK_MIN before the streak resets
STREAK_EVENTS = NITRO_EVENTS  # the streak holds (no gain, no reset) in every other event
STREAKS = [(45, "drop"), (90, "airstrike"), (150, "gunship")]  # streak seconds needed, reward
AIRSTRIKE_GAP = 15  # metres of gap, at once
GUNSHIP_S = 20
GUNSHIP_GAP = 2.0  # extra m/s of gap while the gunship is up

# Personal challenges: a quick cadence drill for one human rider during long hauls and ramp-ups.
CHALLENGE_EVERY_S = (150, 240)  # random wait between challenges
CHALLENGE_S = 20
CHALLENGE_PASS = 0.7  # fraction of the window that must be on the cadence target
CHALLENGES = {"spin": (105, "spin it up! 105+ rpm"), "grind": (65, "big gear! 65 rpm or lower")}
CHALLENGE_EVENTS = ("longhaul", "rampup")

# Weekly mutator: one twist per ISO week, applied to every bus ride above easy difficulty.
# Keys: damage (x), armour (starting armour), nitro (x charge rate).
MUTATORS = [
    {
        "id": "hungry",
        "name": "Hungry Horde",
        "desc": "Every hit takes half as much armour again.",
        "damage": 1.5,
    },
    {"id": "bolts", "name": "Loose Bolts", "desc": "The bus starts on 70 armour.", "armour": 70},
    {"id": "tailwind", "name": "Tailwind", "desc": "Nitro charges twice as fast.", "nitro": 2.0},
]

# Roadblock
RB_HP_PER_RIDER = 40
RB_DAMAGE = {"FAIL": 0, "HIT": 40, "GREAT": 80, "MEGA": 100, "LEGEND": 120}
RB_FAIL_ARMOUR = 6
RB_FAIL_GAP = 10
RB_SMASH_GAP = 20
# The bus ride's weather, rolled as it starts. damage multiplies; dust hides the gap and the
# mirror on the client. Weights are chances out of their sum.
WEATHER = {
    "clear": {"weight": 60, "name": "Clear"},
    "rain": {"weight": 15, "name": "Rain", "damage": 1.2},
    "dust": {"weight": 12, "name": "Dust storm"},
    "night": {"weight": 13, "name": "Night run"},
}
# Zombie types by event: each gains `pull` m/s on the bus while the crew rides the way it hunts.
ZED_TYPES = {
    "longhaul": {"kind": "runners", "rpm": 85, "pull": 0.6, "tip": "🏃 RUNNERS: keep your cadence over 85"},
    "rampup": {"kind": "brutes", "comp": 0.9, "pull": 0.8, "tip": "💪 BRUTES: hold your target, don't fade"},
}
# Crew roles, dealt round the bus: each ability fires by itself once its rider holds the cue `hold` s,
# then cools down for ROLE_CD. Cues are cadence or staying on target, so ERG targets never change.
ROLES = {
    "driver": {
        "name": "Driver",
        "cue": "spin",
        "rpm": 100,
        "hold": 5,
        "gap": 8,
        "tip": "Spin 100+ rpm for 5 s to floor it",
        "done": "floored it! +8 m",
    },
    "gunner": {
        "name": "Gunner",
        "cue": "grind",
        "rpm": 70,
        "hold": 5,
        "gap": 6,
        "tip": "Grind under 70 rpm for 5 s to fire",
        "done": "shotgun blast! +6 m",
    },
    "mechanic": {
        "name": "Mechanic",
        "cue": "target",
        "s": 0.98,
        "hold": 20,
        "armour": 5,
        "tip": "Stay spot on target 20 s to patch the bus",
        "done": "patched the bus, +5 armour",
    },
}
ROLE_CD = 90
ROLE_QUIET = ("warmup", "cooldown", "roadblock", "servo")
# Highlights: the fx kinds that make the results' best moments, at most this many a ride. WHISKER: the horde
# within the first many metres, then shaken off past the second, is a last-gasp escape.
HIGHLIGHTS = ("slowmo", "harpoon", "bosswin", "smash", "escape", "airstrike", "gunship")
HIGHLIGHT_MAX = 10
WHISKER = (3, 15)
# Campaign: one journey for the whole crew, a leg per campaign bus ride. Armour carries from leg to leg,
# patched up by CAMPAIGN_REPAIR between rides; a leg that ends with the armour gone is ridden again.
CAMPAIGN_STOPS = [
    "Brisbane",
    "Gold Coast",
    "Byron Bay",
    "Coffs Harbour",
    "Port Macquarie",
    "Newcastle",
    "Sydney",
]
CAMPAIGN_REPAIR = 30
# Boss fight: the last long effort before the cool-down. The crew wears it down by riding on target: beaten
# once BOSS_SHARE of the block's seconds have been ridden at full compliance (the crew's mean).
BOSS_EVENTS = ("longhaul", "surge", "rampup")
BOSS_SHARE = 0.75
BOSS_ARMOUR = 15
BOSS_HIT = 30
BOSSES = {
    "roadtrain": {
        "name": "THE ROAD TRAIN",
        "start": "BOSS: a zombie road train, three trailers long, is right on the bumper. Hold your targets!",
        "win": "The road train jackknifed into a servo. Boss beaten!",
        "lose": "The road train rammed the bus. Big hit.",
    },
    "giant": {
        "name": "THE BIG ZOMBIE",
        "start": "BOSS: a zombie the size of the Big Pineapple is stomping after you. Hold your targets!",
        "win": "The Big Zombie tripped on a power line. Boss beaten!",
        "lose": "The Big Zombie got a foot on the bus. Big hit.",
    },
    "bridge": {
        "name": "THE COLLAPSING BRIDGE",
        "start": "BOSS: the bridge behind is falling in, horde and all. Hold your targets to outrun it!",
        "win": "Off the bridge as it fell in. Boss beaten!",
        "lose": "The bridge dropped the back wheels. Big hit.",
    },
}
FRONT_S = 60  # rolling turns: each rider's time on the front
FRONT_CLEAN = 0.9  # mean compliance on the front that counts as a clean turn
FRONT_GAP = 4  # metres on the horde for a clean turn
HARPOON_GAP = 25  # every rider landed their roadblock sprint (HIT or better): the team move's extra metres
RB_CRASH_ARMOUR = 10
RB_GRACE_S = 4
COMBO_STEP = 0.25

# Route vote at each servo stop: the crew picks the next leg; damage scales until the next stop. The
# shortcut is a coin flip worth SHORTCUT_GAP metres either way.
LEGS = {
    "easy": {
        "name": "Long and easy",
        "icon": "🛣️",
        "desc": "Hits hurt half as much.",
        "damage": 0.5,
    },
    "shortcut": {
        "name": "Risky shortcut",
        "icon": "🎲",
        "desc": "Coin flip: away from the horde, or into it.",
    },
}
SHORTCUT_LUCK = 0.5
BUS_EMOJI = ["📯", "😂", "🔥", "💀", "👏", "🧟"]  # the bus HUD's reaction tray, horn first
SHORTCUT_GAP = 30

# Accounts seeded at startup. Password is the name (case-insensitive) — friends-only hobby server.
SEED_USERS = ["Alex", "Luke", "Steve", "Angus", "Ali", "Jack", "Kat"]
ADMINS = ["alex", "luke"]  # rider ids who can add, remove and reset riders (Riders screen)
PASSWORD_MIN = 8  # characters in a password a rider sets for themselves
USERNAME_RE = r"[A-Za-z0-9 _-]{3,24}"  # what a rider logs in with (any case; unique)
LOGIN_FAILS = 5  # wrong passwords for one name in LOGIN_WINDOW_S before it has to wait
LOGIN_WINDOW_S = 600
NAME_MAX = 20

# Bots: NPC riders that fill empty seats. Seeded per bot from the room code and bot id.
BOT_NAMES = ["Dazza", "Shazza", "Bluey", "Robbo", "Kev"]
BOT_FTP = (200, 260)
BOT_COMP = (0.85, 1.0)  # compliance wanders slowly inside this band
BOT_COMP_WALK = 0.01  # std dev of the random walk per tick
BOT_BAD_PER_S = 1 / 600  # chance per second of starting a bad patch
BOT_BAD_COMP = (0.4, 0.58)  # compliance in a bad patch (low enough that they can fall off)
BOT_BAD_S = (30, 50)  # bad patch length in session seconds
BOT_POWER_JITTER = 0.03  # power is target x (1 +/- this)
BOT_ZONE_BAND = 0.05  # a bot is in the zone with power within this share of its target
BOT_CAD_DEFAULT = 88
BOT_CAD_JITTER = 3  # rpm either side of the human median
BOT_SPRINT_X = (2.5, 3.5)  # sprint power as a multiple of FTP
BOT_HR_MAX = 190  # bots fake a heart rate so the crew's effort read-outs have something to show
BOT_HR_REST = 0.45  # fraction of max at zero power
BOT_HR_AT_FTP = 0.9  # fraction of max at FTP
BOT_HR_LAG_S = 30
BOT_IDLE_X = 0.5  # power as a fraction of FTP when ERG is off outside a sprint
BOT_GRADES = {"FAIL": 10, "HIT": 45, "GREAT": 35, "MEGA": 9, "LEGEND": 1}

# Road rides (free ride together). The physics and route numbers mirror `freeRide` and `road` in
# client/src/config.ts; content/tests/road-vectors.json is run by both test suites and fails if either drifts.
ROAD_TICK_HZ = 4
ROAD_COUNTDOWN_S = 10  # longer than the bus's: the road world takes a few seconds to load
ROAD_MAX_RIDERS = 30
ROAD_DEFAULT_KG = 75
ROAD_BIKE_KG = 9
ROAD_CRR = 0.004
ROAD_CDA = 0.32
ROAD_RHO = 1.225
ROAD_DRIVETRAIN = 0.975
ROAD_MAX_MS = 22
ROAD_MAX_DRIVE_N = 600
ROAD_CORNER_LAT_MS2 = 7
ROAD_CORNER_MIN_MS = 5.5
ROAD_BRAKE_MS2 = 2.5
ROAD_MAX_BRAKE_MS2 = 4
ROAD_CORNER_STEP_M = 5
ROAD_SPACING_M = 10
ROAD_SMOOTH_M = 100
ROAD_MAX_GRADE_PCT = 30
ROAD_MAX_STORED = 4000
ROAD_SMOOTH_PASSES = 2
# Points over which a circuit's closing gap is shared out (roadPath.ts CLOSE_PTS).
ROAD_CLOSE_PTS = 10
ROAD_UTURN_SHIFT_M = 3.5
ROAD_UTURN_BULB_M = 12
ROAD_LAPS_MAX = 99
ROAD_LAPS_MAX_M = 300_000
ROAD_DEFAULT_ROUTE = "nundah-crit"  # a race course: where a race on any other route moves
ROAD_DEFAULT_LAPS = 3
# Drafting: each moving rider ahead within DRAFT_REACH_M counts fully inside DRAFT_FULL_M and fades
# exponentially (e-fold every DRAFT_DECAY_M) beyond. The count picks the CdA saving from the host's level,
# a share per whole rider ahead, interpolated between and held at the last. Nobody drafts a rider slower
# than DRAFT_MIN_MS. "strong" is the default: 30% on one wheel, 50% on two, 95% deep in a pack of five.
DRAFT_FULL_M = 1.5
DRAFT_DECAY_M = 6.0
DRAFT_REACH_M = 30.0
DRAFT_LEVELS = {
    "off": [0.0],
    "realistic": [0.0, 0.25, 0.38, 0.47, 0.54, 0.6],
    "strong": [0.0, 0.3, 0.5, 0.7, 0.85, 0.95],
}
DRAFT_DEFAULT = "strong"
DRAFT_RACE_DEFAULT = "realistic"  # races default to the realistic draft (owner, 2026-12-14)
DRAFT_MIN_MS = 3.0
# Keep-together: distance covered is scaled by up to BAND_MAX either way, by how far the rider is from the
# middle of the group; nothing inside BAND_DEAD_M, all of it by BAND_FULL_M. The physics speed is untouched.
BAND_MAX = 0.2
BAND_DEAD_M = 15.0
BAND_FULL_M = 150.0
ROAD_LANES = (-2.3, -1.1)  # two abreast, in metres right of the centre line (we ride on the left)
ROAD_LATE_GAP_M = 5.0  # a late joiner starts this far behind the last rider still moving
ROAD_FINISH_GRACE_S = 600  # the ride ends this long after the first rider finishes, whoever is still out
ROAD_ABANDON_S = 600  # or after this many ride seconds with no human connected
ROAD_SEAT_HOLD_S = 300  # a rider who drops out still counts as in the ride this long (the end waits for them)
ROAD_BLIP_S = (
    15.0  # real seconds a dropped rider keeps their last 3 s power on the road (a Wi-Fi blip), then coasts
)
ROAD_STOPPED_MS = 0.5  # slower than this reads as stopped
# Road bots (`road_bots.py`, `bot_brain.py`). The host picks a grade; each grade is a row of Coggan's power
# profile (all-rounder W/kg): label, FTP (= CP), 5 s peak, and W' in J/kg. Archetypes scale it.
ROAD_BOT_GRADES = {
    "E": ("Easy", 1.7, 9.7, 150),
    "D": ("Beginner", 2.3, 11.6, 150),
    "C": ("Club", 3.0, 13.7, 180),
    "B": ("Strong", 3.7, 16.1, 210),
    "A": ("Racer", 4.5, 18.5, 240),
}
ROAD_BOT_GRADE_CUTS = ((4.2, "A"), (3.36, "B"), (2.625, "C"), (2.0, "D"))  # the room's median FTP W/kg
ROAD_BOT_DEFAULT_GRADE = "C"
ROAD_BOT_FORM = (0.98, 1.02)  # a bot's form on the day, drawn once per race
# Aggressiveness: scales how often bots attack, surge and follow, never how strong they are.
ROAD_BOT_AGG = {"calm": 0.35, "balanced": 1.0, "aggressive": 1.7, "chaos": 3.0}
ROAD_BOT_AGG_DEFAULT = "balanced"
# Archetypes: FTP, W' and 5 s multipliers, weight range, pull (share of CP at the front), turn length (s),
# sprint distance (m from the line, 0: never sprints), chance to follow a move, nicknames and one-liners.
ROAD_BOT_TYPES = {
    "sprinter": {
        "ftp": 0.92, "wp": 1.4, "p5": 1.18, "kg": (76, 90), "pull": 0.6, "turn": (5, 10),
        "sprint": (180, 250), "follow": 0.0,
        "nicks": ("the Fridge", "Big Unit", "Rocket", "the Ute"),
        "lines": ("Does no work until the sign. Then does all of it.",
                  "Has never seen the front before 200 m to go."),
    },
    "puncher": {
        "ftp": 0.97, "wp": 1.3, "p5": 1.08, "kg": (62, 72), "pull": 0.75, "turn": (10, 20),
        "sprint": (350, 450), "follow": 0.35,
        "nicks": ("Firecracker", "Mozzie", "Jack-in-the-box", "Stinger"),
        "lines": ("Attacks, regrets it, recovers, attacks again.", "Can't stand a quiet lap."),
    },
    "allrounder": {
        "ftp": 1.0, "wp": 1.0, "p5": 1.0, "kg": (66, 76), "pull": 0.8, "turn": (15, 30),
        "sprint": (250, 300), "follow": 0.1,
        "nicks": ("the Fox", "Steady", "Swiss Army", "Smooth"),
        "lines": ("Never starts it. Usually finishes it.",),
    },
    "rouleur": {
        "ftp": 1.04, "wp": 0.8, "p5": 0.88, "kg": (72, 85), "pull": 0.9, "turn": (20, 40),
        "sprint": (500, 700), "follow": 0.3,
        "nicks": ("Road Train", "the Tractor", "Long Haul", "Diesel"),
        "lines": ("Goes early, goes alone, goes again.",),
    },
    "climber": {
        "ftp": 1.06, "wp": 0.85, "p5": 0.85, "kg": (55, 64), "pull": 0.8, "turn": (10, 20),
        "sprint": (200, 200), "follow": 0.2,
        "nicks": ("Goat", "Featherweight", "Sherpa", "Twig"),
        "lines": ("Weighs nothing. Waits for the hill, then leaves.",),
    },
    "domestique": {
        "ftp": 1.02, "wp": 0.7, "p5": 0.85, "kg": (70, 84), "pull": 0.95, "turn": (20, 45),
        "sprint": (0, 0), "follow": 0.0,
        "nicks": ("Tow Truck", "Workhorse", "Sheepdog", "Shepherd"),
        "lines": ("Will tow you to the line. Won't be thanked.",),
    },
}  # fmt: skip
# Who rides: the first n of this list, cycled, so every field has a sprinter and a breakaway rider.
ROAD_BOT_MIX = (
    "sprinter", "rouleur", "puncher", "allrounder", "climber",
    "domestique", "puncher", "allrounder", "sprinter", "rouleur",
)  # fmt: skip
ROAD_BOT_NAMES = (
    "Raskolnikov", "Porfiry", "Svidrigailov", "Marmeladov", "Razumikhin", "Sonya", "Dunya", "Luzhin",
    "Oblomov", "Karamazov", "Myshkin", "Ahab", "Ishmael", "Gatsby", "Heathcliff", "Quixote", "Sancho",
    "Gogol", "Pushkin", "Tolstoy", "Chekhov", "Kafka", "Dickens", "Hemingway", "Elvis", "Bono", "Freddie",
    "Bowie", "Prince", "Cher", "Dolly", "Tina", "Kylie", "Barnesy", "Farnsy", "Madonna", "Bjork", "Sinatra",
    "Dylan", "Jagger", "Lennon", "Ringo", "Elton", "Aretha", "Beyonce", "Adele", "Shakira", "Iggy", "Ozzy",
    "Lemmy", "Slash", "Morrissey", "Cohen", "Cash", "Bocelli", "Pavarotti", "Lenin", "Khrushchev",
    "Trotsky", "Stalin", "Gorby", "Brezhnev", "Napoleon", "Churchill", "Castro", "Gough", "Hawkey",
    "Menzies", "Keating", "Thatcher", "Bismarck", "Garibaldi", "Caesar", "Cleopatra", "Nero", "Caligula",
    "Attila", "Genghis", "Rasputin", "Catherine", "Robespierre", "Lincoln", "Gandhi", "Sisyphus",
    "Nietzsche", "Zeno", "Diogenes", "Socrates", "Plato", "Aristotle", "Kant", "Hegel", "Marx", "Camus",
    "Sartre", "Kierkegaard", "Descartes", "Spinoza", "Hume", "Wittgenstein", "Confucius", "Machiavelli",
    "Voltaire", "Rousseau", "Seneca", "Epicurus", "Heraclitus", "Pythagoras", "Houdini", "Newton", "Darwin",
    "Archimedes", "Galileo", "Einstein", "Tesla", "Edison", "Curie", "Copernicus", "Freud", "Mozart",
    "Beethoven", "Picasso", "Dali", "Columbus", "Magellan", "Cook", "Ned",
)  # fmt: skip
# Once-per-race traits: a chance, or (lo, hi) for a uniform draw. Chances of a move scale with aggressiveness.
ROAD_BOT_TRAITS = {
    "early": 0.2,  # sprinter: goes EARLY_M longer
    "greedy": 0.5,  # sprinter: contests every points line
    "prime": 0.5,  # puncher, rouleur: contests the crit prime
    "marker": 0.5,  # all-rounder: follows moves (FOLLOW_MARKER) instead of sitting
    "surge_every": (60, 150),  # puncher: seconds between surges (divided by aggressiveness)
    "hill": 0.7,  # puncher: surges on climbs
    "late": 0.35,  # puncher: one hard attack late_s from the line
    "late_s": (60, 90),
    "attack": 0.7,  # rouleur: goes up the road once (an all-rounder: MOVER_P)
    "attack_at": (0.3, 0.8),  # ... at this share of the distance
    "retry": 0.5,  # ... and again if caught
    "climb": 0.35,  # climber: attacks each climb
    "patience": (20, 60),  # seconds at the front of a chase waiting for someone else to work
}
ROAD_BOT_EARLY_M = 120
ROAD_BOT_MOVER_P = 0.1
ROAD_BOT_FOLLOW_MARKER = 0.7
ROAD_BOT_SPRINTER_FOLLOW = 0.3  # a sprinter goes with a move only on the last lap, from close by
ROAD_BOT_GROUP_GAP_M = 10  # riders further apart than this are in different groups
ROAD_BOT_HOLD_M = 40  # a bot fights to hold the wheel it had until this far off it
ROAD_BOT_PASS_M = 3  # a wheel this far off the rider ahead of it is losing contact: go past it
ROAD_BOT_REACT_M = 25  # only riders this close to a move decide whether to go with it
ROAD_BOT_WBAL_CAP_S = 20  # the power cap is CP + W'bal / this
ROAD_BOT_READ = 0.25  # share of the wheel's speeding up or slowing a following bot matches as it happens
ROAD_BOT_SPRINT_FADE_S = 8
ROAD_BOT_WHEEL_M = 1.0  # bots sit this far behind the wheel (two abreast, so a bike length)
ROAD_BOT_TAU_S = 3.0  # matching closes a speed difference over this long
ROAD_BOT_CLOSE_MS = 1.2  # and closes a gap to the wheel at up to this much faster
ROAD_BOT_DROP = (0.05, 15, 8)  # gives up with W'bal under this share, this many metres off, growing this long
ROAD_BOT_DROPPED_X = 0.85
ROAD_BOT_REGROUP_S = 10  # a dropped bot alone eases up for a rider this close behind
ROAD_BOT_REJOIN = 0.5  # a dropped bot rides with others again once W'bal is back to this share
ROAD_BOT_FRESH = 0.6  # W'bal share needed to start or follow a move
ROAD_BOT_SWING = (0.6, 4)  # after a turn: this share of CP for at least this long, until passed
ROAD_BOT_CHASE = (1.0, 0.01, 1.35, 0.5)  # a chase turn: x CP, + this per s of gap, at most; turns this short
ROAD_BOT_REGAIN_S = 10  # a group split from a bigger one less than this far ahead chases at once
ROAD_BOT_HUMAN_CHASE = (0.75, 0.05)  # a person up the road: patience x this, chase turns + this x CP
ROAD_BOT_SOFT = (
    0.7,
    4,
)  # an unwilling rider at the front soft-pedals this share of CP this long, then swings
ROAD_BOT_MOVE_UP_MS = 1.0  # a willing chaser moves up the bunch this much faster than its wheel
ROAD_BOT_BREAK_X = 1.0
ROAD_BOT_SIT_UP_S = 3  # a break sits up when the bunch is this close
ROAD_BOT_DOM_CHASE_S = 6  # a domestique chases a gap bigger than this while its sprinter is with it
ROAD_BOT_SPRINTER_CHASE = (0.12, 180)  # a sulky sprinter's chance to close a growing gap, inside this many s
# Moves: the jump that opens any move (x CP, s), an attack (x CP, s), a puncher's surge (x CP, s lo, s hi),
# a climber's attack (x CP), a rouleur's late flyer (chance, m before the finale's build).
ROAD_BOT_ATTACK = {
    "jump": (2.0, 8),
    "attack": (1.25, 60),
    "surge": (1.6, 15, 25),
    "climb": 1.25,
    "flyer": (0.3, 300),
    # A late attack or flyer: no later than s out, W' share left, x CP for this many s, then W'bal paced out
    # to the line; a puncher saves itself for it from s out.
    "late": (45, 0.35, 1.6, 20, 300),
}
ROAD_BOT_CLIMB = (4.0, 300, 0.4)  # a climber goes on climbs steeper than %, this long, in the last share
ROAD_BOT_ATTACK_POS_M = 20  # moves start within this of the front of the group
# Terrain. A climb: this % or more, dips of up to this many points bridged, rising m over at least m.
ROAD_BOT_HILL_MIN = (2.0, 3, 6.0, 100)
# On a climb: x CP plus a share of W'bal spread over the seconds to the crest (at least PUSH_LEAST_S),
# and a ramp steeper than the climb's mean at no more than ramp x those watts. The bunch starts at
# PUSH_EARLY and eases into its course's push (by the square of the share of the race gone, full at the
# last value). A circuit's many laps keep it near tempo; a road race saves itself early, goes hard late.
ROAD_BOT_PUSH_EARLY = (0.8, 0.0, 1.0)  # x CP, W'bal share, ramp x
ROAD_BOT_PUSH = {
    "circuit": (0.9, 0.1, 1.0, 0.6),
    "road": (1.2, 1.0, 1.3, 0.7),
}  # ... and by this share of the race
ROAD_BOT_PUSH_LEAST_S = 20
ROAD_BOT_CIRCUIT_M = 5000  # a lap shorter than this makes a circuit
ROAD_BOT_GEAR_MS = 2.5  # a climb is ridden no slower than this (bottom gear) while W'bal lasts
# Coast below this %, or downhill above this m/s; ease to this share of a flat turn downhill.
ROAD_BOT_COAST = (-3.0, 12.5, 0.5)
ROAD_BOT_CREST_M = 150  # the last this many metres of a climb are its crest
ROAD_BOT_CORNER = 1 / 40  # a corner: curvature above this (1/m)
ROAD_BOT_EASE_S = 20  # the bunch eases for this long after catching a move
# The finale (`bot_terrain.wind_up`): the front of a bunch with nobody up the road builds from lo to hi x CP
# over the last lap (kept within these metres), rides hard x CP this far before the kick, and from the kick
# everyone with a sprint goes. The kick is the exit of the last bend turning this many degrees within m,
# looked for this far back, kept in range. A group further ahead than reach_s is out of reach: the bunch
# then sprints for the places from each bot's own distance.
ROAD_BOT_FINALE = {
    "build": (1.0, 1.6, 1200, 3000),
    "hard": (1.6, 250),
    "bend": (60, 60, 1000),
    "kick": (150, 350),
    "reach_s": 3,
}
# How decisive a grade's finale is: the chance a sprinter (or a domestique) moves up to this rank in its group
# for the sprint, and how far each bot's kick strays ((1 + order) / 2 to (3 - order) / 2 times the kick).
ROAD_BOT_ORDER = {"E": 0.3, "D": 0.45, "C": 0.6, "B": 0.75, "A": 0.9}
ROAD_BOT_PLACE = {"sprinter": 2, "domestique": 0}
ROAD_BOT_LEADOUT = 0.1  # a domestique on the front in the finale pulls until W'bal is down to this share
ROAD_BOT_SPRINT_SPEND = 0.35  # a sprint spends W'bal over this share of the time to the line, then fades
ROAD_BOT_HUMAN_ATTACK_X = 1.5  # a person above this share of FTP is on the attack
ROAD_BOT_CAD = 88
ROAD_BOT_HR = (0.55, 0.3, 0.15)  # fake HR as a share of max: base, + this times P/CP, + this as W'bal empties
# The start grid: rows this far apart, this many across at these lanes.
ROAD_GRID_ROW_M = 2.0
ROAD_GRID_LANES = (-3.4, -2.3, -1.2, -0.1)
# Road races (`modes/race.py`): a race ends when every human present is home and the podium is full, or this
# long after the first rider home.
RACE_GRACE_S = 180
RACE_PODIUM = 3
POINTS = (5, 3, 2, 1)  # points race: the first four across each lap's line
POINTS_LAST_X = 2  # the last lap's sprint is worth this many times as much
POINTS_WARN_M = 400  # the bell and banner go this far before each sprint line
HANDICAP_FTP_X = 0.85  # handicap starts: riding this share of FTP, everyone would reach the line together
HANDICAP_SHARE = (0.6, 1.0)  # the host's room share and per-rider overrides stay in this range
HANDICAP_MAX_S = 6 * 3600  # stop estimating a ride time after this long (a stall on a wall)
CRIT_PRIME_AT = (0.4, 0.6)  # a crit's prime is the line at the end of a random lap in this share of the laps
# Segment efforts (free ride): the longest time and trace accepted, efforts per post, rows per leaderboard.
EFFORT_MAX_S = 24 * 3600
EFFORT_TRACE_MAX = 6000
EFFORT_BATCH_MAX = 500
LEADERBOARD_ROWS = 10

# Held titles: an award winner takes its title from whoever had it; lobbies show it until it moves.
TITLES = {
    "Fell Off King": "👑 Fell Off King",
    "Roadblock MVP": "🔨 Roadblock MVP",
}

CREW_GAMES = ("bus", "watch")  # the crew games a lobby can pick (`session.MODES`)
# A game's workout when the host switches to it from a plan made for the other: a bus run, or a steady ride.
GAME_PLAN = {"bus": "bus-crew-45", "watch": "z2-45"}
# Watch Party: queue length, the biggest remote jump (s), a pretend speed for the results' distance (m/s)
# and the reactions anyone can float over the video.
WATCH_QUEUE_MAX = 20
WATCH_SEEK_MAX = 600
WATCH_SPEED = 8.0
WATCH_EMOJI = ("😂", "🔥", "😱", "👏", "🥵", "💀")
