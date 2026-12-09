<div align="center">

# TaskFlow

**A task manager with a REST API (Node.js + Express 5), PostgreSQL persistence and a framework-free frontend: layered architecture, 651 tests, strict CSP, a hardened container and a CI/CD pipeline.**

[![CI](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml)
[![Canary](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-339933.svg)](.nvmrc)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-4-brightgreen.svg)](server/package.json)

**English** · [Español](README.es.md)

### [🚀 Live demo](https://taskflow-eosin-five.vercel.app/) · [📊 Statistics dashboard](https://taskflow-eosin-five.vercel.app/dashboard.html)

<img src="assets/planner-lista.png" alt="TaskFlow list view: tasks with due-date chips, assignee, labels, subtasks, a status selector and a timer button" width="760">

</div>

---

I built TaskFlow as my Phase 3 deliverable (*Backend with Node.js and Express*) and I treated it as a small production service rather than an exercise: a layered API with strict validation, a real database behind a repository interface, a contract that is verified against the running server, a container that passes an automated smoke test, and a pipeline that blocks on every one of those. This README is the manual for the whole repository: what it does, how to run it, how it is built, why I made each decision, and what every file is for. Every output you see below was captured by running the command, not typed by hand.

| Board | Calendar |
|:---:|:---:|
| <img src="assets/planner-tablero.png" alt="Board view with a column per status" width="380"> | <img src="assets/planner-calendario.png" alt="Month calendar by due date" width="380"> |

| Statistics dashboard (indicators and charts) | Weekly trend |
|:---:|:---:|
| <img src="assets/panel-estadisticas.png" alt="Dashboard: on-time rate, indicators, status bar and deadline bar" width="380"> | <img src="assets/panel-tendencia.png" alt="Dashboard: weekly trend of created and completed tasks" width="380"> |

## Table of contents

