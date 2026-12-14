# Asset credits

No external assets yet. All models (bus, riders, zombies, props, roadblock) are procedural
Three.js primitives, and all sounds are synthesised with WebAudio, so there is nothing to license.
When CC0 packs (Kenney, Quaternius, KayKit) are added, record each here with source URL and licence.

## Route data

- Road geometry: OpenStreetMap contributors, Open Database Licence (ODbL) 1.0. https://www.openstreetmap.org/copyright
- Elevation: NASA Shuttle Radar Topography Mission (SRTM), public domain. https://www.earthdata.nasa.gov/data/instruments/srtm
- LiDAR elevation (Queensland routes): includes material © State of Queensland and © Commonwealth of Australia (Geoscience Australia), Creative Commons Attribution 4.0. Resampled to a 10 m grid and cut to the route. Approved by the owner 2026-11-15. https://www.qld.gov.au/environment/land/title/maps/elevation
- LiDAR elevation (other states): Geoscience Australia, Digital Elevation Model derived from LiDAR 5 m grid, Creative Commons Attribution 4.0, modified as above. Approved 2026-11-15.
- Baked route packs (`client/public/packs/`, from cranky-routes): every model in the tiles (trees, houses, props, and Lakeside's raceway kit: tyre walls, armco, sponsor boards with invented names, grandstand, finish gantry and boards; Muzz's clubhouse with its viewing deck and small stand; the farm kit on Darren Smith and Metros: fences, gates, cattle grids, mailboxes, sheds, rain tanks, hay bales, windmills) is made in code in cranky-routes, CC0 (its `kit/CREDITS.md`). Each pack's data credits are in `content/routes/credits.json` and shown on the free-ride setup screen.
- Land cover (planned): ESA WorldCover 10 m, © ESA WorldCover project, contains modified Copernicus Sentinel data, Creative Commons Attribution 4.0. Approved 2026-11-15.

## Strava brand assets (not CC0)

Used under Strava's API brand guidelines (https://developers.strava.com/guidelines/), for the Strava integration only, unchanged.

- `strava/btn_strava_connect_with_orange.svg`: "Connect with Strava" button, from `1.1-Connect-with-Strava-Buttons.zip` on that page.
- `strava/api_logo_cptblWith_strava_horiz_white.svg`: "Compatible with Strava" mark, from `1.2-Strava-API-Logos.zip` on that page.
