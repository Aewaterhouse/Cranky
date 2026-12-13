"""MGA (GDA2020 transverse Mercator) zones to and from latitude and longitude, for route packs."""

import math


def zone_of(meta: dict) -> int:
    """The pack's MGA zone from `crs` (2.3, e.g. EPSG:7855 is zone 55); older packs are zone 56."""
    return int(meta.get("crs", "EPSG:7856")[-2:])


def origin_of(meta: dict) -> list[float]:
    """The pack origin in its own zone (2.3 `origin`), never `origin_mga56` when `origin` is there."""
    return meta.get("origin", meta["origin_mga56"])


def mga_to_lat_lon(e: float, n: float, zone: int = 56) -> tuple[float, float]:
    """Inverse transverse Mercator, an MGA zone (GRS80), good to millimetres."""
    a, f, k0 = 6378137.0, 1 / 298.257222101, 0.9996
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    x, y = e - 500000.0, n - 10000000.0
    m = y / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p = (
        mu
        + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu)
        + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu)
        + (151 * e1**3 / 96) * math.sin(6 * mu)
        + (1097 * e1**4 / 512) * math.sin(8 * mu)
    )
    s, c, t = math.sin(p), math.cos(p), math.tan(p)
    n1 = a / math.sqrt(1 - e2 * s * s)
    t1, c1 = t * t, ep2 * c * c
    r1 = a * (1 - e2) / (1 - e2 * s * s) ** 1.5
    d = x / (n1 * k0)
    lat = p - (n1 * t / r1) * (
        d**2 / 2
        - (5 + 3 * t1 + 10 * c1 - 4 * c1**2 - 9 * ep2) * d**4 / 24
        + (61 + 90 * t1 + 298 * c1 + 45 * t1**2 - 252 * ep2 - 3 * c1**2) * d**6 / 720
    )
    lon = (
        d
        - (1 + 2 * t1 + c1) * d**3 / 6
        + (5 - 2 * c1 + 28 * t1 - 3 * c1**2 + 8 * ep2 + 24 * t1**2) * d**5 / 120
    ) / c
    return math.degrees(lat), zone * 6 - 183 + math.degrees(lon)


def lat_lon_to_mga(lat: float, lon: float, zone: int = 56) -> tuple[float, float]:
    """Forward transverse Mercator, an MGA zone, by inverting `mga_to_lat_lon` with Newton steps."""
    e, n = (
        500000.0 + (lon - (zone * 6 - 183)) * 111320 * math.cos(math.radians(lat)),
        10000000.0 + lat * 110574,
    )
    for _ in range(6):
        la, lo = mga_to_lat_lon(e, n, zone)
        e += (lon - lo) * 111320 * math.cos(math.radians(lat))
        n += (lat - la) * 110574
    return e, n
