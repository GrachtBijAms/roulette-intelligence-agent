# Roulette Intelligence Agent — Phase 2

A local TypeScript API for collecting European roulette spin results, importing historical CSV/JSON data, and evaluating a transparent walk-forward numerical-range strategy. It does not make betting recommendations or claim to predict independent roulette outcomes.

## Requirements

- Node.js 20 or newer
- npm

## Setup

```bash
npm install
cp .env.example .env # optional; defaults work without this
npm run dev
```

The API starts at `http://localhost:3000`. SQLite data is stored in `data/roulette.sqlite` by default. Set `DATABASE_PATH` to change the database location and `PORT` to change the server port.

## API

All routes are prefixed with `/api`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Health and roulette configuration |
| POST | `/sessions` | Create a session |
| GET | `/sessions` | List sessions and spin counts |
| GET | `/sessions/:sessionId` | Read a session and its spins |
| POST | `/sessions/:sessionId/spins` | Add one or many spin results |
| DELETE | `/sessions/:sessionId/spins/:spinId` | Delete a specific spin |
| POST | `/sessions/:sessionId/undo` | Undo the latest spin |
| GET | `/sessions/:sessionId/stats` | Read basic session statistics |\n| POST | `/sessions/:sessionId/import` | Import CSV or JSON spin history |\n| POST | `/sessions/:sessionId/backtest` | Run walk-forward numerical-range backtest |

### Examples

Create a session:

```bash
curl -X POST http://localhost:3000/api/sessions \
  -H 'Content-Type: application/json' \
  -d '{"name":"Friday evening"}'
```

Copy the returned session `id`, then add one result:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/spins \
  -H 'Content-Type: application/json' \
  -d '{"number":17}'
```

Add several results in the order they occurred:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/spins \
  -H 'Content-Type: application/json' \
  -d '{"numbers":[0,32,15,19,4]}'
```

Read history:

```bash
curl http://localhost:3000/api/sessions/SESSION_ID
```

Undo the latest result:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/undo
```

Get basic statistics:

```bash
curl http://localhost:3000/api/sessions/SESSION_ID/stats
```

## Validation and data integrity

- European roulette accepts integer results from 0 through 36, inclusive.
- Batch entry accepts 1–500 results and is transactional: a failed batch is not partially saved.
- Each session has its own sequential spin history.
- Deleting a spin compacts the sequence numbers while preserving the order of the remaining spins.
- SQLite foreign keys and constraints protect stored data.

## Tests and build

```bash
npm test
npm run build
```

## Phase 1 boundary

This phase stores and manages observations only. Frequency analysis, range ranking, wheel-sector calculations, backtesting, and the React dashboard are subsequent phases. A fair roulette wheel gives each pocket a 1/37 chance on each spin; historical frequency does not make a number due or establish an increased chance on the next spin.

## Historical import

Import accepts up to 5,000 results per request. CSV can be a single column or a comma-separated sequence. A CSV header named `number`, `result`, or `spin` is supported. JSON can be an array of numbers/objects with a `number` field, or an object containing a `spins` or `results` array. Every value must be an integer from 0 to 36; validation completes before the import is written.

CSV example:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/import \\
  -H 'Content-Type: application/json' \\
  -d '{"format":"csv","data":"number\\n0\\n17\\n36"}'
```

JSON example:

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/import \\
  -H 'Content-Type: application/json' \\
  -d '{"format":"json","data":[0,17,36,12,8]}'
```

## Walk-forward backtesting

The backtest chooses the contiguous numerical range of the requested size that appeared most often in prior spins, then tests that selected range against the next spin. It repeats this process through the session without using future spins to choose a range. Ties are resolved by choosing the lowest starting number. Numerical ranges do not wrap from 36 to 0.

```bash
curl -X POST http://localhost:3000/api/sessions/SESSION_ID/backtest \\
  -H 'Content-Type: application/json' \\
  -d '{"rangeSize":12,"minHistorySpins":37,"rollingWindow":50}'
```

The response includes hit rate, theoretical baseline (`rangeSize / 37`), expected hits under that baseline, difference from baseline, longest miss streak, rolling hit rates, and how often each selected range was used. The default warm-up is 37 historical spins. Use at least 38 recorded spins with the defaults.

**Interpretation:** This is a descriptive test of one simple range-selection rule. European roulette spins are independent under the fair-wheel model; a historical hit rate above the theoretical baseline does not prove a persistent edge or predict the next result.

## Phase 2 boundary

The importer reads files/data supplied by the user. It does not scrape casino websites, automate casino accounts, or bypass provider restrictions. Provider-specific collection can be considered separately where an authorised export or API is available.
