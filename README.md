<div align="center">

# TaskFlow

**A dependency-free task manager built with vanilla JavaScript, Tailwind CSS and LocalStorage — layered architecture, 200+ tests, strict CSP and CI/CD.**

[![CI](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml)
[![Canary](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-339933.svg)](.nvmrc)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen.svg)](package.json)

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
6. [Project structure](#6-project-structure)
7. [Quality and testing](#7-quality-and-testing)
8. [Security](#8-security)
9. [Accessibility](#9-accessibility)
10. [Deployment](#10-deployment)
11. [Git workflow and versions](#11-git-workflow-and-versions)
12. [AI-assisted development](#12-ai-assisted-development)
13. [Known limitations and roadmap](#13-known-limitations-and-roadmap)
14. [Contributing, security and license](#14-contributing-security-and-license)

---

## 1. Features

| Area | What it does |
|------|--------------|
| **Tasks** | Create, complete, delete and **edit inline** (title and priority) |
| **Priorities** | Low, Medium and High, colour-coded |
| **Filters** | By status (all / pending / completed) **and** by priority; they combine |
| **Search** | Case- and accent-insensitive (`arbol` finds `Árbol`); every word must match, in any order |
| **Statistics** | Total, pending, completed and progress %, live |
| **Persistence** | LocalStorage; data survives reloads. Stored data is validated on load |
| **Validation** | Required title, 120-character limit, whitespace normalised, clear error messages |
| **Responsive** | Mobile-first layout; two columns from 768 px |
| **Accessible** | Full keyboard use, visible focus, skip link, ARIA labels, live regions, `prefers-reduced-motion` |
| **Secure** | No `innerHTML`, strict Content-Security-Policy, hardened HTTP headers |

## 2. Tech stack

| Layer | Technology |
|-------|------------|
| Markup | HTML5 (semantic landmarks, `<template>`) |
| Styling | Tailwind CSS 3.4 (CLI). A plain-CSS first version is kept at tag `v0.3-css-vanilla` |
| Logic | JavaScript ES2022 modules, no framework, no runtime dependencies |
| Types | JSDoc checked by TypeScript (`strict`, `checkJs`) — no build step for the JS |
| Tests | Node's built-in test runner, jsdom |
| Lint | ESLint 9 |
| Hosting | Vercel (static), deployed from GitHub on every push to `main` |
| CI | GitHub Actions (Node 20 and 22) + scheduled canary |

## 3. Quick start

**Requirements:** [Node.js](https://nodejs.org/) 20.11 or newer, and [Git](https://git-scm.com/).

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm install
npm run build        # generates public/css/output.css (git-ignored; required to see styles)
npm run serve        # http://localhost:3000
```

> Do **not** open `public/index.html` by double-clicking: ES modules do not load over `file://`. Always use `npm run serve`.

<details>
<summary>Troubleshooting</summary>

| Symptom | Cause and fix |
|---------|---------------|
| Page has no styling | `public/css/output.css` is generated. Run `npm run build` |
| `npx`/`npm` fails with `ENOENT ... AppData\Roaming\npm` (Windows) | Create the folder: `mkdir $env:APPDATA\npm` |
| Blank page, errors about modules | You opened the file directly; use `npm run serve` |
| Tasks "disappeared" | LocalStorage is per browser, profile and address (`localhost:3000` ≠ the deployed site) |

</details>

## 4. Scripts

| Command | What it does |
|---------|--------------|
| `npm run serve` | Serves `public/` on port 3000 |
| `npm run serve:prod` | Same, **with the production security headers** from `vercel.json` |
| `npm run build` | Compiles and minifies Tailwind into `public/css/output.css` |
| `npm run dev` | Rebuilds the CSS on every change |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript over the JSDoc types (`strict`) |
| `npm test` | All tests (215) |
| `npm run test:unit` · `npm run test:integration` | One layer only |
| `npm run test:coverage` | Coverage of `public/js` |
| `npm run quality:mutation` | Mutation testing: breaks the code 30 ways and requires the tests to fail |
| `npm run test:canary` | Health checks against the deployed site (`BASE_URL=... ` to change target) |
| `npm run check` | **lint + typecheck + tests + build** (what CI runs) |
| `npm run mcp:verify` | Verifies the MCP filesystem server |

## 5. Architecture

```text
 main.js ──► app.js            composition: wires state, view and events
                │
        ┌───────┴────────┐
        ▼                ▼
   state/store.js    ui/view.js         no business logic
        │                │
        ▼                ▼
   infra/storage.js   domain/tasks.js · domain/validation.js
   (injectable)       pure: no DOM, no storage, never mutates arguments
```

| Layer | File(s) | Responsibility | Tested with |
|-------|---------|----------------|-------------|
| Domain | `domain/validation.js`, `domain/tasks.js` | Rules, filtering, search, editing, sanitising | Unit (frozen objects prove no mutation) |
| Infrastructure | `infra/storage.js` | Persistence behind an injectable backend | Unit (fake backends: full, blocked, corrupt) |
| State | `state/store.js` | Single source of truth, subscribers, persistence | Unit |
| View | `ui/view.js` | Reads/writes the DOM only | Integration (jsdom) |
| Composition | `app.js`, `main.js` | Events (delegated) and wiring | Integration (jsdom) |

**Key decisions**

- **One-way data flow:** event → store action → new immutable state → persist → render.
- **Dependency injection** (`storage`, `document`, `generateId`, `now`) makes everything deterministic and testable without a browser.
- **Fail safe:** corrupt data, blocked storage or a full quota never break the app; it keeps working in memory.
- **Expected vs unexpected errors:** `ValidationError` is shown to the user; anything else propagates.
- **Event delegation:** one listener per event type serves every task, including future ones.

## 6. Project structure

```text
taskflow/
├── public/                       # What gets deployed
│   ├── index.html
│   ├── css/output.css            # generated by Tailwind (git-ignored)
│   └── js/
│       ├── main.js               # browser entry point
│       ├── app.js                # composition
│       ├── domain/               # pure logic: tasks.js, validation.js
│       ├── infra/storage.js      # LocalStorage behind an interface
│       ├── state/store.js        # immutable state + subscribers
│       └── ui/view.js            # DOM rendering
├── src/input.css                 # Tailwind entry
├── test/                         # ALL tests live here
│   ├── unit/  integration/       #   logic, state, storage, app (jsdom), CSP
│   ├── ai/    docs/  mcp/  tools/#   benchmark, docs links + leak scanner, MCP, tooling
│   └── canary/                   #   checks against the deployed site
├── tools/                        # ai-compare, canary, mcp, quality (runners, mutation)
├── docs/ai/                      # AI-assisted development documentation
├── assets/screenshot.png
├── .github/                      # workflows (ci, canary) and PR template
├── .cursor/  .cursorignore       # project rules and MCP configuration
├── eslint.config.js  tsconfig.json  tailwind.config.cjs  vercel.json  package.json
└── README.md  README.es.md  CHANGELOG.md  CONTRIBUTING.md  SECURITY.md  LICENSE
```

## 7. Quality and testing

Real output, captured on 2026-12-02 with Node v20.11.1. Test names are in Spanish.

### 7.1 The full gate

```text
$ npm run lint
> eslint .                                   (no output: 0 problems)

$ npm run typecheck
> tsc -p tsconfig.json                       (no output: 0 errors)

$ npm test
# tests 215
# suites 0
# pass 215
# fail 0
# cancelled 0
# skipped 0
# todo 0

$ npm run build
Rebuilding...
Done in 672ms.                               (public/css/output.css: 14,054 bytes)
```

### 7.2 Test pyramid

| Folder | Tests | What it proves |
|--------|------:|----------------|
| `test/unit` | 70 | Domain rules, state, storage (incl. failure modes). Immutability checked with `Object.freeze` |
| `test/integration` | 50 | The **real `index.html`** + full app on jsdom, driven like a user: add, validate, complete, delete, filter, search, edit, persist, keyboard focus, XSS, CSP-compatibility of the HTML |
| `test/ai` | 26 | The AI-assistant benchmark, its API client and the prompt-variant builder |
| `test/docs` | 38 | Every documentation link resolves; the repo contains no secrets or personal paths |
| `test/mcp` | 11 | The MCP server speaks the protocol, exposes the tools and **cannot read or write outside the project** |
| `test/tools` | 20 | Test runner, canary helpers, header-aware static server (incl. path traversal) |
| `test/canary` | 9 | Health checks on the deployed site (run separately, see 7.5) |

### 7.3 Coverage

```text
$ npm run test:coverage
# file                       | line % | branch % | funcs %
# public\js\app.js           | 100.00 |    77.14 |  100.00
# public\js\domain\tasks.js  | 100.00 |    98.77 |  100.00
# public\js\domain\validation.js | 100.00 | 100.00 | 100.00
# public\js\infra\storage.js | 100.00 |   100.00 |  100.00
# public\js\state\store.js   | 100.00 |   100.00 |  100.00
# public\js\ui\view.js       | 100.00 |    90.24 |  100.00
# all files (incl. tests)    | 100.00 |    96.66 |   98.97
```

### 7.4 Mutation testing — do the tests actually catch bugs?

100 % coverage proves lines ran, not that tests would notice a bug. `tools/quality/mutation-smoke.mjs` introduces 30 deliberate faults one at a time (and always restores the code) and requires the suite to fail every time:

<details>
<summary><code>npm run quality:mutation</code> — 30/30 detected (click to expand)</summary>

```text
detectado     removeTask elimina las que NO coinciden
detectado     toggleTask no invierte el estado
detectado     getStats divide entre cero
detectado     filtro pending devuelve las completadas
detectado     el filtro de prioridad se ignora
detectado     la búsqueda no quita las tildes
detectado     la búsqueda exige solo UNA palabra en vez de todas
detectado     updateTask no valida el título
detectado     updateTask acepta prioridades inexistentes
detectado     clearCompleted borra las pendientes
detectado     sanitizeTasks admite ids repetidos
detectado     límite de título exclusivo (>= en vez de >)
detectado     normalizeTitle no colapsa espacios
detectado     la tarea nueva se añade al final
detectado     se persiste aunque no cambien las tareas
detectado     setStatus acepta cualquier valor
detectado     cambiar un filtro no cancela la edición
detectado     startEdit no comprueba que la tarea exista
detectado     saveEdit no cierra el editor
detectado     la búsqueda no se limita a 120 caracteres
detectado     save no serializa a JSON
detectado     load no comprueba que sea un array
detectado     XSS: el título se escribe con innerHTML
detectado     se pierde el foco al eliminar
detectado     se pierde el foco al completar
detectado     se pierde el foco tras guardar la edición
detectado     cualquier tecla cancela la edición
detectado     al abrir la edición no se enfoca el título
detectado     el contador de resultados no se actualiza
detectado     Limpiar filtros siempre visible

Mutantes detectados: 30/30
```

</details>

### 7.5 Canary tests — is *production* healthy?

A canary checks the **deployment**, not the code. It runs after every production deploy, every 6 hours and on demand ([`canary.yml`](.github/workflows/canary.yml)). It crawls the whole ES-module graph, so a forgotten file in a deploy is caught.

```text
$ npm run test:canary
# Canary contra https://taskflow-eosin-five.vercel.app
ok 1 - la página principal responde 200 con HTML
ok 2 - el HTML contiene la estructura esencial de la aplicación
ok 3 - el CSS enlazado se sirve, es CSS y contiene las clases de Tailwind que usa la app
# módulos verificados: 7
ok 4 - el grafo completo de módulos JavaScript se sirve (ningún import roto)
# latencia (ms): 39, 39, 41
ok 5 - la página principal responde en menos de 3000 ms (mediana de 3 peticiones)
ok 6 - una ruta inexistente devuelve 404 (no un 200 que oculte errores)
ok 7 - SEGURIDAD: no se exponen archivos de configuración ni secretos
ok 8 - SEGURIDAD: se envían las cabeceras de seguridad (CSP estricta, nosniff, anti-iframe...)
ok 9 - SEGURIDAD: se sirve por HTTPS cuando el destino es remoto
# tests 9
# pass 9
# fail 0
```

The canary was also proven to **fail** when it should: against a deliberately broken deployment (a deleted module, empty CSS and an exposed `.env`) exactly the three matching checks failed, with messages saying what broke.

### 7.6 Continuous integration

[`ci.yml`](.github/workflows/ci.yml) runs lint, type check, tests and build on **Node 20 and 22** for every push and pull request, with least-privilege permissions (`contents: read`).

## 8. Security

| Measure | Evidence |
|---------|----------|
| User text is written with `textContent` / `.value`, never parsed as HTML | Integration tests inject `<img onerror>` and `<script>`; nothing executes. Mutation test "XSS" is detected |
| **Strict CSP**: `script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'`… | In a real browser the policy was enforced (`securitypolicyviolation` events blocked an inline script, an inline style and a third-party image) while the app kept working |
| `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` | Verified by the canary on every deploy |
| Data read from LocalStorage is untrusted | `sanitizeTasks` drops malformed items and duplicate ids; tested with tampered data |
| No secrets or personal paths in the repository | `test/docs/no-leaks.test.js` scans every text file on every run |
| **0 runtime dependencies** | `npm audit --omit=dev`: 0 vulnerabilities. See [SECURITY.md](SECURITY.md) for the 3 moderate dev-tooling findings accepted until Node 24 |

Reproduce the production headers locally: `npm run serve:prod`.

## 9. Accessibility

- Whole interface usable with the keyboard; visible `:focus-visible` rings.
- "Skip to main content" link; semantic landmarks (`header`, `main`, `aside`, `nav`, `search`).
- Every control has a programmatic name: `label for`, wrapping labels in the editor, and per-task `aria-label` (`Completar: …`, `Editar: …`, `Eliminar: …`).
- `aria-live="polite"` on statistics and on the results counter; `role="alert"` on errors with `aria-invalid`.
- `aria-pressed` on filter buttons.
- **Focus is managed** after the list re-renders (toggle, delete, edit, save, cancel, clear filters) — covered by integration tests and mutation tests.
- `prefers-reduced-motion` disables animations.

## 10. Deployment

Hosted on **Vercel** as a static site, connected to this GitHub repository. Every push to `main` builds and deploys automatically.

| Setting | Value (from `vercel.json`) |
|---------|----------------------------|
| Build command | `npm run build` |
| Output directory | `public` |
| Install command | `npm install` |
| Headers | Security headers and CSP (section 8) |

To deploy your own copy: import the repository in Vercel (**Add New → Project**); no environment variables are needed. After each deploy the canary workflow checks production.

## 11. Git workflow and versions

One `feature/*` branch per step, merged into `main` with `--no-ff`, each stage tagged. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).

| Tag | Content |
|-----|---------|
| `v0.1-setup` | README, LICENSE, `.gitignore` |
| `v0.2-html` | Semantic HTML |
| `v0.3-css-vanilla` | Design in plain CSS (variables, Flexbox, media queries) |
| `v0.3b-tailwind` | Migrated to Tailwind |
| `v0.4-js` | JavaScript logic and LocalStorage |
| `v1.0.0` | Accessibility, deployment config, final README of phase 1 |
| `v2.0-ai-01` … `v2.0-ai-05` | Phase 2, one tag per step |
| `v2.0.0` | Final phase-2 release |

```bash
git checkout v0.3-css-vanilla    # inspect the project at that point
git checkout main                # come back
git log --oneline --graph --all  # see branches and merges
```

See the [CHANGELOG](CHANGELOG.md).

## 12. AI-assisted development

Phase 2 of the course integrates AI tools into the workflow. Everything is documented in **[`docs/ai/`](docs/ai/README.md)**:

| Document | Content |
|----------|---------|
| [01 Assistant comparison](docs/ai/01-comparativa-asistentes.md) | A reproducible benchmark with objective scoring (generated functions run against tests; 9 planted bugs; a negative control) |
| [02 Cursor workflow](docs/ai/02-flujo-cursor.md) | Setup, project rules, hands-on labs with acceptance criteria |
| [03 Prompt catalogue](docs/ai/03-prompts.md) | Every prompt, verbatim |
| [04 Refactoring and MCP](docs/ai/04-refactorizacion-y-mcp.md) | The layered refactor, the quality gates and a verified MCP server |
| [05 Prompt engineering](docs/ai/05-prompt-engineering.md) | Roles, few-shot, with-vs-without-AI experiment, the search/filter/edit features |
| [06 Reflection](docs/ai/06-reflexion.md) | Risks and benefits backed by incidents from this very project |

> **Status, stated plainly.** Every result in those documents comes from a documented run; anything that could not be measured (for example the exact model version) is marked as not recorded and no figure is invented.

## 13. Known limitations and roadmap

**Limitations**

- Data lives in the browser: not shared across devices or users.
- Verified in Chrome. Responsive layout relies on Tailwind breakpoints and is **not** covered by automated visual tests.
- Tests do not run in a real browser engine (jsdom); the real-browser checks documented here were manual.
- Filters and search are not persisted (by design).

**Roadmap:** drag-and-drop reordering · due dates · end-to-end tests with Playwright · dark mode · optional backend sync · i18n.

## 14. Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, workflow, architecture rules.
- [SECURITY.md](SECURITY.md) — reporting a vulnerability and the security design.
- [MIT License](LICENSE) © 2026 Unopunto80Jogan.
