# Roulette Intelligence Agent

A browser-based European roulette workspace for recording spin results, importing historical CSV/JSON data, and evaluating numerical-range selection rules with walk-forward backtesting. Data is processed locally in the browser; the dashboard is designed for descriptive analysis, not betting recommendations or predictions.

## Requirements

- Node.js 20+
- npm

## Install

```bash
npm install
```

## Run in development

Open two terminal windows from the repository root.

Terminal 1 — API and SQLite:

```bash
npm run dev
```

Terminal 2 — React dashboard:

```bash
npm run dev:web
```

Open the dashboard at **http://localhost:5173**. The dashboard now runs its data and analysis engine locally in the browser; no API server is required.

## Production build and run

```bash
npm run build
npm start
```

Open **http://localhost:3000**. The Express server serves the compiled dashboard from `web-dist` as well as the API.

SQLite data is stored in `data/roulette.sqlite` by default. Set `DATABASE_PATH` to change the database location and `PORT` to change the API port.

## Dashboard features

- Create and switch between local roulette sessions.\n- Choose persistent IndexedDB storage or temporary in-memory session storage.\n- Keep persistent history on the same browser/device across browser restarts; temporary data is cleared when the page is refreshed or closed.\n- Clear persistent browser data with an explicit confirmation.
- Record individual spin results from 0 to 36.
- Import CSV or JSON spin history.
- View observed number frequencies and recent results.\n- Rank an exploratory next-spin shortlist using recent frequency, historical transitions after the latest pocket, and physical wheel proximity. Scores are relative ranking points, not probabilities.
- Compare observed even/odd, red/black, and first/second/third dozen rates with theoretical European roulette probabilities.
- Identify the five hottest and five coldest pockets in the selected session, with observed and theoretical frequencies.
- Explore a circular European wheel view with physical pocket order, sector map, latest-neighbour highlighting, and recent-frequency candidate highlighting.
- Use a thumb-friendly mobile shortcut dock, compact session list, and horizontally scrollable analysis tables.
- Analyse the four standard European wheel sectors in English: Neighbours of Zero, Thirds of the Wheel, Orphans, and Zero Game. French names are retained as alternate labels.
- View observed sector hit rates against each sector's theoretical pocket-count baseline.
- Adjust the physical wheel-neighbour radius around the latest result.
- Compare walk-forward neighbour hit rates for radii 0–18 across the last 120 spins, last 500 spins, and all history.
- Undo the latest recorded spin.
- Run walk-forward numerical-range backtests.
- Compare observed hit rate with the theoretical range baseline.

## API

All endpoints are prefixed with `/api`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Health and roulette configuration |
| POST | `/sessions` | Create a session |
| GET | `/sessions` | List sessions and spin counts |
| GET | `/sessions/:sessionId` | Read a session and its spins |
| POST | `/sessions/:sessionId/spins` | Add one or many spin results |
| DELETE | `/sessions/:sessionId/spins/:spinId` | Delete a specific spin |
| POST | `/sessions/:sessionId/undo` | Undo the latest spin |
| GET | `/sessions/:sessionId/stats` | Read basic session statistics |
| GET | `/sessions/:sessionId/sectors?radius=2` | Analyse French wheel sectors and latest physical neighbours |
| GET | `/sessions/:sessionId/neighbour-performance` | Compare physical neighbour radii with theoretical baselines across recent and full-history windows |
| POST | `/sessions/:sessionId/import` | Import CSV or JSON spin history |
| POST | `/sessions/:sessionId/backtest` | Run a walk-forward numerical-range backtest |

### Import historical results

Import accepts up to 100,000 results per request. The dashboard accepts files up to 4 MB, and the API writes validated results in batches of 500 to avoid a large response payload. CSV can be a single column or comma-separated sequence. A CSV header named `number`, `result`, or `spin` is supported. JSON can be an array of numbers/objects with a `number` field, or an object containing a `spins` or `results` array. Every value must be an integer from 0 through 36.

CSV example:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/import \
  -H 'Content-Type: application/json' \
  -d '{"format":"csv","data":"number\\n0\\n17\\n36"}'
```

JSON example:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/import \
  -H 'Content-Type: application/json' \
  -d '{"format":"json","data":[0,17,36,12,8]}'
```

### Walk-forward backtesting

The engine chooses the contiguous numerical range of the requested size that appeared most often in prior spins, then tests that selected range against the next spin. It repeats through the session without using future spins to choose a range. Ties choose the lowest starting number. Numerical ranges do not wrap from 36 to 0.

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/backtest \
  -H 'Content-Type: application/json' \
  -d '{"rangeSize":12,"minHistorySpins":37,"rollingWindow":50}'
