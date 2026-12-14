"""Message schemas (see docs/protocol.md)."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, TypeAdapter, field_validator

from .avatars import clean_look
from .config import HANDICAP_SHARE

Tier = Literal["hard", "medium", "easy"]
Grade = Literal["FAIL", "HIT", "GREAT", "MEGA", "LEGEND"]


class Join(BaseModel):
    t: Literal["join"]
    name: str = Field(max_length=24)
    ftp: int = Field(ge=50, le=600)
    tier: Tier
    look: dict[str, str] = Field(default_factory=dict)
    sim: bool = False  # on the simulated trainer

    @field_validator("look", mode="before")
    @classmethod
    def body_only(cls, look: object) -> object:
        """Only the body travels: an old client's sash, hat, outfit, bike, horn or bus parts are dropped."""
        return {k: v for k, v in look.items() if k == "body"} if isinstance(look, dict) else look

    @field_validator("look")
    @classmethod
    def checked_body(cls, look: dict[str, str]) -> dict[str, str]:
        """A rider's body rides in the look; one that isn't valid is dropped (they show their default)."""
        return clean_look(look)


class Watch(BaseModel):
    t: Literal["watch"]


class Setup(BaseModel):
    t: Literal["setup"]
    plan: str


class Bots(BaseModel):
    t: Literal["bots"]
    n: int = Field(ge=0, le=29)
    grade: Literal["E", "D", "C", "B", "A"] | None = None  # road: the bots' grade (left out keeps the room's)
    agg: Literal["calm", "balanced", "aggressive", "chaos"] | None = None


class Campaign(BaseModel):
    """Host: this bus ride is the crew's next campaign leg (armour carries over), or a one-off."""

    t: Literal["campaign"]
    on: bool


class Difficulty(BaseModel):
    t: Literal["difficulty"]
    level: Literal["easy", "normal", "hard", "nightmare"]


class Game(BaseModel):
    t: Literal["game"]
    game: str = Field(max_length=20)  # "bus" or "watch"; an old client's other games are refused


class RoadSetup(BaseModel):
    t: Literal["road"]
    route: str = Field(max_length=60)
    laps: int = Field(default=1, ge=1, le=99)
    style: Literal["social", "race"] = "social"
    together: bool | None = None
    draft: Literal["off", "realistic", "strong"] | None = None  # None keeps the room's drafting
    game: str | None = Field(default=None, max_length=20)  # a name in `RULES`; None keeps the room's game
    rev: bool = False  # ride a baked route in reverse
    finish: str | None = Field(default=None, max_length=40)  # a named finish (pack 2.5); None: the start


class Share(BaseModel):
    """Host, handicap: the room's effort share, or one rider's (`share` None clears their override)."""

    t: Literal["share"]
    id: str | None = Field(default=None, max_length=64)
    share: float | None = Field(default=None, ge=HANDICAP_SHARE[0], le=HANDICAP_SHARE[1])


class Start(BaseModel):
    t: Literal["start"]


class End(BaseModel):
    t: Literal["end"]


class TierMsg(BaseModel):
    t: Literal["tier"]
    tier: Tier


class Data(BaseModel):
    t: Literal["data"]
    p: float = Field(ge=0, le=3000)
    w: float = Field(ge=0, le=3000)
    cad: float = Field(ge=0, le=250)
    s: float | None = Field(default=None, ge=0, le=1)
    hr: int | None = Field(default=None, ge=0, le=250)
    hrp: float | None = Field(default=None, ge=0, le=1.5)
    sim: bool = False  # the simulator was used at some point this ride


class Sprint(BaseModel):
    t: Literal["sprint"]
    blk: int
    dur: float
    avg: float
    pct: float
    grade: Grade
    combo: int = 0


class TrainerMode(BaseModel):
    """Host: everyone on ERG, everyone on gears, or each rider chooses (`choose`)."""

    t: Literal["trainers"]
    mode: Literal["erg", "gears", "choose"]


class Erg(BaseModel):
    """The rider's trainer mode: ERG holds the target, off means virtual gears. Shown to the crew."""

    t: Literal["erg"]
    on: bool


class Ready(BaseModel):
    """A guest in the lobby says they are ready (or not). Shown on their seat; cleared after each ride."""

    t: Literal["ready"]
    on: bool


class Act(BaseModel):
    """A rider's input to the crew game: an emoji, a card, a choice, a vote. The game reads `k`."""

    t: Literal["act"]
    k: str = Field(min_length=1, max_length=24, pattern=r"^[a-z0-9_]+$")
    v: bool | int | float | Annotated[str, Field(max_length=300)] | None = (
        None  # long enough for a video link
    )


ClientMsg = TypeAdapter(
    Annotated[
        Join
        | Watch
        | Setup
        | RoadSetup
        | Share
        | Bots
        | Difficulty
        | Campaign
        | Game
        | Start
        | End
        | TierMsg
        | Data
        | Sprint
        | Erg
        | TrainerMode
        | Ready
        | Act,
        Field(discriminator="t"),
    ]
)


class RiderTick(BaseModel):
    name: str
    tier: Tier
    tgt: int | None
    w: float
    cad: float
    s: float | None
    st: Literal["riding", "fell", "spectator"]
    hr: int | None = None
    hrp: float | None = None
    erg: bool = True
    ask: dict | None = None  # the game's question to this rider; answered with an `act` of its `k`


class Bus(BaseModel):
    speed: float
    dist: float
    armour: float
    gap: float
    sync: bool
    tune: bool
    rb: float | None
    combo: int
    nitro: float = 0
    boost: bool = False
    streak: float = 0
    next: str = "drop"
    gunship: bool = False


class Fx(BaseModel):
    k: str
    text: str | None = None
    id: str | None = None


class RideStatsMsg(BaseModel):
    """A rider's ride so far: FTP, weight (None unset), average and normalised watts, share of scored time
    on target (None before any), kJ and falls."""

    ftp: int
    kg: float | None
    avg: int
    np: int
    on: float | None
    kj: float
    falls: int


class Tick(BaseModel):
    t: Literal["tick"] = "tick"
    el: float
    i: int
    bel: float
    ev: str
    riders: dict[str, RiderTick]
    bus: Bus
    fx: list[Fx]
    load: float = 1.0  # targets of riders still on the bus are multiplied by this while others have fallen
    stats: dict[str, RideStatsMsg] | None = None  # the ride so far, once a second at most
    game: dict | None = None  # the crew game's own state (a watch party's video and queue)
    hold: bool = False  # the game has stopped the clock (a watch party paused by its driver)
