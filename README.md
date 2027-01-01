# Roulette Intelligence Agent — Phase 1

A local TypeScript API for manually collecting European roulette spin results. Phase 1 focuses on reliable input, session history, and SQLite persistence. It does not make betting recommendations or claim to predict independent roulette outcomes.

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
| GET | `/sessions/:sessionId/stats` | Read basic session statistics |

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
