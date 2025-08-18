# DRS Dashboard (Fan Project)

Lightweight Formula 1 fan dashboard built with **pure HTML, CSS & vanilla JavaScript** (no build tools, no frameworks). It now uses **only the [OpenF1 API](https://openf1.org/)** for all data.

## What It Shows

- Live race positions (latest snapshot from OpenF1 `position` endpoint)
- Last race classification (reduced from same live data when available / last race session)
- Upcoming race card + season race list (derived from OpenF1 sessions)
- Session timeline for the selected / recent race
- Driver directory (search + nationality filter) using OpenF1 `drivers` endpoint
- Settings: auto‑refresh interval, response caching, compact mode, theme toggle (dark/light)

> Disclaimer: This is a fan/educational project. OpenF1 data availability/freshness varies by event and session. Real-time granularity depends on upstream updates.

## Features

| Area | Description |
| ---- | ----------- |
| Overview | Live positions + last race classification + next race + season list + session timeline. |
| Race | Current / upcoming session list and live timing table. |
| Drivers | Searchable/filterable driver directory. |
| Settings | Auto refresh, caching toggle, compact UI, theme, enhancement roadmap. |

## Tech Stack

- Plain HTML5 structure
- Modern CSS (custom properties, responsive grid, dark/light theme, reduced motion respect)
- Vanilla ES2020+ JavaScript (IIFE pattern, no build step)
- In‑browser fetch + minimal caching Map

## Getting Started

Just open `index.html` in a modern browser (Chrome, Edge, Firefox, Safari). No server required.

### Optional: Simple Dev Server (for caching control)

Mac/Linux (Python 3):
```
python3 -m http.server 8080
```
Then visit http://localhost:8080/

## Project Structure

```
index.html    # Main application shell
styles.css    # All styles (dark + light theme)
script.js     # Fetching, state, rendering logic
README.md     # This file
```

## Learning Goals (Why This Project)

- Practice DOM manipulation & state without frameworks
- Work with a real-world public API (XML parsing -> JS objects)
- Organize code for readability (separation by feature groups)
- Implement accessibility considerations (aria-live, roles, focus states)
- Add progressive enhancements (theme, reduced motion, caching)

## OpenF1 Endpoints Used

All JSON:

- `/v1/sessions?year={year}` → Build season race/session list
- `/v1/position?session_key={key}` → Live positions & classification snapshot
- `/v1/drivers?year={year}` → Driver metadata

Session keys are inferred by selecting a live race session if active, else the most recent past race.

## Extending Ideas

- Add stint / tyre evolution panel (OpenF1 stints & tyres endpoints)
- Sector time delta sparklines (SVG inline)
- Qualifying session view & best laps comparison
- Driver vs driver comparison mode
- Persist multiple seasons & allow switching
- PWA offline shell & install prompt
- Export snapshots (CSV / JSON) for analysis

## Accessibility

- Semantic headings & landmarks
- `aria-live` regions for updated data
- High-contrast focus outline (custom property `--focus`)
- Reduced motion respected
- Keyboard navigable tabs

## Performance Notes

- Optional caching layer (in‑memory Map) behind a user toggle
- DOM constructed off‑document before insertion for tables
- Minimal dependencies → fast cold load
- Auto refresh throttled by interval setting (min 5s)

## License / Disclaimer

Fan-made, non-commercial educational project. All F1 related marks belong to their respective owners. Data courtesy of the OpenF1 community API; subject to its availability and terms.

---
Enjoy and keep iterating 🏎️