```

The response includes observed hit rate, theoretical baseline (`rangeSize / 37`), expected hits under that baseline, difference from baseline, longest miss streak, rolling hit rates, and selected-range counts.

## Tests

```bash
npm test
npm run build
```

### Wheel sectors

The sector analysis uses the European wheel order. The three main sectors (Neighbours of Zero, Thirds of the Wheel, and Orphans) cover all 37 pockets without overlap. Zero Game is a separate 7-pocket group that overlaps Neighbours of Zero. The French names Voisins du Zéro, Tiers du Cylindre, Orphelins, and Jeu Zéro are retained as alternate labels. Petite Série, Small Series, and 5/8 Series are alternate names for Thirds of the Wheel, not additional groups. The sector endpoint accepts `radius` from 0 to 18 (default 2) to return that many physical wheel neighbours on either side of the latest number, including the latest number itself. The neighbour-performance endpoint uses a walk-forward check: each previous spin defines a physical wheel window and the next spin is checked against it. It reports all radii across the last 120, last 500, and full-history windows. The radius with the largest observed excess over its own theoretical baseline is highlighted for exploration only; comparing many radii creates selection bias and does not establish future predictive value.

## Statistical and data-source boundaries

A fair European roulette wheel gives each pocket a 1/37 chance on each spin. A numerical range of N pockets has a theoretical hit probability of N/37. Historical frequency does not make a number due or establish an increased chance on the next spin. A backtest result above the theoretical baseline on one sample does not prove a persistent edge.

The importer reads user-supplied data. The project does not scrape casino websites, automate casino accounts, or bypass provider restrictions. Provider-specific collection should use an authorised export or API where available.


## Streak metrics

The numerical range backtest reports both the longest consecutive hit (win) streak and longest consecutive miss streak in its evaluated sequence. Wheel neighbour performance reports the longest hit and miss streak for each tested physical-wheel radius and history window. A hit means the next recorded spin landed inside the selected numerical range or physical wheel window, respectively; these are historical descriptions, not forecasts.


## Physical spin timing assumptions

The dashboard includes an exploratory fixed timing profile: the previous winning pocket is used as the next rotor starting reference; wheel and ball starting positions and directions are assumed repeatable/consistent; the betting window is 30 seconds; ball release is assumed around 25 seconds; and settlement is shown as 10, 12.5, and 15 seconds after release. RPM is intentionally unknown. Because the angular speeds are not measured, the profile does not calculate a landing pocket or claim predictive accuracy. The displayed previous and latest outcomes are recorded results only.


### Pictorial landing estimate

The dashboard highlights the seven most frequent pockets in the latest 120 recorded outcomes on the circular European wheel. The 35 s, 37.5 s, and 40 s settlement scenarios share the same frequency-ranked shortlist because the project does not have wheel or ball angular-speed measurements; timing alone cannot calculate a landing pocket. Treat this as a descriptive visualisation, not a physical prediction or betting signal.


The walk-forward analysis also reports the four fixed wheel sectors (Neighbours of Zero, Thirds of the Wheel / Tiers du Cylindre / Petite Série / 5/8 Series, Orphans, and Zero Game) over the last 120, last 500, and all-history windows. Each next spin is checked against each predefined group; Zero Game overlaps Neighbours of Zero, so the four hit rates are not additive.


### Conditional number transitions

The dashboard can analyse what immediately followed a selected pocket (for example, 5) in the recorded sequence. It counts every occurrence with a subsequent spin, ranks the next pockets, finds the most frequent contiguous numerical range of a selected size, and reports the four French sector frequencies. The result is a descriptive conditional-history analysis; it does not change the 1/37 theoretical probability of any next pocket on a fair wheel.


## Browser storage and deployment

The dashboard uses a browser-side data adapter. **Persistent** mode stores sessions and spins in IndexedDB and survives browser restarts on the same browser profile/device. **Temporary** mode stores data in memory and clears it when the page is refreshed or closed. The two modes are isolated; switching modes does not copy data between them. Use CSV/JSON import to load history into either mode. The Export session button downloads the active session as JSON. Browser data is not synchronised across devices. Existing SQLite history from earlier versions is not migrated automatically; export it before switching to the browser-only dashboard and import the results into a browser session.

For Vercel, import this GitHub repository and configure:
- Framework preset: Other
- Build command: `npm run build:web`
- Output directory: `web-dist`
- Install command: `npm install`

The deployed site is static; no server or hosted database is required for dashboard operation.
