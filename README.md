<div align="center">

# TaskFlow

**A task manager with a REST API (Node.js + Express 5) and a framework-free frontend — layered architecture, PostgreSQL, 642 tests, strict CSP, a hardened container and a full CI/CD pipeline.**

[![CI](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml)
[![Canary](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-339933.svg)](.nvmrc)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-4-brightgreen.svg)](server/package.json)

**English** · [Español](README.es.md)

### [🚀 Live demo](https://taskflow-eosin-five.vercel.app/)

<img src="assets/screenshot.png" alt="TaskFlow showing five tasks, the search box, the priority filter and the statistics panel" width="760">

</div>

---

## Table of contents

1. [Features](#1-features)
2. [Tech stack](#2-tech-stack)
3. [Quick start](#3-quick-start)
4. [Scripts](#4-scripts)
5. [Architecture](#5-architecture)
6. [REST API](#6-rest-api)
7. [Project structure](#7-project-structure)
8. [Quality and testing](#8-quality-and-testing)
9. [DevOps: container and pipeline](#9-devops-container-and-pipeline)
10. [Security](#10-security)
11. [Accessibility](#11-accessibility)
12. [Deployment](#12-deployment)
13. [Git workflow and versions](#13-git-workflow-and-versions)
14. [AI-assisted development](#14-ai-assisted-development)
15. [Known limitations and roadmap](#15-known-limitations-and-roadmap)
16. [Contributing, security and license](#16-contributing-security-and-license)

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
| **Filters** | By status (all / pending / completed) **and** by priority; they combine |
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

> The server serves the frontend too (same origin, no CORS needed). Do **not** open `public/index.html` by double-clicking: the page needs the API and ES modules do not load over `file://`.

<details>
<summary>Troubleshooting</summary>

| Symptom | Cause and fix |
|---------|---------------|
| `No se pudo iniciar el servidor: El puerto no está definido` | There is no `PORT`. Copy `server/.env.example` to `server/.env` (see [`docs/operations.md`](docs/operations.md)) |
| `El puerto 3000 ya está en uso` | Another process owns the port. Change `PORT` or stop it (`netstat -ano \| findstr :3000` on Windows) |
| Page has no styling | `public/css/output.css` is generated. Run `npm run build` |
| The page says *No se pudo conectar con el servidor* | The server is not running or the page is not served by it. Start it with `npm start` |
| Tasks "disappeared" | Expected: data lives in the server's memory and is lost on restart (ADR 0003) |

</details>

## 4. Scripts

| Command | What it does |
|---------|--------------|
| `npm start` | Starts the server (API + frontend) |
| `npm run server:dev` | Same, with automatic reload (nodemon) |
| `npm run build` | Compiles and minifies Tailwind into `public/css/output.css` |
| `npm run dev` | Rebuilds the CSS on every change |
| `npm run lint` | ESLint over client, server and tests |
| `npm run typecheck` | TypeScript over the JSDoc types (`strict`) |
| `npm test` | All tests (642) |
| `npm run test:unit` · `npm run test:integration` · `npm run test:server` | One layer only |
| `npm run test:coverage` | Coverage of client and server |
| `npm run quality:mutation` | Mutation testing: breaks the code 67 ways and requires the tests to fail |
| `npm run test:canary` | Health checks against a deployment (`BASE_URL=... ` to change target) |
| `npm run check` | **lint + typecheck + tests + build** (what CI runs) |
| `npm run mcp:verify` | Verifies the MCP filesystem server |

## 5. Architecture

```text
 BROWSER                                              SERVER (Express 5)
 main.js ─► app.js (events, wiring)                   index.js ─► app.js: chain of middlewares
              │                                          request id → log → security headers → [CORS]
     ┌────────┴─────────┐                                → health → rate limit → no-store → JSON guard
     ▼                  ▼                                → body parser (10 KB) → routes → 404 → errors
 state/store.js     ui/view.js                                       │
 (async, serial     (DOM only)                              routes ─► controllers ─► services
  writes, states)                                           (map)     (validate,     (pure business
     │                                                                   HTTP)         logic)
     ▼
 api/client.js ── fetch ──► /api/v1/tasks
 domain/ (pure: filter, search, stats, sanitising)
```

| Client layer | File(s) | Responsibility | Tested with |
|--------------|---------|----------------|-------------|
| Domain | `domain/validation.js`, `domain/tasks.js` | Reads: filtering, search, statistics, sanitising untrusted data | Unit (frozen objects prove no mutation) |
| Network | `api/client.js` | The only module that talks to the server; turns every failure into one `ApiError` | Unit (every failure scenario) |
| State | `state/store.js` | Single source of truth, **serial writes**, loading/success/error states | Unit |
| View | `ui/view.js` | Reads/writes the DOM only | End to end (jsdom + real server) |
| Composition | `app.js`, `main.js` | Delegated events and wiring | End to end |

| Server layer | File(s) | Responsibility | Tested with |
|--------------|---------|----------------|-------------|
| Routes | `routes/task.routes.js` | Maps a verb + URL to a controller; knows nothing else | HTTP integration |
| Controllers | `controllers/task.controller.js` | Extracts input, **validates at the boundary**, calls the service, shapes the response | HTTP integration |
| Validators | `validators/task.validator.js` | Pure, strict validation (unknown fields rejected) | Unit |
| Services | `services/task.service.js`, `services/transfer.js` | Business logic (timer, repeat, import/export); **never imports Express** | Unit (no network) |
| Domain | `domain/dates.js`, `domain/stats.js` | Pure functions: calendar dates and the statistics report | Unit |
| Repositories | `repositories/*.js`, `db/*.js` | The task store behind one async contract: in memory or PostgreSQL (versioned, idempotent migrations) | Unit, and the **same contract tests on both** (PGlite runs the real SQL) |
| Middlewares | `middlewares/*` | Request id, logging, security headers, rate limit, guards, errors | Unit and HTTP |
| Config | `config/env.js` | 12-Factor: validates the environment, refuses to start if invalid | Unit |

**Key decisions** (each one has an [ADR](docs/adr/README.md))

- **The server is the source of truth.** The client keeps only the view state (filters). Writes wait for the server's confirmation, are **serialized**, and a failure never corrupts what is on screen.
- **Never trust the client:** every body is validated on the server (types, length, unknown fields). The client validates too, but only for fast feedback.
- **Errors have one shape** (`{ "error": { "code", "message", "details" } }`); a 500 is always generic and its stack trace goes to the log only.
- **Dependency injection everywhere** (service, logger, clock, ids, `fetch`, document), so everything is deterministic and testable without a network.
- **One origin:** the same process serves the API and the frontend, so the strict CSP needs no changes and CORS stays closed by default.

## 6. REST API

Prefix `/api/v1`. Bodies are JSON. Full contract: [`docs/api/openapi.json`](docs/api/openapi.json) (OpenAPI 3.1) and a [Postman collection](docs/api/TaskFlow.postman_collection.json) with the happy path and every intentional-error scenario. Background on the tools: [`docs/backend-api.md`](docs/backend-api.md).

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

## 7. Project structure

```text
taskflow/
├── server/                       # The REST API (an npm workspace)
│   ├── src/
│   │   ├── index.js              # entry point: config, listen, graceful shutdown
│   │   ├── app.js                # the middleware chain (createApp, no port)
│   │   ├── config/env.js         # 12-Factor: validated environment
│   │   ├── routes/ controllers/ services/ validators/
│   │   ├── middlewares/          # request id, logger, rate limit, security headers, errors, guards
│   │   └── utils/logger.js       # structured JSON logger
│   ├── .env.example              # configuration template (the real .env is git-ignored)
│   └── package.json
├── public/                       # The frontend (what the container serves)
│   ├── index.html  css/output.css (generated)
│   └── js/  main.js  app.js  api/client.js  domain/  state/store.js  ui/view.js
├── api/index.js                  # optional adapter for Vercel functions (demo)
├── src/input.css                 # Tailwind entry
├── test/                         # ALL tests live here
│   ├── unit/  integration/       #   client logic, network layer, state; end-to-end UI (jsdom + real server)
│   ├── server/                   #   server: unit, HTTP integration, lifecycle, contract (OpenAPI, Postman)
│   ├── ai/  docs/  mcp/  tools/  #   benchmark, docs links + leak scanner, MCP, tooling
│   └── canary/                   #   checks against a running deployment
├── tools/                        # ai-compare, canary, mcp, quality (runners, mutation)
├── scripts/                      # container smoke test, API demo
├── docs/                         # backend-api.md, operations.md, adr/ (decisions), api/ (OpenAPI, Postman), ai/
├── Dockerfile  docker-compose.yml  .dockerignore
├── .github/                      # workflows (ci, canary, codeql, release), dependabot, CODEOWNERS, PR template
├── eslint.config.js  tsconfig.json  tailwind.config.cjs  vercel.json  package.json
└── README.md  README.es.md  CHANGELOG.md  CONTRIBUTING.md  SECURITY.md  LICENSE
```

## 8. Quality and testing

Real output, captured on 2026-12-03 with Node v20.11.1 (Windows). Test names are in Spanish.

### 8.1 The full gate

```text
$ npm run lint
> eslint .                                   (no output: 0 problems)

$ npm run typecheck
> tsc -p tsconfig.json                       (no output: 0 errors)

$ npm test
# tests 642
# suites 0
# pass 641
# fail 0
# cancelled 0
# skipped 1
# todo 0

$ npm run build
Rebuilding...
Done in 944ms.                               (public/css/output.css: 26,596 bytes)
```

The one skipped test is the `SIGTERM` shutdown test: Windows does not deliver that signal to Node's handlers, so it is skipped here and runs on Linux in the CI. The same behaviour is also checked inside the real container (see 9.1).

### 8.2 Test pyramid

| Folder | Tests | What it proves |
|--------|------:|----------------|
| `test/unit` | 132 | Client domain, **network layer** (every failure: offline, timeout, 4xx, 5xx, bad JSON) and state (serial writes, states, resync) |
| `test/integration` | 111 | The **real `index.html`** in jsdom talking to a **real Express server over HTTP**: add, validate, complete, delete, filter, search, edit, keyboard focus, XSS, loading/error/retry, offline, two tabs |
| `test/server` | 282 | Config, validators, services, middlewares, **HTTP integration of every endpoint and error**, process lifecycle (port in use, refusing to start, graceful shutdown) and the **contract** with OpenAPI and Postman |
| `test/ai` | 26 | The AI-assistant benchmark, its API client and the prompt-variant builder |
| `test/docs` | 66 | Every documentation link resolves; the repo contains no secrets or personal paths |
| `test/mcp` | 11 | The MCP server speaks the protocol and **cannot read or write outside the project** |
| `test/tools` | 14 | Test runner, canary helpers |
| `test/canary` | 19 | Health checks on a deployment, **including the API** (run separately, see 8.6) |

### 8.3 Coverage

```text
$ npm run test:coverage
# file                                         | line % | branch % | funcs %
# public/js/api/client.js                      | 100.00 |   100.00 |  100.00
# public/js/app.js                             | 100.00 |    80.95 |  100.00
# public/js/domain/tasks.js                    | 100.00 |   100.00 |  100.00
# public/js/domain/validation.js               | 100.00 |   100.00 |  100.00
# public/js/state/store.js                     | 100.00 |   100.00 |   97.62
# public/js/ui/view.js                         | 100.00 |    91.84 |  100.00
# server/src/app.js                            | 100.00 |   100.00 |  100.00
# server/src/config/env.js                     | 100.00 |    96.00 |  100.00
# server/src/controllers/task.controller.js    | 100.00 |   100.00 |  100.00
# server/src/index.js                          |  86.41 |    85.71 |   76.92
# server/src/middlewares/error-handler.js      | 100.00 |   100.00 |  100.00
# server/src/middlewares/http-guards.js        | 100.00 |   100.00 |  100.00
# server/src/middlewares/method-not-allowed.js | 100.00 |   100.00 |  100.00
# server/src/middlewares/rate-limit.js         | 100.00 |    90.00 |  100.00
# server/src/middlewares/request-id.js         | 100.00 |   100.00 |  100.00
# server/src/middlewares/request-logger.js     | 100.00 |   100.00 |  100.00
# server/src/middlewares/security-headers.js   | 100.00 |   100.00 |  100.00
# server/src/routes/task.routes.js             | 100.00 |   100.00 |  100.00
# server/src/services/task.service.js          | 100.00 |   100.00 |  100.00
# server/src/utils/logger.js                   | 100.00 |    92.31 |  100.00
# server/src/validators/task.validator.js      | 100.00 |   100.00 |  100.00
# all files (incl. tests)                      |  99.57 |    96.46 |   96.50
```

`server/src/index.js` (the `main()` function and signal handlers) shows less than 100 % because those lines only run in **child processes**, which the tests do exercise (refusing to start, port in use, graceful shutdown) but the coverage tool does not merge.

### 8.4 Mutation testing — do the tests actually catch bugs?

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

**What was verified after that run.** Each batch of mutants added later was run against the final code, with every mutant detected: the persistence and Planner server batch, the 12 for the Planner interface (board, calendar, subtasks, import) and the 13 for the dashboard and its filters. Several of them first **survived** and exposed missing tests (a one-day period in the statistics filter, the chart cursor snapping to the nearest week, and others); the tests were added and the mutants re-run. **The full 140-mutant run was not repeated end to end after the last change**: run `npm run quality:mutation` (about an hour) to reproduce it.

</details>

### 8.5 Contract tests — the documentation cannot lie

`test/server/contract.test.js` checks the OpenAPI file and the Postman collection against the **real server**: the documented routes are exactly the implemented ones; for every operation and status code the server answers with that status and a body that **satisfies the schema**; the error codes in the contract are the ones the server sends (and vice versa); and the **whole Postman collection runs in order** against the server. If someone changes a status code without updating the docs, `npm test` fails.

### 8.6 Canary tests — is the deployment healthy?

A canary checks the **deployment**, not the code. It runs after every production deploy, every 6 hours and on demand ([`canary.yml`](.github/workflows/canary.yml)). It now also exercises the **API** with read-only and must-be-rejected requests (it never writes data). Output against a local server:

```text
$ BASE_URL=http://localhost:3000 npm run test:canary
ok 1 - la página principal responde 200 con HTML
ok 2 - el HTML contiene la estructura esencial de la aplicación
ok 3 - el CSS enlazado se sirve, es CSS y contiene las clases de Tailwind que usa la app
ok 4 - el grafo completo de módulos JavaScript se sirve (ningún import roto)
ok 5 - la página principal responde en menos de 3000 ms (mediana de 3 peticiones)
ok 6 - una ruta inexistente devuelve 404 (no un 200 que oculte errores)
ok 7 - SEGURIDAD: no se exponen archivos de configuración ni secretos
ok 8 - SEGURIDAD: se envían las cabeceras de seguridad (CSP estricta, nosniff, anti-iframe...)
ok 9 - SEGURIDAD: se sirve por HTTPS cuando el destino es remoto # SKIP
ok 10 - API: /health responde 200 y dice que está viva
ok 11 - API: /ready responde 200 (puede recibir tráfico)
ok 12 - API: GET /tasks devuelve una lista JSON
ok 13 - API: un POST sin título se rechaza con 400 y un error estructurado (y no crea nada)
ok 14 - API: un DELETE de una tarea que no existe devuelve 404 (y no borra nada)
ok 15 - API: una ruta inexistente bajo /api devuelve 404 en JSON
ok 16 - SEGURIDAD API: los errores no filtran trazas ni detalles técnicos
ok 17 - SEGURIDAD API: CORS no está abierto a cualquier origen
ok 18 - SEGURIDAD API: las respuestas no se cachean, no anuncian la tecnología y llevan las cabeceras de seguridad
ok 19 - API: informa del límite de peticiones y de su identificador de petición
# tests 19
# pass 18
# fail 0
# skipped 1
```

### 8.7 Continuous integration

See [section 9](#9-devops-container-and-pipeline): lint, types, tests on **Node 20 and 22**, coverage, mutation, dependency audit, container build and smoke test.

## 9. DevOps: container and pipeline

### 9.1 The container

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

`bash scripts/container-smoke-test.sh <image>` starts the image like an orchestrator would and checks it. Output (captured on 2026-12-03, Docker 29 on Debian/WSL2):

```text
﻿== Arrancando taskflow:local (puerto 3199)
== 1. Healthcheck de Docker
  ✔ el contenedor pasa a 'healthy'
== 2. API
  ✔ GET /api/v1/health responde 200
  ✔ GET /api/v1/ready responde 200
  ✔ POST /tasks responde 201
  ✔ la tarea creada aparece en GET /tasks
  ✔ POST sin título responde 400
  ✔ DELETE de un id inexistente responde 404
  ✔ DELETE de la tarea creada responde 204
  ✔ una ruta inexistente responde 404 en JSON
  ✔ una URL mal codificada responde 400 sin filtrar trazas
== 3. Frontend y cabeceras de seguridad
  ✔ GET / sirve la página
  ✔ el CSS compilado está en la imagen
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
  · tamaño de la imagen: 201 MB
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

### 9.2 The pipeline

| Job (`ci.yml`) | What it does |
|----------------|--------------|
| **Verify** (Node 20 and 22) | `npm ci`, lint, types, all tests, Tailwind build |
| **Quality** | Coverage and the full mutation test |
| **Audit** | `npm audit --omit=dev --audit-level=high` **blocks** the pipeline; the development audit is informative |
| **Container** | Builds the image and runs the smoke test above |
| **CI complete** | One required check that is red if any other job failed or was cancelled |
| **CodeQL** (`codeql.yml`) | Static security analysis, also weekly |
| **Dependabot** | Weekly pull requests for npm, GitHub Actions and the base image |
| **Release** (`release.yml`) | On a `vX.Y.Z` tag: verify, check that the tag matches `package.json`, smoke-test, publish the image to GHCR **with provenance and SBOM**, create the GitHub release from the CHANGELOG |

### 9.3 Operating it

Everything an operator needs is in [`docs/operations.md`](docs/operations.md): configuration table, health probes, how to read the structured logs, a playbook for the failures you will actually meet (500s, port in use, 429s, CORS, "my tasks disappeared") and an honest list of what is still missing for real production.

## 10. Security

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
| Dependencies: 3 at runtime, **0 vulnerabilities**; the CI blocks on high severity; CodeQL; Dependabot | `npm audit --omit=dev`. See [SECURITY.md](SECURITY.md) for the moderate dev-tooling findings accepted until a newer Node |
| No secrets or personal paths in the repository | `test/docs/no-leaks.test.js` scans every text file on every run |

## 11. Accessibility

- Whole interface usable with the keyboard; visible `:focus-visible` rings.
- "Skip to main content" link; semantic landmarks (`header`, `main`, `aside`, `nav`, `search`).
- Every control has a programmatic name: `label for`, wrapping labels in the editor, and per-task `aria-label` (`Completar: …`, `Editar: …`, `Eliminar: …`).
- `aria-live="polite"` on statistics, the results counter and the loading status; `role="alert"` on form and network errors.
- `aria-busy` on the list while it loads or saves; `aria-pressed` on filter buttons.
- **Focus is managed** after the list re-renders (toggle, delete, edit, save, cancel, clear filters) — covered by end-to-end and mutation tests.
- `prefers-reduced-motion` disables animations, including the loading spinner.

## 12. Deployment

| Option | Status | Notes |
|--------|--------|-------|
| **Container** (`docker compose up --build`, or the image published to GHCR by the release workflow) | **Primary artifact**, verified here | API and frontend in one process and one origin. Needs a container host |
| **Vercel + Neon** | The frontend is static and the API runs as a function through `api/index.js`, storing tasks in **Neon PostgreSQL** | **Works with persistence** when a connection string is available (the Neon integration creates `TASKFLOW_DATABASE_URL`; `DATABASE_URL` also works). Without one it falls back to memory, which **does** lose data in serverless: check `GET /api/v1/health` → `"storage":"postgres"` (ADR 0009 and 0008) |

Why the choice matters: the server is a long-running process with in-memory state. A static host cannot run it, so a frontend deployed there alone would show the "could not connect" error state. See [ADR 0008](docs/adr/0008-contenedor-y-despliegue.md).

## 13. Git workflow and versions

One `feature/*` branch per step, merged into `main` with `--no-ff`, each stage tagged. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).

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

## 14. AI-assisted development

Phase 2 of the course integrates AI tools into the workflow. Everything is documented in **[`docs/ai/`](docs/ai/README.md)**:

| Document | Content |
|----------|---------|
| [01 Assistant comparison](docs/ai/01-comparativa-asistentes.md) | A reproducible benchmark with objective scoring (generated functions run against tests; 9 planted bugs; a negative control), run with Claude, ChatGPT and Copilot |
| [02 Cursor workflow](docs/ai/02-flujo-cursor.md) | Setup, project rules, hands-on labs with acceptance criteria and recorded evidence |
| [03 Prompt catalogue](docs/ai/03-prompts.md) | Every prompt, verbatim |
| [04 Refactoring and MCP](docs/ai/04-refactorizacion-y-mcp.md) | The layered refactor, the quality gates and a verified MCP server |
| [05 Prompt engineering](docs/ai/05-prompt-engineering.md) | Roles, few-shot, the with-vs-without-AI experiment (the human's 25-minute attempt scored 12/13) |
| [06 Reflection](docs/ai/06-reflexion.md) | Risks and benefits backed by incidents from this very project |

> **Status, stated plainly.** Every result in those documents comes from a documented run; anything that could not be measured (for example the exact model version) is marked as not recorded and no figure is invented.

## 15. Known limitations and roadmap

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

## 16. Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, workflow, architecture rules.
- [SECURITY.md](SECURITY.md) — reporting a vulnerability and the security design.
- [`docs/adr`](docs/adr/README.md) — the reasons behind each architecture decision.
- [MIT License](LICENSE) © 2026 Unopunto80Jogan.
