# Sohrai v2 upgrade: test record

Real runs only: date, commit, command, result. A check that was not run is not listed as passed.

| Date | Commit | Command | Result |
|---|---|---|---|
| 18 Dec | `eb5fdf4` | `npm test` | green, 859 checks |
| 18 Dec | `ad90105` | weather, weather-ui, sports, sports-ui, offline, loadorder, landscape, gatherings-ui, routes-ui, farm-ui, house-ui, rides, courtyard, counts, settings, homeshift, ring, calls | green |
| 18 Dec | `ad90105` | sports-online, online, online-ui against local Worker | green |
| 18 Dec | `ad90105` | shared.mjs against local Worker | 2 failed (drum relay); same on `eb5fdf4` |
| 18 Dec | `bfc817b` | landscape, sports-ui, offline, homeshift | green |