1. [Features](#1-features)
2. [Tech stack](#2-tech-stack)
3. [Quick start](#3-quick-start)
4. [Configuration](#4-configuration)
5. [Scripts](#5-scripts)
6. [Architecture](#6-architecture)
7. [Data model and persistence](#7-data-model-and-persistence)
8. [REST API](#8-rest-api)
9. [Frontend](#9-frontend)
10. [Repository map](#10-repository-map)
11. [Quality and testing](#11-quality-and-testing)
12. [DevOps: container and pipeline](#12-devops-container-and-pipeline)
13. [Security](#13-security)
14. [Accessibility](#14-accessibility)
15. [Deployment](#15-deployment)
16. [Git workflow and versions](#16-git-workflow-and-versions)
17. [Documentation index](#17-documentation-index)
18. [Context: the course and the AI work](#18-context-the-course-and-the-ai-work)
19. [Known limitations and roadmap](#19-known-limitations-and-roadmap)
20. [Contributing, security and license](#20-contributing-security-and-license)

---

## 1. Features

| Area | What it does |
|------|--------------|
| **Tasks** | Create, complete, delete and **edit inline** |
| **Planner-style fields** | Description, status (to do / in progress / done), start and due dates, labels, assignee, checklist (tick items from the list) and **repeat** (daily, weekly, monthly: completing a repeating task creates the next one) |
| **Views** | **List**, **board** (a column per status; move cards with buttons or drag and drop) and **calendar** (month grid by due date). All three share the same filters |
| **Time tracking** | A timer per task, started and stopped from the card; the elapsed time ticks live and completing a task stops it |
| **Import / export** | Download everything as JSON or Excel-friendly CSV, and import either one (merge or replace) with strict row-by-row validation: all or nothing, 500 tasks, 1 MB |
| **REST API** | Resource-oriented endpoints with the right HTTP semantics (201, 204, 400, 404, 405, 413, 415, 429), a uniform error format and an OpenAPI contract |
| **Network states** | The UI shows **loading, success and error** states, offers "Retry" for temporary failures and never loses what you typed |
| **Priorities** | Low, Medium and High, colour-coded |
| **Filters** | By status (all / pending / completed), priority and label, plus text search. They all combine and apply to the list, the board and the calendar |
| **Search** | Case- and accent-insensitive (`arbol` finds `Árbol`); every word must match, in any order |
| **Statistics** | Total, pending, completed and progress %, live, in the side panel |
| **Dashboard** | An independent page (`/dashboard.html`): on-time rate, overdue, time to complete, tracked time, weekly trend, by priority / label / assignee and the latest completed tasks, with filters (period, priority, label, assignee). Charts are hand-built SVG, with no chart library, and each one has a table view and keyboard-accessible tooltips |
| **Persistence** | On the **server**: **PostgreSQL** (Neon) when `DATABASE_URL` is set, with versioned migrations; otherwise in memory. `GET /health` reports which one (`storage`). The browser stores nothing: no LocalStorage |
| **Validation** | Twice: in the form for fast feedback and **strictly on the server** (the client is never trusted) |
| **Operable** | Health probes, structured JSON logs with request ids, graceful shutdown, rate limiting |
| **Accessible** | Full keyboard use, visible focus, skip link, ARIA labels, live regions, `prefers-reduced-motion` |
| **Secure** | No `innerHTML`, strict Content-Security-Policy, closed-by-default CORS, generic 500s, non-root container |

## 2. Tech stack

| Layer | Technology |
|-------|------------|
| Server | Node.js ≥ 20.11, **Express 5**, ES modules. Runtime dependencies: `express`, `cors`, `dotenv`, `@neondatabase/serverless` |
| Database | PostgreSQL through `@neondatabase/serverless` (HTTP driver, suited to serverless) behind a repository interface; tests run the real SQL on **PGlite** (PostgreSQL compiled to WebAssembly) |
| Client | HTML5, Tailwind CSS 3.4 (CLI), vanilla JavaScript ES2022 modules with `fetch`, no framework |
| Types | JSDoc checked by TypeScript (`strict`, `checkJs`) over client **and** server |
| Tests | Node's built-in test runner, jsdom, real HTTP against a real server |
| Quality | ESLint 9, coverage, mutation testing, OpenAPI + Postman contract tests |
| Container | Multi-stage Dockerfile on Alpine, Docker Compose |
| CI/CD | GitHub Actions (Node 20 and 22), CodeQL, Dependabot, release to GHCR |

## 3. Quick start

**Requirements:** [Node.js](https://nodejs.org/) 20.11 or newer and [Git](https://git-scm.com/). [Docker](https://www.docker.com/) is optional.

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm ci                          # installs the project and the server/ workspace
cp server/.env.example server/.env   # configuration (PORT is mandatory)
npm run build                   # generates public/css/output.css (git-ignored)
npm start                       # API + frontend on http://localhost:3000
```

With Docker, instead of the last three steps: `docker compose up --build` (then open http://localhost:3000).

Without a database the server keeps tasks in memory, which is all you need to develop. To try PostgreSQL, put a connection string in `server/.env` as `DATABASE_URL` (section 4); the tables are created on the first request that needs them. Before sending a change I run `npm run check`, which is exactly what CI runs.

> The server serves the frontend too (same origin, no CORS needed). Do **not** open `public/index.html` by double-clicking: the page needs the API and ES modules do not load over `file://`.

<details>
<summary>Troubleshooting</summary>

| Symptom | Cause and fix |
|---------|---------------|
| `No se pudo iniciar el servidor: El puerto no está definido` | There is no `PORT`. Copy `server/.env.example` to `server/.env` (see [`docs/operations.md`](docs/operations.md)) |
| `El puerto 3000 ya está en uso` | Another process owns the port. Change `PORT` or stop it (`netstat -ano \| findstr :3000` on Windows) |
| Page has no styling | `public/css/output.css` is generated. Run `npm run build` |
| The page says *No se pudo conectar con el servidor* | The server is not running or the page is not served by it. Start it with `npm start` |
| Tasks "disappeared" | Without `DATABASE_URL` data lives in memory and is lost on restart (ADR 0003). `GET /api/v1/health` must say `"storage":"postgres"` for tasks to persist (ADR 0009) |
| `/api/v1/health` says `"storage":"memory"` on Vercel | The connection string does not reach the deployment: check the variable name (section 4) and redeploy |

</details>

## 4. Configuration

Everything is configured through environment variables (12-Factor). The template is [`server/.env.example`](server/.env.example); the real `server/.env` is git-ignored and docker-ignored. **Variables from the real environment win over the file**, and `ENV_FILE` points to a different file.

| Variable | Required | Default | What it does |
|----------|:--------:|---------|--------------|
| `PORT` | **yes** | — | Listening port. There is no default on purpose: a service that guesses its port hides mistakes |
| `HOST` | no | `127.0.0.1` | Interface to bind. The container image sets `0.0.0.0` |
| `NODE_ENV` | no | `development` | `development`, `test` or `production` |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn`, `error` or `silent` |
| `CORS_ORIGIN` | no | empty | Allowed origins, comma separated. Empty means same origin only. `*` is rejected at startup |
| `SERVE_FRONTEND` | no | `true` | Also serve `public/` (one process, one origin) |
| `RATE_LIMIT_MAX` · `RATE_LIMIT_WINDOW_MS` | no | `100` · `60000` | Requests allowed per window and client |
| `TRUST_PROXY` | no | `false` | `true` or a hop count when a proxy sits in front, otherwise every client looks like the proxy |
| `SHUTDOWN_TIMEOUT_MS` | no | `10000` | Time allowed for in-flight requests when shutting down |
| `ENV_FILE` | no | `server/.env` | Path of another `.env` file |
| `PUBLIC_DIR` | no | `public/` | Frontend folder |
| `DATABASE_URL` | no | empty | PostgreSQL connection string (`postgres://` or `postgresql://`). **It is a password.** With it, tasks persist in PostgreSQL; without it, in memory |

On Vercel the adapter (`server/src/config/vercel-env.js`) fills in `PORT=0`, `SERVE_FRONTEND=false` and `TRUST_PROXY=true`, and looks for the connection string under `DATABASE_URL`, then `TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL` and `POSTGRES_URL` (the names the Neon integration creates).

A service must fail fast and clearly. These are real outputs; note that the connection string is never echoed back:

```text
$ PORT=abc node server/src/index.js
No se pudo iniciar el servidor: El puerto no es válido: abc
(exit 1)

$ PORT=3000 DATABASE_URL=mysql://u:x@host/db node server/src/index.js
No se pudo iniciar el servidor: DATABASE_URL debe empezar por postgres:// o postgresql:// e incluir el servidor (el valor no se muestra porque contiene una contraseña)
(exit 1)

$ PORT=3000 CORS_ORIGIN=* node server/src/index.js
No se pudo iniciar el servidor: CORS_ORIGIN contiene un origen no válido: *
(exit 1)

$ PORT=3058 SERVE_FRONTEND=false node server/src/index.js      (first log lines, one JSON object per line)
{"time":"2026-12-04T14:15:10.840Z","level":"info","msg":"storage_ready","driver":"memory","persistent":false}
{"time":"2026-12-04T14:15:10.887Z","level":"info","msg":"server_started","port":3058,"host":"127.0.0.1","nodeEnv":"development","serveFrontend":false}
```

The operator's view of all this (probes, logs, playbooks) is in [`docs/operations.md`](docs/operations.md).

## 5. Scripts

Every script is defined in the root `package.json`. The ones I run most are `npm run check` (the whole gate) and `npm run server:dev`.

| Command | What it does |
|---------|--------------|
| `npm start` | Starts the server: API + frontend on `PORT` |
| `npm run server:dev` | Same, with automatic reload (`nodemon`, in the `server` workspace) |
| `npm run build` | Compiles and minifies Tailwind into `public/css/output.css` (git-ignored, generated) |
| `npm run dev` | Rebuilds the CSS on every change |
| `npm run lint` | ESLint over client, server, tests and tools |
| `npm run typecheck` | TypeScript over the JSDoc types (`strict`, `checkJs`), client and server |
| `npm test` | Every test: unit, integration, server, benchmark, docs, MCP and tools (651 tests) |
| `npm run test:unit` · `npm run test:integration` · `npm run test:server` | One layer only |
| `npm run test:coverage` | Unit, integration and server tests with Node's built-in coverage |
| `npm run test:canary` | The canary checks against a running deployment (`BASE_URL`, default: production) |
| `npm run quality:mutation` | Mutation testing: deliberate faults that the suite must detect (about 2 to 3 hours for all 140) |
| `npm run check` | `lint` + `typecheck` + `test` + `build`: what CI runs, in one command |
| `npm run mcp:verify` | Talks to the project's MCP file-system server like a client would |
| `npm run ai:dry` · `ai:run` | Prints / runs the benchmark prompts against the OpenAI API (`ai:run` needs `OPENAI_API_KEY`) |
| `npm run ai:score` | Scores the candidate solutions against the benchmark tests (offline) |
| `npm run ai:experiment` · `ai:experiment:dry` | Prompt-engineering experiment (zero-shot, role, few-shot) |

Real output of the gate:

```text
$ npm run lint
> eslint .                                   (no output: 0 problems)

$ npm run typecheck
> tsc -p tsconfig.json && tsc -p tsconfig.server.json   (no output: 0 errors)

$ npm run build
> tailwindcss -c tailwind.config.cjs -i ./src/input.css -o ./public/css/output.css --minify
Rebuilding...
Done in 1304ms.                              (public/css/output.css: 26,596 bytes)

$ npm audit --omit=dev
found 0 vulnerabilities
```

## 6. Architecture

```text
 BROWSER                                                SERVER (Express 5)
 index.html ─► main.js ─► app.js (events, wiring)       index.js ─► app.js: chain of middlewares
                 │                                        request id → log → security headers → [CORS]
        ┌────────┴─────────┐                              → health → rate limit → no-store → JSON guard
        ▼                  ▼                              → body parser (10 KB; 1 MB on import) → routes
  state/store.js      ui/view.js                          → 404 → errors
  (async, serial      (DOM only)                                      │
   writes, states)                                         routes ─► controllers ─► services ─► repositories
        │                                                  (map)     (validate,     (timer,       ├─ memory
        ▼                                                            HTTP)          repeat,       └─ PostgreSQL
  api/client.js ── fetch ──► /api/v1/tasks …                                        import)           (Neon)
  domain/ (pure: filter, search, due state,                domain/ (pure: dates, statistics)
           board and calendar helpers)

 dashboard.html ─► dashboard/main.js ─► dashboard.js ─► charts.js (SVG built with the DOM) ── fetch ──► /api/v1/stats
```

| Client layer | File(s) | Responsibility | Tested with |
|--------------|---------|----------------|-------------|
| Domain | `domain/validation.js`, `domain/tasks.js` | Filtering, search, due-date state, formatting, board and calendar helpers, sanitising untrusted data | Unit (frozen objects prove no mutation) |
| Network | `api/client.js` | The only module that talks to the server; turns every failure into one `ApiError` | Unit (every failure scenario) |
| State | `state/store.js` | Single source of truth, **serial writes**, loading/success/error states | Unit |
| View | `ui/view.js` | Reads/writes the DOM only | End to end (jsdom + real server) |
| Composition | `app.js`, `main.js` | Delegated events, the timer clock and file import | End to end |
| Dashboard | `dashboard/dashboard.js`, `dashboard/charts.js` | Fetches and validates the report, draws indicators and SVG charts | Unit (charts) and end to end (page) |

| Server layer | File(s) | Responsibility | Tested with |
|--------------|---------|----------------|-------------|
| Routes | `routes/task.routes.js` | Maps a verb + URL to a controller; knows nothing else | HTTP integration |
| Controllers | `controllers/task.controller.js` | Extracts input, **validates at the boundary**, calls the service, shapes the response | HTTP integration |
| Validators | `validators/task.validator.js`, `validators/stats.validator.js` | Pure, strict validation (unknown fields and query parameters rejected) | Unit |
| Services | `services/task.service.js`, `services/transfer.js` | Business logic (timer, repeat, import/export); **never imports Express** | Unit (no network) |
| Domain | `domain/dates.js`, `domain/stats.js` | Pure functions: calendar dates and the statistics report | Unit |
| Repositories | `repositories/*.js`, `db/*.js` | The task store behind one async contract: in memory or PostgreSQL (versioned, idempotent migrations) | Unit, and the **same contract tests on both** (PGlite runs the real SQL) |
| Middlewares | `middlewares/*` | Request id, logging, security headers, rate limit, guards, errors | Unit and HTTP |
| Config | `config/env.js` | 12-Factor: validates the environment, refuses to start if invalid | Unit |

**Key decisions** (each one has an [ADR](docs/adr/README.md))

- **The server is the source of truth.** I removed LocalStorage entirely: the client keeps only view state (filters, current view, month shown). Writes wait for the server's confirmation, are **serialized**, and a failure never corrupts what is on screen.
- **Never trust the client.** Every body, query string and imported file is validated on the server (types, lengths, unknown fields). The client validates too, but only to answer fast.
- **Errors have one shape** (`{ "error": { "code", "message", "details" } }`). A 500 is always generic and its stack trace goes to the log only.
- **Dependency injection everywhere** (repository, logger, clock, id generator, `fetch`, document), so everything is deterministic and testable without a network. That is why the suite runs the real SQL on PGlite and never mocks the database.
- **One origin.** The same process serves the API and the frontend, so the strict CSP needs no exceptions and CORS stays closed by default.
- **Pure functions for anything that computes.** Statistics (`server/src/domain/stats.js`), dates, import/export and the chart geometry take data in and return data out, with no clock and no I/O of their own. They are the easiest code to test and the hardest to break by accident.
- **No chart library.** A third-party script would break the CSP and a dashboard of this size does not justify the weight; the SVG is built by hand and tested ([ADR 0011](docs/adr/0011-panel-de-estadisticas-con-svg-propio.md)).
- **Failing loudly beats guessing.** No default port, no silent fallback from PostgreSQL to memory, refusing to start on invalid configuration.

## 7. Data model and persistence

### 7.1 The task

| Field | Type | Rules | Who sets it |
|-------|------|-------|-------------|
| `id` | string (UUID) | unique | server |
| `title` | string | 1 to 120 characters, whitespace collapsed | client |
| `description` | string | up to 2000 characters, plain text (never HTML) | client |
| `status` | `todo` · `in_progress` · `done` | **source of truth** for progress | client / timer |
| `completed` | boolean | derived: `status === "done"`. Kept for v1 compatibility; if sent together with `status` they must agree | derived |
| `priority` | `low` · `medium` · `high` | required | client |
| `startDate` · `dueDate` | `YYYY-MM-DD` or `null` | real calendar dates (`2026-02-30` is rejected); `dueDate` cannot precede `startDate`, **also in a `PATCH`** | client |
| `labels` | string[] | up to 10, each 1 to 30 characters, case-insensitive duplicates dropped | client |
| `checklist` | `{ id, text, done }[]` | up to 30 items, text 1 to 120 characters | client |
| `assignee` | string or `null` | up to 60 characters | client |
| `recurrence` | `daily` · `weekly` · `monthly` or `null` | completing a task creates the next occurrence | client |
| `createdAt` · `completedAt` | epoch milliseconds | `completedAt` exists only while the task is `done` | **server** |
| `timeSpentMs` · `timerStartedAt` | integer · epoch ms or `null` | managed by the timer endpoints; completing a task stops the timer | **server** |

The client can never set `id`, `createdAt`, `completedAt`, `timeSpentMs` or `timerStartedAt`: unknown fields are rejected, which also closes mass assignment. The reasoning is in [ADR 0010](docs/adr/0010-modelo-de-tarea-tipo-planner.md).

**Rules that live in the service** (`server/src/services/task.service.js`), because they need the stored task:

- Starting a timer that is running, stopping one that is not, or timing a `done` task is a **409 `CONFLICT`**.
- Completing a task stops its timer and adds the running stretch to `timeSpentMs`.
- Completing a repeating task inserts the next occurrence: dates shifted, no progress, checklist unticked. Monthly keeps the day and clamps to the last day of shorter months (31 January + 1 month = 28 or 29 February).
- Importing assigns new ids, ignores `id`, `completed` and any running timer, and keeps `createdAt`, `completedAt` and `timeSpentMs` so that imported history feeds the statistics.

### 7.2 Storage behind one contract

The service receives a **repository** by injection and never knows which one it has. Both implementations satisfy the same asynchronous contract (`findAll`, `findById`, `insert`, `update`, `delete`, `deleteCompleted`, `replaceAll`) and **the same contract tests run against both**.

| Repository | File | Used when |
|------------|------|-----------|
| In memory | `server/src/repositories/memory.repository.js` | no `DATABASE_URL`: development, tests, a bare container |
| PostgreSQL | `server/src/repositories/postgres.repository.js` | `DATABASE_URL` is set |

`GET /api/v1/health` says which one is active, so a missing database is never silent (that happened to me once with the Neon integration, which prefixes its variable names; the field exists because of it):

```text
$ curl -s https://taskflow-eosin-five.vercel.app/api/v1/health
{"status":"ok","version":"3.1.0","uptimeSeconds":8,"storage":"postgres"}
```

### 7.3 The schema and its migrations

Migrations are an ordered list in `server/src/db/migrations.js`. They live in JavaScript, not in `.sql` files, so they travel inside the code that Vercel and Docker package. The rules I hold myself to: an applied migration is **never edited** (a schema change is a new migration), and every statement is **idempotent** (`IF NOT EXISTS`), because two instances may start at once; `server/src/db/migrate.js` also serializes them with `pg_advisory_xact_lock` and records each one in `schema_migrations`.

```sql
CREATE TABLE IF NOT EXISTS tasks (
  seq              bigserial PRIMARY KEY,            -- insertion order: newest first without a sort key to maintain
  id               text NOT NULL UNIQUE,
  title            text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description      text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  status           text NOT NULL CHECK (status IN ('todo', 'in_progress', 'done')),
  priority         text NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
  created_at       bigint NOT NULL,
  start_date       date,
  due_date         date,
  completed_at     bigint,
  labels           jsonb NOT NULL DEFAULT '[]'::jsonb,
  checklist        jsonb NOT NULL DEFAULT '[]'::jsonb,
  assignee         text,
  time_spent_ms    bigint NOT NULL DEFAULT 0 CHECK (time_spent_ms >= 0),
  timer_started_at bigint,
  recurrence       text CHECK (recurrence IN ('daily', 'weekly', 'monthly')),
  CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date)
);
CREATE INDEX IF NOT EXISTS tasks_status_idx       ON tasks (status);
CREATE INDEX IF NOT EXISTS tasks_due_date_idx     ON tasks (due_date);
CREATE INDEX IF NOT EXISTS tasks_completed_at_idx ON tasks (completed_at);
```

Three more points that matter:

- **Only bound parameters.** Every user value reaches PostgreSQL as `$1`, `$2`… and none is concatenated into SQL text; the `CHECK` constraints are a second line of defence, not the first.
- **The connection string is a secret.** It is validated at startup, but errors and logs never repeat it (tests prove it).
- **The driver** is Neon's HTTP one (`@neondatabase/serverless`): each query is a request, which suits serverless functions where one TCP connection per instance would exhaust the database. It is imported lazily, so working in memory never loads it. The Vercel adapter also creates the repository lazily and retries after a failure instead of staying broken until the function is recycled.
- **The SQL is tested for real** with PGlite (PostgreSQL compiled to WebAssembly): constraints, types and transactions are the genuine ones, with no network and nothing to install. The `replaceAll` used by "import and replace" is a single transaction: all or nothing.

## 8. REST API

Prefix `/api/v1`. Bodies are JSON. Full contract: [`docs/api/openapi.json`](docs/api/openapi.json) (OpenAPI 3.1) and a [Postman collection](docs/api/TaskFlow.postman_collection.json) with 49 requests (happy path, planner endpoints, statistics filters and every intentional error), each with assertions. Background on the tools: [`docs/backend-api.md`](docs/backend-api.md).

| Verb and route | What it does | Success | Errors |
|----------------|--------------|---------|--------|
| `GET /tasks` | List (newest first) | 200 | 429 |
| `GET /tasks/:id` | One task | 200 | 404 |
| `POST /tasks` | Create (**not idempotent**) | **201** + `Location` | 400, 413, 415, 429 |
| `PUT /tasks/:id` | Replace **everything** (idempotent) | 200 | 400, 404, 413, 415 |
| `PATCH /tasks/:id` | Change **only what is sent** | 200 | 400, 404, 413, 415 |
| `DELETE /tasks/:id` | Delete | **204** no body | 404 |
| `DELETE /tasks?completed=true` | Delete all completed | 204 | 400 without the parameter |
| `POST /tasks/:id/timer/start` · `.../stop` | Start / stop the timer (409 if it is already running, not running, or the task is done) | 200 | 404, 409 |
| `GET /tasks/export?format=json` or `csv` | Download every task as a file | 200 | 400 |
| `POST /tasks/import` | Import JSON or CSV (`mode`: `merge` or `replace`), all or nothing | **201** | 400, 413, 415 |
| `GET /stats` | Statistics report; filters `priority`, `label`, `assignee`, `from`, `to` | 200 | 400 |
| `GET /health` · `GET /ready` | Liveness · readiness (503 while shutting down) | 200 | — |

Planner endpoints (v3.1). Real output, captured on 2026-12-04 against a local server (ids and times masked):

```text
$ curl -s http://localhost:3000/api/v1/health
{"status":"ok","version":"3.1.0","uptimeSeconds":<s>,"storage":"memory"}

# POST /tasks with planner fields
$ curl -s -X POST .../tasks -H 'Content-Type: application/json' -d '{"title":"Preparar la entrega","priority":"high","dueDate":"2026-12-31","labels":["trabajo"],"assignee":"Ana","checklist":[{"text":"Borrador","done":true},{"text":"Revisión","done":false}]}'
{"id":"<id>","title":"Preparar la entrega","description":"","completed":false,"status":"todo","priority":"high","createdAt":<ms>,"startDate":null,"dueDate":"2026-12-31","completedAt":null,"labels":["trabajo"],"checklist":[{"id":"<id>","text":"Borrador","done":true},{"id":"<id>","text":"Revisión","done":false}],"assignee":"Ana","timeSpentMs":0,"timerStartedAt":null,"recurrence":null}

# Timer: starting twice is a conflict
$ curl -s -i -X POST .../tasks/<id>/timer/start        # 200, status becomes "in_progress"
$ curl -s -i -X POST .../tasks/<id>/timer/start        # again
HTTP/1.1 409 Conflict
{"error":{"code":"CONFLICT","message":"La operación no es posible en el estado actual de la tarea."}}

# Export (the CSV opens in Excel: UTF-8 with BOM)
$ curl -s -i ".../tasks/export?format=csv"
HTTP/1.1 200 OK
Content-Disposition: attachment; filename="taskflow-2026-12-04.csv"
Content-Type: text/csv; charset=utf-8

title,description,status,priority,startDate,dueDate,labels,assignee,recurrence,checklist,createdAt,completedAt,timeSpentMs
Preparar la entrega,,in_progress,high,,2026-12-31,trabajo,Ana,,[x] Borrador | [ ] Revisión,2026-12-04T<time>Z,,<ms>

# Import: valid CSV, then a request with one invalid row (nothing is imported)
$ curl -s -i -X POST .../tasks/import -H 'Content-Type: application/json' -d '{"format":"csv","mode":"merge","data":"title,priority,dueDate\r\nPagar la luz,low,2026-12-20\r\n"}'
HTTP/1.1 201 Created
{"imported":1,"mode":"merge"}
$ curl -s -i -X POST .../tasks/import -H 'Content-Type: application/json' -d '{"tasks":[{"title":"Buena"},{"title":""}]}'
HTTP/1.1 400 Bad Request
{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"tasks[1].title","message":"El título no puede estar vacío."}]}}

# Statistics with a filter, and an invalid filter
$ curl -s ".../stats?label=trabajo"
{"totals":{"total":1,"todo":0,"inProgress":1,"done":0,...},"deadlines":{"evaluated":0,"onTime":0,"late":0,"onTimeRate":null,...},"timeTracking":{"totalMs":<ms>,"tasksTracked":1,...},"filters":{"label":"trabajo"},"facets":{"labels":["trabajo"],"assignees":["Ana"]},...}
$ curl -s -i ".../stats?priority=urgente"
HTTP/1.1 400 Bad Request
{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"priority","message":"La prioridad debe ser una de: low, medium, high."}]}}
```

Import accepts the TaskFlow export format, a plain list in `tasks`, or CSV (comma or semicolon, as Excel in Spanish writes it). The `id`, `completed` and running timer of a file are ignored (new ids are assigned), cells starting with `=`, `+`, `-` or `@` are neutralised on export and restored on import, and **any** invalid row rejects the whole file with the row and field (`tasks[3].dueDate`). Statistics filters combine; the period filters by creation date.

Real output of the original endpoints (`bash scripts/api-demo.sh`, captured on 2026-12-03; ids and times masked). Note how the failures are as informative as the successes:

```text
# Salud
$ curl -s -i http://localhost:3000/api/v1/health
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"status":"ok","version":"3.0.0","uptimeSeconds":<s>}

# POST /tasks: crear (201 + Location)
$ curl -s -i -X POST http://localhost:3000/api/v1/tasks -H 'Content-Type: application/json' -d '{"title":"  Aprender   Express ","priority":"high"}'
HTTP/1.1 201 Created
Location: /api/v1/tasks/<id>
Content-Type: application/json; charset=utf-8

{"id":"<id>","title":"Aprender Express","completed":false,"priority":"high","createdAt":<ms>}

# GET /tasks: listar
$ curl -s -i http://localhost:3000/api/v1/tasks
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

[{"id":"<id>","title":"Aprender Express","completed":false,"priority":"high","createdAt":<ms>}]

# PATCH /tasks/:id: completar (solo cambia lo enviado)
$ curl -s -i -X PATCH http://localhost:3000/api/v1/tasks/<id> -H 'Content-Type: application/json' -d '{"completed":true}'
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"id":"<id>","title":"Aprender Express","completed":true,"priority":"high","createdAt":<ms>}

# PUT /tasks/:id: reemplazo total
$ curl -s -i -X PUT http://localhost:3000/api/v1/tasks/<id> -H 'Content-Type: application/json' -d '{"title":"Aprender Express a fondo","priority":"medium","completed":false}'
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"id":"<id>","title":"Aprender Express a fondo","completed":false,"priority":"medium","createdAt":<ms>}

# DELETE /tasks/:id (204, sin cuerpo)
$ curl -s -i -X DELETE http://localhost:3000/api/v1/tasks/<id>
HTTP/1.1 204 No Content



################ ERRORES INTENCIONADOS ################

# POST sin título -> 400
$ curl -s -i -X POST http://localhost:3000/api/v1/tasks -H 'Content-Type: application/json' -d '{}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"title","message":"El título es obligatorio y debe ser un texto."}]}}

# POST con campo no permitido -> 400
$ curl -s -i -X POST http://localhost:3000/api/v1/tasks -H 'Content-Type: application/json' -d '{"title":"x","id":"forzado"}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"id","message":"Campo no permitido."}]}}

# POST con JSON mal formado -> 400
$ curl -s -i -X POST http://localhost:3000/api/v1/tasks -H 'Content-Type: application/json' -d '{"title": '
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":{"code":"INVALID_JSON","message":"El cuerpo de la petición no es un JSON válido."}}

# DELETE de una tarea que no existe -> 404
$ curl -s -i -X DELETE http://localhost:3000/api/v1/tasks/999
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":{"code":"NOT_FOUND","message":"El recurso solicitado no existe."}}

# PUT sobre la colección (verbo no permitido) -> 405
$ curl -s -i -X PUT http://localhost:3000/api/v1/tasks -H 'Content-Type: application/json' -d '{}'
HTTP/1.1 405 Method Not Allowed
Allow: GET, POST, DELETE
Content-Type: application/json; charset=utf-8

{"error":{"code":"METHOD_NOT_ALLOWED","message":"El método PUT no está permitido en esta ruta."}}

# DELETE de la colección sin ?completed=true -> 400
$ curl -s -i -X DELETE http://localhost:3000/api/v1/tasks
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"completed","message":"Para borrar en bloque indica ?completed=true."}]}}

# Ruta inexistente -> 404 en JSON
$ curl -s -i http://localhost:3000/api/v1/nada
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":{"code":"ROUTE_NOT_FOUND","message":"No existe la ruta GET /api/v1/nada."}}
```

### 8.1 Contract, errors and limits

The task resource and its rules are in [section 7.1](#71-the-task). Everything below is also in the OpenAPI file, and a test fails if the two ever disagree.

| HTTP | `error.code` | When |
|:----:|--------------|------|
| 400 | `VALIDATION_ERROR` | A body, query parameter or imported row is invalid; `details` lists `{ field, message }` (for imports: `tasks[3].dueDate`) |
| 400 | `INVALID_JSON` | The body is not parseable JSON |
| 400 | `BAD_REQUEST` | Anything else the client got wrong that Express detects itself (for instance a badly encoded URL) |
| 404 | `NOT_FOUND` · `ROUTE_NOT_FOUND` | The task does not exist · the route does not exist (JSON, never an HTML page) |
| 405 | `METHOD_NOT_ALLOWED` | The route exists but not for that verb; the `Allow` header lists the valid ones |
| 409 | `CONFLICT` | A timer transition that is not valid in the task's current state |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 10 KB (1 MB on `/tasks/import`) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | A body that is not `application/json` |
| 429 | `RATE_LIMITED` | More than `RATE_LIMIT_MAX` requests per window; `Retry-After` says when to retry |
| 500 | `INTERNAL_ERROR` | Unexpected failure. The message is always the same generic text |

Every response carries `X-Request-Id` (also written to the log), `Cache-Control: no-store`, the security headers and the `RateLimit-*` headers. Bodies are never logged.

### 8.2 The statistics report

`GET /api/v1/stats` returns one object; the filters (`priority`, `label`, `assignee`, `from`, `to`) combine, the period filters by creation date, and `facets` lists the labels and assignees of **all** tasks so a filter never hides the options that would remove it. The percentages have one decimal and are `null` when there is nothing to divide by (never `NaN`).

| Key | Content |
|-----|---------|
| `totals` | `total`, `todo`, `inProgress`, `done`, `completionRate`, `overdue`, `dueToday`, `dueNext7Days`, `withoutDueDate`, `recurring` |
| `deadlines` | `evaluated`, `onTime`, `late`, `onTimeRate`, `averageDaysLate`, `maxDaysLate`. A task is **on time** if the UTC day of `completedAt` is on or before `dueDate` |
| `cycleTime` | `samples`, `averageMs`, `medianMs`, `fastestMs`, `slowestMs` (from creation to completion) |
| `timeTracking` | `totalMs` (including running timers), `tasksTracked`, `averagePerTaskMs`, `runningTimers` |
| `checklist` | `items`, `done`, `progressRate` |
| `byPriority` · `byLabel` · `byAssignee` | `{ name, total, done, timeMs }` per group (top 8 for labels and assignees) |
| `weekly` | The last 8 weeks (Monday to Sunday): `weekStart`, `created`, `completed`, `timeMs` |
| `recentlyCompleted` | The 10 latest: cycle time, tracked time, `onTime` and `daysLate` |
| `filters` · `facets` | What was applied · what can be chosen |

## 9. Frontend

Vanilla ES2022 modules, no framework and no bundler: what the browser downloads is what is in `public/js`. I kept it dependency-free because the interesting engineering is in the boundaries (state, network, validation), and a framework would have hidden them.

### 9.1 Modules

| Module | Responsibility | Never does |
|--------|----------------|------------|
| `public/js/main.js` | Entry point of the task page; reads the API prefix from `<meta name="api-base-url">` | any logic |
| `public/js/app.js` | Wiring: delegated events (list, board, calendar, forms), the timer clock, file import | touch the network or build DOM |
| `public/js/api/client.js` | **The only module that talks to the server.** Turns every failure (offline, timeout, 4xx, 5xx, bad JSON) into one `ApiError` | trust a response |
| `public/js/state/store.js` | Single source of truth: tasks, filters, current view, calendar month, loading and error states. **Writes are serial** and pessimistic: the state changes only after the server confirms | read or write the DOM |
| `public/js/ui/view.js` | Renders the state: list rows, board cards, calendar cells, editor, import form. All text through `textContent` | call the API |
| `public/js/domain/validation.js` | Pure rules for fast feedback: title, dates, labels, checklist, assignee | replace the server's validation |
| `public/js/domain/tasks.js` | Pure functions: filtering, accent-insensitive search, due-date state, formatting (durations, dates), board grouping, month grid, sanitising anything that comes from the network | mutate its arguments |
| `public/js/dashboard/main.js` | Entry point of the dashboard page | any logic |
| `public/js/dashboard/dashboard.js` | Fetches the report with the chosen filters, **checks its shape** (`parseReport`), draws indicators and charts, ignores stale responses | trust the report |
| `public/js/dashboard/charts.js` | Segmented bar, ranked bars, line chart with cursor, columns, table view, tooltip: built with the DOM | depend on a library |

### 9.2 Views

- **List.** Each card shows the due-date state (overdue, today, soon, later), assignee, repeat, filterable label chips, a description, tickable subtasks, a status selector and a timer that ticks live. The timer's clock runs only while a timer is on screen: starting one starts an interval and stopping the last one clears it.
- **Board.** One column per status with counters. Cards move with their buttons (keyboard friendly) or by drag and drop. Both go through the same store action.
- **Calendar.** A fixed 6 × 7 month grid, Monday first, so it never jumps in height. Each task sits on its due date; a day with more than three tasks shows "+N more"; tasks without a due date are counted underneath. Clicking a task opens its editor.
- All three share the same filters (status, priority, label, text) and the same data, and switching view never loses anything.

### 9.3 Import and export in the interface

Export is a plain link to the API (`download` attribute), so the browser handles the file. Import reads the chosen file in the browser, checks type and size (1 MB), parses JSON itself, sends CSV as text, and asks for confirmation before **replace**. The server does all the real validation and reports the row and field of the first error.

### 9.4 The dashboard

`/dashboard.html` is an independent page. The numbers are computed on the server (`GET /api/v1/stats`), so there is one definition of "on time" or "cycle time"; the client only draws. See [ADR 0011](docs/adr/0011-panel-de-estadisticas-con-svg-propio.md) for the reasoning.

| Block | What it shows | Chart |
|-------|---------------|-------|
| Headline | **On-time rate**: completed tasks with a due date that were finished on or before it | the single large figure |
| Indicators | Total, completed %, overdue, due today and next 7 days, mean cycle time, tracked time, mean delay, tasks without a due date | stat tiles |
| Status | To do / in progress / done | segmented bar |
| Deadlines | On time versus late, with mean and maximum delay | segmented bar with icon and text |
| Weekly trend | Created and completed per week, last 8 weeks | line chart with a cursor that snaps to the nearest week |
| Tracked time | Timer time of the tasks completed each week | columns |
| Cycle time | Mean, median, fastest, slowest | tiles |
| Priority, labels, assignees | Totals and completed per group | ranked horizontal bars |
| Subtasks | Ticked versus pending | segmented bar |
| Latest completed | Cycle time, tracked time and whether the deadline was met | table |

Design rules I applied (and tested): one axis only, never two; the colour belongs to the *entity* (the same status is the same colour everywhere); green and red are never alone, they carry an icon and a word (✓ On time, ▲ Late), because I measured them as hard to tell apart under deuteranopia; hairline grid; a legend whenever there are two series; **every chart has a "View as table"**; tooltips open on hover and on keyboard focus, and the line chart also answers the arrow keys; while it reloads the content stays in place, dimmed. The palette was checked with a palette validator (adjacent colour-blind separation, lightness band, contrast).

### 9.5 CSS and the CSP

Tailwind 3.4 compiles to one file (`public/css/output.css`, generated, git-ignored). The Content-Security-Policy forbids inline styles, so the code never writes a `style` attribute: widths and flex ratios are set through the CSSOM (`element.style.width = …`), which the policy allows. An end-to-end test asserts that neither HTML page contains a `style` attribute, an inline script or an inline handler.

## 10. Repository map

Every tracked file is listed here with the reason it exists. A test (`test/docs/readme-files.test.js`) fails if a file is added to the repository without appearing in this section, so this map cannot silently go stale. Entries that end in `/` cover a whole folder whose files are named in the description.

```text
taskflow/
├── server/        the REST API (an npm workspace)
├── public/        the frontend the server serves: task page + dashboard
├── api/           Vercel serverless adapter
├── src/           Tailwind entry
├── test/          ALL tests live here
├── tools/         quality runners, mutation testing, canary helpers, MCP and benchmark tooling
├── scripts/       container smoke test and API demo
├── docs/          ADRs, API contract, operations manual, course documentation
├── assets/        screenshots used in this README
├── .github/       workflows, Dependabot, CODEOWNERS, PR template
├── .cursor/       editor rules and MCP configuration
└── Dockerfile  docker-compose.yml  vercel.json  package.json  …
```

### 10.1 Root

| Path | What it is |
|------|------------|
| `package.json` | Root manifest: every script, dev dependencies, the `server` workspace, Node ≥ 20.11 |
| `package-lock.json` | The only lockfile (root and workspace). CI and the image use `npm ci` so installs are reproducible |
| `README.md` · `README.es.md` | This manual in English and Spanish, kept equivalent |
| `CHANGELOG.md` | Keep-a-Changelog history per version, bilingual |
| `CONTRIBUTING.md` | Setup, workflow and the architecture rules a change must respect |
| `SECURITY.md` | How to report a vulnerability, the security design and the accepted limits |
| `LICENSE` | MIT |
| `.nvmrc` | Node 20, the version CI treats as the baseline |
| `.editorconfig` · `.gitattributes` | Editor settings · `* text=auto eol=lf`, so Windows and Linux produce identical files |
| `.gitignore` | Ignores `node_modules`, the generated CSS, every real `.env`, logs, and **everything under `docs/` except the documented folders**, so a stray private document cannot be committed by accident |
| `.dockerignore` | Keeps tests, docs, Git history and any secret out of the image build context |
| `.cursorignore` | Same idea for the editor's indexing (`node_modules`, generated CSS, lockfile) |
| `eslint.config.js` | ESLint 9 flat config: strict rules for client, server and tests; it ignores the benchmark candidates and the planted-bug files, which are evidence rather than code to lint |
| `tsconfig.json` · `tsconfig.server.json` | Type checking of JSDoc (`strict`, `checkJs`): client, and server with Node types |
| `tailwind.config.cjs` | Tailwind: content globs, the `primary` colour and the dashboard palette (`viz-*`) |
| `vercel.json` | Vercel build, the `/api/*` rewrite, and the security headers (CSP, nosniff…) that the server also reads, so there is one list |
| `Dockerfile` · `docker-compose.yml` | Multi-stage image, non-root, healthcheck · the hardened way to run it (read-only, no capabilities) |
| `src/input.css` | Tailwind entry: base layers, the `.field`/`.btn`/`.chip` component classes, reduced-motion rules |

### 10.2 Server (`server/`)

| Path | What it is |
|------|------------|
| `server/package.json` | The workspace manifest: runtime dependencies (`express`, `cors`, `dotenv`, `@neondatabase/serverless`) and `nodemon` |
| `server/.env.example` | Configuration template with comments (`DATABASE_URL` empty). The real `.env` is never committed |
| `server/src/index.js` | Process entry: loads config, builds the repository, starts listening, handles `SIGTERM`/`SIGINT` for a graceful shutdown |
| `server/src/app.js` | `createApp`: the middleware chain, with no port, so tests and Vercel can wrap it |
| `server/src/config/env.js` | 12-Factor config: parses and validates the environment, refuses to start if invalid, never echoes `DATABASE_URL` |
| `server/src/config/vercel-env.js` | Vercel defaults and the accepted names for the connection string |
| `server/src/routes/task.routes.js` | Maps verb + URL to controllers (tasks, timer, export, import, stats); knows nothing else |
| `server/src/controllers/task.controller.js` | Extracts input, validates at the boundary, calls the service, shapes the HTTP response |
| `server/src/services/task.service.js` | Business rules: timer, repeat, status coherence, import. Never imports Express |
| `server/src/services/transfer.js` | Pure import/export: JSON and CSV, per-row validation, CSV formula neutralisation |
| `server/src/validators/task.validator.js` | The per-field rule table (`FIELD_CHECKS`) shared by POST, PUT, PATCH and import |
| `server/src/validators/stats.validator.js` | Validates the statistics filters from the query string |
| `server/src/domain/dates.js` | Pure calendar-date functions in UTC (validation, ISO day, adding a period) |
| `server/src/domain/stats.js` | Pure statistics: `computeStats`, `filterForStats`, `buildReport` |
| `server/src/repositories/index.js` | Chooses memory or PostgreSQL from the config; the lazy repository for serverless |
| `server/src/repositories/memory.repository.js` | In-memory implementation of the repository contract |
| `server/src/repositories/postgres.repository.js` | PostgreSQL implementation: parameterised SQL only |
| `server/src/db/migrations.js` | The ordered, idempotent list of migrations |
| `server/src/db/migrate.js` | Applies migrations under an advisory lock and records them |
| `server/src/db/neon.js` | The Neon HTTP driver adapter for the minimal `Db` interface |
| `server/src/middlewares/request-id.js` | Assigns/sanitises `X-Request-Id` |
| `server/src/middlewares/request-logger.js` | One structured log line per request, never the body |
| `server/src/middlewares/security-headers.js` | Applies the headers read from `vercel.json` |
| `server/src/middlewares/rate-limit.js` | Per-client limiter with `RateLimit-*` and `Retry-After` |
| `server/src/middlewares/http-guards.js` | `requireJson`, `noStore`, JSON 404 for the API and plain 404 elsewhere |
| `server/src/middlewares/method-not-allowed.js` | 405 with the `Allow` header |
| `server/src/middlewares/error-handler.js` | The safety net: maps known failures to 4xx and everything else to a generic 500 |
| `server/src/utils/logger.js` | Structured JSON logger (info/warn/debug to stdout, errors to stderr) |

### 10.3 Frontend (`public/`, `api/`, `src/`)

| Path | What it is |
|------|------------|
| `public/index.html` | The task page: form, filters, views, templates, import/export |
| `public/dashboard.html` | The statistics dashboard page |
| `public/js/main.js` · `public/js/app.js` | Entry point · wiring of events, timer clock and import |
| `public/js/api/client.js` | The network layer (the only module that calls the server) |
| `public/js/state/store.js` | State and serial writes |
| `public/js/ui/view.js` | Rendering of list, board, calendar and editor |
| `public/js/domain/validation.js` · `public/js/domain/tasks.js` | Pure client rules and helpers |
| `public/js/dashboard/main.js` · `dashboard.js` · `charts.js` | Dashboard entry · data and layout · the chart primitives |
| `api/index.js` | The Vercel function: wraps the Express app, lazy repository, Vercel env mapping |
| `assets/screenshot.png` | Original screenshot of the task list |
| `assets/planner-lista.png` · `assets/planner-tablero.png` · `assets/planner-calendario.png` | List, board and calendar views |
| `assets/panel-estadisticas.png` · `assets/panel-tendencia.png` | Dashboard: indicators and weekly trend |

### 10.4 Tests (`test/`)

| Path | What it proves |
|------|----------------|
| `test/unit/tasks.test.js` · `validation.test.js` · `planner.test.js` | Client domain: filtering, search, validation, planner fields, board and calendar helpers, store operations |
| `test/unit/api-client.test.js` · `store.test.js` | Network layer (every failure mode) and the asynchronous store (serial writes, resync) |
| `test/unit/charts.test.js` | Scales, bars, line and column charts, tooltip, table view, formatting |
| `test/integration/app.test.js` | The real `index.html` in jsdom against a real server: add, validate, complete, filter, edit, focus, XSS, offline, two tabs |
| `test/integration/planner-ui.test.js` | Planner interface end to end: full form, cards, timer, subtasks, labels, import/export, board and drag and drop, calendar |
| `test/integration/dashboard.test.js` | The dashboard page end to end: data, filters, errors, stale responses, XSS, report shape |
| `test/integration/csp.test.js` | The CSP is the one in `vercel.json`, and the page respects it |
| `test/server/harness.mjs` · `test/server/pglite-db.mjs` | Helpers: start the real app on a free port · PostgreSQL in WebAssembly for tests |
| `test/server/api.test.js` | HTTP integration of every endpoint and every error |
| `test/server/config.test.js` · `lifecycle.test.js` | Configuration parsing · process lifecycle (port in use, refusing to start, graceful shutdown) |
| `test/server/validators.test.js` · `dates.test.js` · `stats.test.js` · `transfer.test.js` | Validation rules · calendar dates · statistics and filters · import/export |
| `test/server/task.service.test.js` · `repository.test.js` · `storage.test.js` · `vercel-adapter.test.js` | Business rules · the contract on both repositories · storage choice and Neon adapter · the Vercel function |
| `test/server/middlewares.test.js` | Request id, logging, rate limit, security headers, guards, error handler |
| `test/server/contract.test.js` | OpenAPI and Postman checked against the real server |
| `test/canary/production.test.js` | Checks on a **deployment**: page, assets, module graph, dashboard, headers, API (run with `npm run test:canary`) |
| `test/docs/readme.test.js` · `docs-links.test.js` · `no-leaks.test.js` · `readme-files.test.js` | README and manifest consistency · every link resolves · no secrets or personal paths · every file is in the map above |
| `test/ai/ai-bench.test.js` · `ai-tools.test.js` · `variants.test.js` | The benchmark itself (does it tell good from bad?), its API client and the prompt-variant builder |
| `test/ai/specs/` | The benchmark's executable specs: `parseQuickAdd.spec.mjs`, `sortTasks.spec.mjs`, `debounce.spec.mjs`, `history.spec.mjs`, plus `fake-timers.mjs` and `load.mjs` |
| `test/mcp/config.test.js` · `filesystem.test.js` | The MCP configuration is valid · the file-system server cannot escape the project |
| `test/tools/canary-lib.test.js` · `test-files.test.js` | Canary helpers · the portable test-file enumerator |

### 10.5 Tools and scripts

| Path | What it is |
|------|------------|
| `tools/quality/run-tests.mjs` · `test-files.mjs` | Portable test launcher (Node 20 and 22 treat folders differently) and its file enumerator |
| `tools/quality/mutation-smoke.mjs` | Mutation testing: 140 mutants, each one applied, tested and **always restored** |
| `tools/canary/lib.mjs` | Pure helpers for the canary: import extraction, retries, regex helper |
| `tools/mcp/client.mjs` · `verify-filesystem.mjs` | A minimal MCP client over stdio · verifies the project's MCP server like a real client |
| `tools/ai-compare/openai-client.mjs` · `run-openai.mjs` | Dependency-free OpenAI client · runs the benchmark prompts against the API |
| `tools/ai-compare/run-experiment.mjs` · `variants.mjs` · `score.mjs` | Prompt-variant experiment · builds the variants · objective scoring of every candidate |
| `scripts/container-smoke-test.sh` | Starts the image like an orchestrator would and checks 39 things (output in section 12.1) |
| `scripts/api-demo.sh` | Starts a server and prints each request with its real response |

### 10.6 CI, editor and community files (`.github/`, `.cursor/`)

| Path | What it is |
|------|------------|
| `.github/workflows/ci.yml` | Verify (Node 20 and 22), quality, audit, container, one required "CI complete" check |
| `.github/workflows/canary.yml` | After each production deploy, every 6 hours and on demand: runs the canary and requires PostgreSQL |
| `.github/workflows/codeql.yml` | Static security analysis on pushes and pull requests to `main`, and weekly |
| `.github/workflows/release.yml` | On a `vX.Y.Z` tag: verify, smoke-test, publish the image to GHCR with provenance and SBOM, create the release |
| `.github/dependabot.yml` | Weekly dependency updates for npm, GitHub Actions and the base image |
| `.github/CODEOWNERS` · `.github/pull_request_template.md` | Review ownership · the checklist every pull request starts with |
| `.cursor/rules/taskflow.mdc` | Project rules for the editor: architecture, style, commit conventions |
| `.cursor/mcp.json` | Registers the project's file-system MCP server for the editor |

### 10.7 Documentation (`docs/`)

| Path | What it is |
|------|------------|
| `docs/operations.md` | The operator's runbook: configuration, probes, logs, playbooks, the database |
| `docs/backend-api.md` | What Axios, Postman, Sentry and Swagger are and which of them this project uses |
| `docs/api/openapi.json` | The OpenAPI 3.1 contract, verified against the real server |
| `docs/api/TaskFlow.postman_collection.json` · `TaskFlow.postman_environment.json` | The Postman collection (happy path, planner, errors) and its environment |
| `docs/adr/README.md` | Index of the architecture decision records |
| `docs/adr/0001-arquitectura-por-capas-y-workspace.md` · `0002-express-5-y-modulos-es.md` · `0003-persistencia-en-memoria.md` · `0004-validacion-manual-estricta.md` · `0005-fetch-en-lugar-de-axios.md` · `0006-un-solo-origen.md` · `0007-contrato-de-errores.md` · `0008-contenedor-y-despliegue.md` | Layers and workspace · Express 5 · memory persistence · strict validation · `fetch` over Axios · one origin · error contract · container as artefact |
| `docs/adr/0009-postgresql-en-neon-detras-de-un-repositorio.md` | PostgreSQL behind a repository |
| `docs/adr/0010-modelo-de-tarea-tipo-planner.md` | The planner task model, timer, repeat and import |
| `docs/adr/0011-panel-de-estadisticas-con-svg-propio.md` | The dashboard: server-side statistics, hand-built SVG |

### 10.8 Course documentation (`docs/ai/`)

Phase 2 of the course was about working with AI assistants. This folder is that coursework: it is documentation and evidence, not part of the running application. Section 18 explains how it fits.

| Path | What it is |
|------|------------|
| `docs/ai/README.md` | Index and status of the coursework |
| `docs/ai/01-comparativa-asistentes.md` | The assistant comparison: method, accounts and models, benchmark, results, limits |
| `docs/ai/02-flujo-cursor.md` | Setup and hands-on labs with an AI editor, with evidence |
| `docs/ai/03-prompts.md` | Every benchmark prompt, verbatim |
| `docs/ai/04-refactorizacion-y-mcp.md` | The layered refactor, the quality gates and the verified MCP server |
| `docs/ai/05-prompt-engineering.md` | Roles, few-shot and the with-versus-without-AI experiment |
| `docs/ai/06-reflexion.md` | Risks and benefits, each backed by an incident from this project |
| `docs/ai/capturas/` | Evidence screenshots of the editor labs (`L1-chat-1.png`, `L1-chat-2.png`, `L2-edicion.png`, `L3-resultado.png`) and their `README.md` |
| `docs/ai/ejercicios/prompts.json` · `variants.json` | The benchmark prompts and the prompt variants, as data |
| `docs/ai/ejercicios/bugs/` | Four buggy modules with nine planted faults (`B1-progress.js`, `B2-remove.js`, `B3-storage.js`, `B4-render.js`) and `ground-truth.json` |
| `docs/ai/ejercicios/candidatos/` | The candidate solutions the benchmark scores. One folder per participant, each with `debounce.js`, `history.js`, `parseQuickAdd.js` and `sortTasks.js`: `claude/`, `chatgpt/`, `copilot/`, `chatgpt-zero-shot/`, `chatgpt-rol/`, `chatgpt-few-shot/`, `_control-negativo/`. `manual/` holds my own no-AI `history.js` and its `README.md` |
| `docs/ai/resultados/claude/` · `docs/ai/resultados/chatgpt/` · `docs/ai/resultados/copilot/` | The recorded answers to the benchmark prompts (`B1`–`B4`, `C1`–`C4`, and `G1`–`G4` for the code generation tasks) |
| `docs/ai/resultados/copilot-labs/` | Verbatim evidence of the Copilot labs: `L1-respuesta.md`, `L2-diff.md`, `L3-informe.md` |
| `docs/ai/resultados/mcp-verificacion.txt` · `rubrica-autor.md` · `score.md` | Output of `npm run mcp:verify` · my scoring sheet for the rubrics · the generated objective score table |

## 11. Quality and testing

Real output, captured on 2026-12-04 with Node v20.11.1 (Windows). Test names are in Spanish.

### 11.1 The full gate

```text
$ npm run lint
> eslint .                                   (no output: 0 problems)

$ npm run typecheck
> tsc -p tsconfig.json && tsc -p tsconfig.server.json   (no output: 0 errors)

$ npm test
# tests 651
# suites 0
# pass 650
# fail 0
# cancelled 0
# skipped 1
# todo 0

$ npm run build
Rebuilding...
Done in 944ms.                               (public/css/output.css: 26,596 bytes)
```

The one skipped test is the `SIGTERM` shutdown test: Windows does not deliver that signal to Node's handlers, so it is skipped here and runs on Linux in the CI. The same behaviour is also checked inside the real container (see 12.1).

### 11.2 Test pyramid

| Folder | Tests | What it proves |
|--------|------:|----------------|
| `test/unit` | 133 | Client domain, **network layer** (every failure: offline, timeout, 4xx, 5xx, bad JSON) and state (serial writes, states, resync) |
| `test/integration` | 113 | The **real `index.html`** in jsdom talking to a **real Express server over HTTP**: add, validate, complete, delete, filter, search, edit, keyboard focus, XSS, loading/error/retry, offline, two tabs |
| `test/server` | 284 | Config, validators, services, middlewares, **HTTP integration of every endpoint and error**, process lifecycle (port in use, refusing to start, graceful shutdown) and the **contract** with OpenAPI and Postman |
| `test/ai` | 26 | The AI-assistant benchmark, its API client and the prompt-variant builder |
| `test/docs` | 70 | Every documentation link resolves; the repo contains no secrets or personal paths |
| `test/mcp` | 11 | The MCP server speaks the protocol and **cannot read or write outside the project** |
| `test/tools` | 14 | Test runner, canary helpers |
| `test/canary` | 25 | Health checks on a deployment: page, assets, module graph, dashboard, headers and **the whole API**, including `/stats`, export and the storage in use (run separately, see 11.6) |

### 11.3 Coverage

```text
$ npm run test:coverage
# tests 530
# pass 529
# fail 0
# skipped 1
# --- coverage (public/ and server/ files) ---
# file                                            | line % | branch % | funcs %
# public/js/api/client.js                         | 100.00 |    98.36 |  100.00
# public/js/app.js                                | 100.00 |    89.92 |   94.74
# public/js/dashboard/charts.js                   | 100.00 |    92.63 |  100.00
# public/js/dashboard/dashboard.js                | 100.00 |    91.67 |   98.51
# public/js/domain/tasks.js                       | 100.00 |    98.62 |  100.00
# public/js/domain/validation.js                  | 100.00 |   100.00 |  100.00
# public/js/state/store.js                        | 100.00 |   100.00 |   98.41
# public/js/ui/view.js                            | 100.00 |    93.06 |  100.00
# server/src/app.js                               | 100.00 |   100.00 |  100.00
# server/src/config/env.js                        | 100.00 |    96.67 |  100.00
# server/src/config/vercel-env.js                 | 100.00 |   100.00 |  100.00
# server/src/controllers/task.controller.js       | 100.00 |   100.00 |  100.00
# server/src/db/migrate.js                        | 100.00 |   100.00 |  100.00
# server/src/db/migrations.js                     | 100.00 |   100.00 |  100.00
# server/src/db/neon.js                           | 100.00 |   100.00 |   83.33
# server/src/domain/dates.js                      | 100.00 |   100.00 |  100.00
# server/src/domain/stats.js                      | 100.00 |   100.00 |  100.00
# server/src/index.js                             |  87.04 |    85.71 |   76.92
# server/src/middlewares/error-handler.js         | 100.00 |   100.00 |  100.00
# server/src/middlewares/http-guards.js           | 100.00 |   100.00 |  100.00
# server/src/middlewares/method-not-allowed.js    | 100.00 |   100.00 |  100.00
# server/src/middlewares/rate-limit.js            | 100.00 |    90.00 |  100.00
# server/src/middlewares/request-id.js            | 100.00 |   100.00 |  100.00
# server/src/middlewares/request-logger.js        | 100.00 |   100.00 |  100.00
# server/src/middlewares/security-headers.js      | 100.00 |   100.00 |  100.00
# server/src/repositories/index.js                | 100.00 |   100.00 |  100.00
# server/src/repositories/memory.repository.js    | 100.00 |   100.00 |  100.00
# server/src/repositories/postgres.repository.js  | 100.00 |    96.15 |  100.00
# server/src/routes/task.routes.js                | 100.00 |   100.00 |  100.00
# server/src/services/task.service.js             | 100.00 |    98.15 |  100.00
# server/src/services/transfer.js                 | 100.00 |    96.93 |  100.00
# server/src/utils/logger.js                      | 100.00 |    92.31 |  100.00
# server/src/validators/stats.validator.js        | 100.00 |   100.00 |  100.00
# server/src/validators/task.validator.js         | 100.00 |   100.00 |  100.00
# all files (incl. tests)                         |  99.81 |    96.88 |   97.46
```

The table is abridged to the source files, without the uncovered-lines column. Coverage is 99.81 % of lines. `server/src/index.js` (the `main()` function and the signal handlers) is the one file under 100 % because those lines only run in **child processes**, which the tests do exercise (refusing to start, port in use, graceful shutdown) but the coverage tool does not merge. I closed every other gap with a test rather than leaving a round number to look at.

### 11.4 Mutation testing — do the tests actually catch bugs?

100 % coverage proves lines ran, not that tests would notice a bug. `tools/quality/mutation-smoke.mjs` defines **140 mutants** (it started with 67 and grew with every feature: persistence, import/export, statistics, the Planner interface and the dashboard). It introduces deliberate faults one at a time (client, network layer **and server**: a missing 404, a 200 instead of 201, a 500 that leaks its message, CORS open to `*`...), always restores the code, and requires the suite to fail every time. One mutant was found to be *equivalent* (it cannot change behaviour) and is documented in the tool instead of being "killed" with an artificial test.

<details>
<summary><code>npm run quality:mutation</code> — output of the original run of 67 mutants, 67/67 detected (click to expand)</summary>

```text
detectado     getStats divide entre cero
detectado     filtro pending devuelve las completadas
detectado     el filtro de prioridad se ignora
detectado     la búsqueda no quita las tildes
detectado     la búsqueda exige solo UNA palabra en vez de todas
detectado     sanitizeTasks admite ids repetidos
detectado     límite de título exclusivo (>= en vez de >)
detectado     normalizeTitle no colapsa espacios
detectado     la tarea nueva se añade al final
detectado     addTask no valida el título antes de ir a la red
detectado     setStatus acepta cualquier valor
detectado     cambiar un filtro no cancela la edición
detectado     startEdit no comprueba que la tarea exista
detectado     saveEdit no cierra el editor
detectado     la búsqueda no se limita a 120 caracteres
detectado     toggleTask envía el mismo estado en vez de invertirlo
detectado     removeTask no quita la tarea de la lista
detectado     las operaciones de escritura ya no van en serie
detectado     busy no se apaga al terminar
detectado     un 404 no resincroniza la lista
detectado     un suscriptor roto rompe el almacén en vez de aislarse
detectado     los datos del servidor no se saneán al cargar
detectado     un 5xx deja pasar el mensaje técnico del servidor
detectado     la petición no tiene tiempo máximo
detectado     el id no se codifica en la URL
detectado     ningún fallo se considera reintentable
detectado     listTasks acepta respuestas que no son una lista
detectado     XSS: el título se escribe con innerHTML
detectado     XSS: el mensaje de error de red se escribe con innerHTML
detectado     el aviso de error de red nunca se muestra
detectado     se dice 'sin tareas' mientras todavía carga
detectado     el botón de enviar no se desactiva mientras se espera
detectado     el contador de resultados no se actualiza
detectado     Limpiar filtros siempre visible
detectado     un envío mientras hay una operación en curso duplica la tarea
detectado     se pierde el foco al eliminar
detectado     se pierde el foco al completar
detectado     se pierde el foco tras guardar la edición
detectado     cualquier tecla cancela la edición
detectado     al abrir la edición no se enfoca el título
detectado     borrar o editar un id inexistente ya no lanza NOT_FOUND
detectado     la tarea nueva se guarda al final en vez de la primera
detectado     eliminarCompletadas borra las pendientes
detectado     el servicio devuelve referencias internas en vez de copias
detectado     un título vacío se acepta
detectado     el límite de título del servidor es exclusivo
detectado     POST acepta campos que no debería (asignación masiva)
detectado     completed acepta cualquier tipo
detectado     PATCH acepta un cuerpo vacío
detectado     crear responde 200 en vez de 201
detectado     borrar responde 200 en vez de 204
detectado     DELETE sobre la colección borra sin exigir ?completed=true
detectado     el 404 de NOT_FOUND se convierte en 500
detectado     el 500 filtra el mensaje técnico al cliente
detectado     los errores 4xx de Express se convierten en 500
detectado     el límite de peticiones no limita
detectado     CORS abierto a cualquier origen
detectado     no se aplican las cabeceras de seguridad
detectado     se anuncia la tecnología del servidor (X-Powered-By)
detectado     el límite del cuerpo JSON es de 10 MB
detectado     no se exige Content-Type: application/json
detectado     las respuestas de la API se pueden cachear
detectado     al apagar no se marca el servidor como no listo
detectado     un X-Request-Id peligroso del cliente se acepta
detectado     el 405 no informa de los verbos permitidos
detectado     el servidor arranca sin PORT
detectado     CORS_ORIGIN admite orígenes con ruta

Mutantes detectados: 67/67
```

**What was verified after that run.** Each batch of mutants added later was run against the final code, with every mutant detected: the persistence and Planner server batch, the 12 for the Planner interface (board, calendar, subtasks, import) and the 13 for the dashboard and its filters. Several of them first **survived** and exposed missing tests (a one-day period in the statistics filter, the chart cursor snapping to the nearest week, and others); the tests were added and the mutants re-run. **The full run, on 2026-12-04:** all 140 mutants against the code of `main` gave 138 detected, 0 survivors and 2 obsolete (they targeted code that I had changed since; the stale ones are what turned the CI red). I updated those two and they are detected. The CI then ran all 140 on the fix branch and **passed**: 32 minutes on a GitHub runner, and about 2 to 3 hours on my machine. `npm run quality:mutation` reproduces it, and a quick static check lists any obsolete mutant without running the suite.

</details>

### 11.5 Contract tests — the documentation cannot lie

`test/server/contract.test.js` checks the OpenAPI file and the Postman collection against the **real server**: the documented routes are exactly the implemented ones; for every operation and status code the server answers with that status and a body that **satisfies the schema**; the error codes in the contract are the ones the server sends (and vice versa); and the **whole Postman collection runs in order** against the server. If someone changes a status code without updating the docs, `npm test` fails.

### 11.6 Canary tests — is the deployment healthy?

A canary checks the **deployment**, not the code. It runs after every production deploy, every 6 hours and on demand ([`canary.yml`](.github/workflows/canary.yml)). It now also exercises the **API** with read-only and must-be-rejected requests (it never writes data). Real output against the production deployment (a local `npm start` gives 24 passes and 1 skip: the HTTPS check does not apply to `http://localhost`):

```text
$ EXPECT_STORAGE=postgres BASE_URL=https://taskflow-eosin-five.vercel.app npm run test:canary
ok 1 - la página principal responde 200 con HTML
ok 2 - el HTML contiene la estructura esencial de la aplicación
ok 3 - el CSS enlazado se sirve, es CSS y contiene las clases de Tailwind que usa la app
ok 4 - el grafo completo de módulos JavaScript se sirve (ningún import roto)
ok 5 - el panel de estadísticas se sirve, con su estructura, y su grafo de módulos no tiene imports rotos
ok 6 - la página principal responde en menos de 3000 ms (mediana de 3 peticiones)
ok 7 - una ruta inexistente devuelve 404 (no un 200 que oculte errores)
ok 8 - SEGURIDAD: no se exponen archivos de configuración ni secretos
ok 9 - SEGURIDAD: se envían las cabeceras de seguridad (CSP estricta, nosniff, anti-iframe...)
ok 10 - SEGURIDAD: se sirve por HTTPS cuando el destino es remoto
ok 11 - API: /health responde 200 y dice que está viva
ok 12 - API: /health declara el almacenamiento y, si se exige, es el esperado (una base de datos que no llega no pasa inadvertida)
ok 13 - API: /ready responde 200 (puede recibir tráfico)
ok 14 - API: GET /tasks devuelve una lista JSON
ok 15 - API: un POST sin título se rechaza con 400 y un error estructurado (y no crea nada)
ok 16 - API: un DELETE de una tarea que no existe devuelve 404 (y no borra nada)
ok 17 - API: una ruta inexistente bajo /api devuelve 404 en JSON
ok 18 - SEGURIDAD API: los errores no filtran trazas ni detalles técnicos
ok 19 - SEGURIDAD API: CORS no está abierto a cualquier origen
ok 20 - SEGURIDAD API: las respuestas no se cachean, no anuncian la tecnología y llevan las cabeceras de seguridad
ok 21 - API: informa del límite de peticiones y de su identificador de petición
ok 22 - API: GET /stats devuelve el informe completo con su forma y las opciones de los filtros
ok 23 - API: GET /stats rechaza filtros inválidos con un 400 estructurado
ok 24 - API: GET /tasks/export descarga el archivo en JSON y en CSV (y rechaza otros formatos)
ok 25 - API: POST /tasks/import rechaza un archivo inválido sin importar nada (todo o nada)
# tests 25
# pass 25
# fail 0
# skipped 0
```

### 11.7 Continuous integration

See [section 12](#12-devops-container-and-pipeline): lint, types, tests on **Node 20 and 22**, coverage, mutation, dependency audit, container build and smoke test.

## 12. DevOps: container and pipeline

### 12.1 The container

The `Dockerfile` is multi-stage and the final image is a bare Alpine with **only the `node` binary** (npm and yarn do not exist in it; deleting them in a later layer would not shrink the image). It was built and tested for real, not just written:

| Property | How |
|----------|-----|
| Small and clean | Stages `deps` (production only), `build` (Tailwind) and `runtime`; no tests, tools or package managers |
| **Non-root** | Runs as uid 1000 |
| Hardened by `docker-compose.yml` | Read-only filesystem, all Linux capabilities dropped, `no-new-privileges`, 256 MB and 100 processes max |
| Healthy | `HEALTHCHECK` on `/api/v1/health`; `/ready` goes to 503 while shutting down |
| **Graceful stop** | `STOPSIGNAL SIGTERM` and `CMD ["node", …]` (not `npm start`, which does not forward signals) |
| Reproducible | Single lockfile, `npm ci`, pinned base tags kept fresh by Dependabot |
| Linted | `hadolint` (Dockerfile), `shellcheck` (scripts) and `actionlint` (workflows) pass with no warnings |

`bash scripts/container-smoke-test.sh <image>` starts the image like an orchestrator would and checks it. Output (captured on 2026-12-04, Docker 29 on Debian/WSL2, image built from the code in this repository):

```text
== Arrancando taskflow:local (puerto 3199)
== 1. Healthcheck de Docker
  ✔ el contenedor pasa a 'healthy'
== 2. API
  ✔ GET /api/v1/health responde 200
  ✔ GET /api/v1/ready responde 200
  ✔ /health declara el almacenamiento (sin DATABASE_URL: memory)
  ✔ POST /tasks responde 201
  ✔ la tarea creada aparece en GET /tasks
  ✔ POST sin título responde 400
  ✔ POST /tasks/:id/timer/start responde 200
  ✔ arrancarlo otra vez responde 409
  ✔ POST /tasks/:id/timer/stop responde 200
  ✔ GET /tasks/export?format=csv descarga un CSV
  ✔ POST /tasks/import importa un CSV (201)
  ✔ una importación inválida responde 400
  ✔ GET /stats devuelve el informe (200)
  ✔ GET /stats con un filtro inválido responde 400
  ✔ DELETE de un id inexistente responde 404
  ✔ DELETE de la tarea creada responde 204
  ✔ una ruta inexistente responde 404 en JSON
  ✔ una URL mal codificada responde 400 sin filtrar trazas
== 3. Frontend y cabeceras de seguridad
  ✔ GET / sirve la página
  ✔ el CSS compilado está en la imagen
  ✔ el panel de estadísticas se sirve (dashboard.html)
  ✔ los módulos del panel se sirven como JavaScript
  ✔ Content-Security-Policy presente
  ✔ X-Content-Type-Options: nosniff
  ✔ X-Frame-Options: DENY
  ✔ no se anuncia X-Powered-By
  ✔ no se exponen archivos fuera de public
  ✔ no se expone .env
== 4. Seguridad del contenedor
  ✔ no se ejecuta como root (uid 1000)
  ✔ no hay herramientas de desarrollo (no existe tailwindcss)
  ✔ no hay gestor de paquetes (no existe npm) en la imagen final
  ✔ no se han copiado los tests ni la documentación
  · tamaño de la imagen: 202 MB
  ✔ la imagen es ligera (< 250 MB; el binario de Node pesa ~150 MB)
== 5. Apagado ordenado (SIGTERM)
  ✔ se apagó con código 0 (apagado ordenado)
  ✔ registró shutdown_started y shutdown_complete
== 6. Configuración inválida: se niega a arrancar con un mensaje claro
  ✔ con PORT=abc termina con código 1
  ✔ el mensaje de error es claro
  ✔ no vuelca trazas de pila

PRUEBA DE HUMO SUPERADA
```

### 12.2 The pipeline

| Job (`ci.yml`) | What it does |
|----------------|--------------|
| **Verify** (Node 20 and 22) | `npm ci`, lint, types, all tests, Tailwind build |
| **Quality** | Coverage and the full mutation test: all 140 mutants, about 30 minutes on a runner (`timeout-minutes: 60`) |
| **Audit** | `npm audit --omit=dev --audit-level=high` **blocks** the pipeline; the development audit is informative |
| **Container** | Builds the image and runs the smoke test above |
| **CI complete** | One required check that is red if any other job failed or was cancelled |
| **Canary** (`canary.yml`) | After each production deploy, every 6 hours and on demand: 25 checks against the live site, requiring `"storage":"postgres"` in production |
| **CodeQL** (`codeql.yml`) | Static security analysis, also weekly |
| **Dependabot** | Weekly pull requests for npm, GitHub Actions and the base image |
| **Release** (`release.yml`) | On a `vX.Y.Z` tag: verify, check that the tag matches `package.json`, smoke-test, publish the image to GHCR **with provenance and SBOM**, create the GitHub release from the CHANGELOG |

### 12.3 Operating it

Everything an operator needs is in [`docs/operations.md`](docs/operations.md): configuration table, health probes, how to read the structured logs, a playbook for the failures you will actually meet (500s, port in use, 429s, CORS, "my tasks disappeared") and an honest list of what is still missing for real production.

## 13. Security

| Measure | Evidence |
|---------|----------|
| **Never trust the client**: strict server-side validation (types, 120-char limit, unknown fields rejected, prototype pollution ignored) | `validators.test.js`, `api.test.js`; mutants "accepts unknown fields" and "empty title accepted" are detected |
| User text **and server error messages** are written with `textContent`, never parsed as HTML | End-to-end tests inject `<img onerror>` through the form, the API and error responses; nothing executes. Both XSS mutants are detected |
| **Strict CSP**: `script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'`… applied by the server to every response | `csp.test.js`, the canary and the container smoke test. A real browser enforced it on the previous version |
| **Errors never leak internals**: a 500 is a fixed generic message; the stack trace goes to the log only | Tests inject an error containing a fake database password and assert it never reaches the response |
| CORS **closed by default**; origins are listed one by one and `*` is rejected at startup | `config.test.js`, `api.test.js`, canary |
| Rate limiting (429 + `Retry-After`), 10 KB body limit, `Content-Type` enforced, path traversal blocked | `api.test.js`; the matching mutants are detected |
| Request bodies are **never logged**; client-supplied request ids are sanitised | `api.test.js` |
| Configuration only from the environment; the server **refuses to start** if it is invalid; `.env` is git-ignored and docker-ignored | `config.test.js`, `lifecycle.test.js`, smoke test |
| Non-root, read-only container without capabilities | Smoke test and `docker compose` |
| Dependencies: 4 at runtime, **0 vulnerabilities**; the CI blocks on high severity; CodeQL; Dependabot | `npm audit --omit=dev`. See [SECURITY.md](SECURITY.md) for the moderate dev-tooling findings accepted until a newer Node |
| **Import is untrusted input**: every row passes the API's own per-field rules, all or nothing, 500 tasks and 1 MB at most; ids, `completed` and timers in a file are ignored; CSV cells starting with `=`, `+`, `-` or `@` are neutralised on export (formula injection) | `transfer.test.js`, `api.test.js`; the matching mutants are detected |
| **SQL injection**: every value reaches PostgreSQL as a bound parameter, never concatenated; `CHECK` constraints as a second defence; the connection string is never echoed in errors or logs | `repository.test.js` (real SQL on PGlite), `storage.test.js` |
| The dashboard writes every report value with `textContent` and checks the report's shape before drawing it | `dashboard.test.js` injects `<img onerror>` through titles, labels and assignees |
| No secrets or personal paths in the repository | `test/docs/no-leaks.test.js` scans every text file on every run |

## 14. Accessibility

- Whole interface usable with the keyboard; visible `:focus-visible` rings.
- "Skip to main content" link; semantic landmarks (`header`, `main`, `aside`, `nav`, `search`).
- Every control has a programmatic name: `label for`, wrapping labels in the editor, and per-task `aria-label` (`Completar: …`, `Editar: …`, `Eliminar: …`).
- `aria-live="polite"` on statistics, the results counter and the loading status; `role="alert"` on form and network errors.
- `aria-busy` on the list while it loads or saves; `aria-pressed` on filter buttons.
- **Focus is managed** after the list re-renders (toggle, delete, edit, save, cancel, clear filters) — covered by end-to-end and mutation tests.
- `prefers-reduced-motion` disables animations, including the loading spinner.
- **Board and calendar:** every card has buttons to move it, so drag and drop is never the only way; a calendar cell has an `aria-label` with its date and task count; its tasks are buttons that open the editor.
- **Dashboard:** every chart has a **table view** and an accessible name; tooltips open on keyboard focus, and the line chart answers the arrow keys; statuses are never colour alone (✓ / ▲ plus text); the "last updated" text is a live region.
- Native `<input type="date">` for dates and `<details>` for the subtask list and the extra options: browser behaviour I did not have to reimplement or test.

## 15. Deployment

| Option | Status | Notes |
|--------|--------|-------|
| **Container** (`docker compose up --build`, or the image published to GHCR by the release workflow) | **Primary artifact**, verified here | API and frontend in one process and one origin. Needs a container host |
| **Vercel + Neon** | The frontend is static and the API runs as a function through `api/index.js`, storing tasks in **Neon PostgreSQL** | **Works with persistence** when a connection string is available (the Neon integration creates `TASKFLOW_DATABASE_URL`; `DATABASE_URL` also works). Without one it falls back to memory, which **does** lose data in serverless: check `GET /api/v1/health` → `"storage":"postgres"` (ADR 0009 and 0008) |

Why the choice matters: the server is a long-running process with in-memory state. A static host cannot run it, so a frontend deployed there alone would show the "could not connect" error state. See [ADR 0008](docs/adr/0008-contenedor-y-despliegue.md).

### 15.1 Vercel and Neon, step by step

1. Import the repository in Vercel (**Add New → Project**). `vercel.json` already sets the build command, the output folder and the `/api/*` rewrite.
2. In the project, **Storage → Create → Neon** (Marketplace). The integration adds the connection string as environment variables, prefixed with the project name (for example `TASKFLOW_DATABASE_URL`) for Production and Preview. The adapter accepts `DATABASE_URL`, `TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL` and `POSTGRES_URL`.
3. Redeploy: variables are read when the deployment is built.
4. Check it: `curl -s https://<your-deployment>/api/v1/health` must answer `"storage":"postgres"`. The first request that needs the database creates the tables.
5. Preview deployments are protected by Vercel Authentication by default; only production is public. To show someone a change, merge it and let production deploy.

`.github/workflows/canary.yml` runs after each production deploy and **fails if `/health` says `memory`**, so a database that stops reaching the deployment is caught within minutes instead of being discovered as lost data.

### 15.2 Container

```bash
docker compose up --build                       # http://localhost:3000, read-only filesystem, no capabilities
docker run --rm -p 3000:3000 -e DATABASE_URL="…" taskflow:local     # with PostgreSQL
```

The image only contains the `node` binary and the production dependencies; the release workflow publishes it to GHCR with provenance and an SBOM on every version tag.

## 16. Git workflow and versions

One `feature/*` branch per step, merged into `main` with `--no-ff`, each stage tagged. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/). The CI runs on `main`, on every `feature/**` and `release/**` branch and on pull requests, so a change is validated **before** it reaches `main`; I learned to rely on that after a mutant I had not updated turned the CI red on `main` and I only saw it afterwards.

| Tag | Content |
|-----|---------|
| `v0.1-setup` … `v1.0.0` | Phase 1: HTML, CSS (plain, then Tailwind), JavaScript, accessibility, deployment |
| `v2.0-ai-01` … `v2.0.0` | Phase 2: AI-assisted development, refactor to layers, quality gates, MCP, security headers |
| `v3.0.0` | Phase 3: REST API, network layer in the client, container, CI/CD, contract and operations docs |
| `v3.1.0` | Phase 3, extended: Planner-style tasks, timer, list / board / calendar, import and export, statistics dashboard, PostgreSQL |

```bash
git checkout v1.0.0              # inspect the project as it was after phase 1
git checkout main                # come back
git log --oneline --graph --all  # see branches and merges
```

See the [CHANGELOG](CHANGELOG.md).

## 17. Documentation index

| Document | Read it when you want to… |
|----------|---------------------------|
| [`README.md`](README.md) · [`README.es.md`](README.es.md) | understand the whole repository (this file) |
| [`docs/operations.md`](docs/operations.md) | run it, configure it, read its logs, or fix it at three in the morning |
| [`docs/api/openapi.json`](docs/api/openapi.json) | see the exact API contract (OpenAPI 3.1), or generate a client from it |
| [`docs/api/TaskFlow.postman_collection.json`](docs/api/TaskFlow.postman_collection.json) · [`TaskFlow.postman_environment.json`](docs/api/TaskFlow.postman_environment.json) | try the API with Postman: happy path, planner endpoints and intentional errors, each with assertions |
| [`docs/adr/`](docs/adr/README.md) | know **why** a decision was made: eleven records with context, alternatives and consequences |
| [`docs/backend-api.md`](docs/backend-api.md) | see what Axios, Postman, Sentry and Swagger are, and which of them this project actually uses |
| [`CHANGELOG.md`](CHANGELOG.md) | see what changed in each version |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | change the code without breaking the architecture rules |
| [`SECURITY.md`](SECURITY.md) | report a vulnerability, or review the security design |
| [`docs/ai/`](docs/ai/README.md) | read the Phase 2 coursework: assistant comparison, benchmark, labs, reflection |

The API is documented three ways on purpose, and a test (`test/server/contract.test.js`) fails if any of them stops matching the server: the OpenAPI file, the Postman collection and the real-output transcripts in [section 8](#8-rest-api).

## 18. Context: the course and the AI work

This repository is cumulative coursework, and the history is part of it:

| Phase | What I built | Where it lives |
|-------|--------------|----------------|
| 1 | The static task manager: HTML, CSS (plain, then Tailwind), JavaScript, accessibility, first deployment | tags `v0.1-setup` … `v1.0.0` |
| 2 | Working with AI assistants, the refactor into layers, quality gates (tests, types, mutation, canary), MCP, security headers | tags `v2.0-ai-01` … `v2.0.0`, and [`docs/ai/`](docs/ai/README.md) |
| 3 | This backend: REST API, network layer, container, CI/CD, contract and operations documentation | `v3.0.0` |
| 3, extended | Planner-style tasks, timer, three views, import/export, statistics dashboard, PostgreSQL | `v3.1.0` |

In Phase 2 I compared AI assistants with a benchmark I could reproduce, and I also solved one problem myself, without assistance, to have a baseline (12 of 13 tests in 25 minutes; the failure was `options.limit || 50` turning `0` into `50`). Everything is in **[`docs/ai/`](docs/ai/README.md)**:

| Document | Content |
|----------|---------|
| [01 Assistant comparison](docs/ai/01-comparativa-asistentes.md) | A reproducible benchmark with objective scoring (generated functions run against tests; 9 planted bugs; a negative control) and the rubric-scored concept questions |
| [02 Cursor workflow](docs/ai/02-flujo-cursor.md) | Setup, project rules, hands-on labs with acceptance criteria and recorded evidence |
| [03 Prompt catalogue](docs/ai/03-prompts.md) | Every prompt, verbatim |
| [04 Refactoring and MCP](docs/ai/04-refactorizacion-y-mcp.md) | The layered refactor, the quality gates and a verified MCP server |
| [05 Prompt engineering](docs/ai/05-prompt-engineering.md) | Roles, few-shot and the with-versus-without-AI experiment |
| [06 Reflection](docs/ai/06-reflexion.md) | Risks and benefits, each backed by an incident from this project |

> **A note on rigour.** Every result in those documents comes from a documented run. Anything I could not measure (for example the exact model version behind a chat window) is marked as not recorded and no figure is invented. The files `tools/ai-compare/*` and `npm run ai:score` reproduce the objective part offline.

None of that is needed to run or deploy TaskFlow: it is documentation and evidence, which is why it sits under `docs/ai/` and not in the application.

## 19. Known limitations and roadmap

**Limitations**

- **Without `DATABASE_URL`, data lives in the server's memory** and is lost on restart; with it, tasks persist in PostgreSQL (ADR 0009).
- **One shared task list:** there are no users, so everyone who reaches the API sees and changes the same tasks.
- **No authentication or authorisation yet:** anyone who can reach the API can change every task. Do not expose it to the internet as it is.
- The server speaks HTTP; TLS is expected to be terminated by a proxy or the platform.
- The Postman collection is verified by the contract test's runner; it has not been run with Postman's own Runner or Newman in this environment.
- Verified in Chrome and in jsdom; responsive layout is not covered by automated visual tests.
- Filters and search are not persisted (by design).
- **Time zones:** the statistics compare dates in UTC (a task completed just after midnight local time can count for the next UTC day), while the interface uses the user's local calendar.
- The live timer uses the **server's** start instant; a wrong clock on the user's device skews only the number shown while it runs.
- The calendar shows each task on its due date only (no start-to-due ranges), and dragging cards needs a pointer (the buttons give the same function by keyboard).
- The dashboard was checked in desktop Chrome with sample data; its mobile layout is built with responsive classes but has not been verified visually.

**Roadmap:** authentication and per-user data · metrics and error tracking (Sentry) · a shared rate limiter · end-to-end tests in a real browser (Playwright) · dark mode · i18n.

## 20. Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, workflow, architecture rules.
- [SECURITY.md](SECURITY.md) — reporting a vulnerability and the security design.
- [`docs/adr`](docs/adr/README.md) — the reasons behind each architecture decision.
- [MIT License](LICENSE) © 2026 Unopunto80Jogan.
