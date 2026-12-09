# Changelog

All notable changes to this project are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).
Todos los cambios relevantes se documentan aquí.

## [Unreleased]

### Fixed · Corregido
- **The canary still expected the 5-field task of v3.0.0** and would have failed after every deploy; it now checks the 16-field task and covers `/stats`, export, import, the dashboard page and its module graph, and the storage in use (25 checks). In production it requires `"storage":"postgres"` · **El canary seguía esperando la tarea de 5 campos**; ahora comprueba la actual, y exige PostgreSQL en producción.
- **Three mutants had become obsolete** (they targeted code that the interface work changed), which turned the mutation job of the CI red; they now point at the current code, and a quick static check lists any obsolete mutant without running the suite · Tres mutantes obsoletos ponían en rojo el trabajo de mutación del CI.
- The calendar title read "Diciembre De 2026" (a CSS `capitalize` on every word); only the first letter is capitalised now · El título del calendario decía «Diciembre De 2026».

### Changed · Cambiado
- The container smoke test also checks the timer, export, import, `/stats` and the dashboard (39 checks) · La prueba de humo del contenedor comprueba también lo nuevo (39 comprobaciones).
- `createRepository` accepts an injected connection, so the PostgreSQL start-up path is tested offline; line coverage is 99.81 % · La conexión de `createRepository` se puede inyectar y se prueba sin red.
- The READMEs were rewritten as a complete manual: configuration reference, data model and schema, frontend and dashboard, error and report reference, a **map that explains every file in the repository**, and fresh real outputs and screenshots. `test/docs/readme-files.test.js` fails if a tracked file is missing from that map · README completo, con un mapa de todos los archivos comprobado por un test.

## [3.1.0] - 2026-12-04

### Added · Añadido
- **Planner-style tasks**: description, status (to do / in progress / done), start and due dates, labels, assignee, checklist and repeat (daily, weekly, monthly; completing a repeating task creates the next occurrence) · **Tareas tipo Planner**: descripción, estado, fechas de inicio y límite, etiquetas, responsable, subtareas y repetición.
- **Time tracking**: `POST /tasks/:id/timer/start` and `/stop` (409 on invalid transitions) and a live timer on every card; completing a task stops it · **Cronómetro** por tarea, con tiempo en vivo.
- **Three views** over the same tasks and filters: list, **board** (columns by status, buttons or drag and drop) and **calendar** (month grid by due date) · **Tres vistas**: lista, tablero y calendario.
- **Import and export**: `GET /tasks/export?format=json|csv` and `POST /tasks/import` (merge or replace; strict row-by-row validation, all or nothing, 500 tasks, 1 MB; CSV formula injection neutralised) · **Importar y exportar** en JSON y CSV.
- **Statistics dashboard** (`public/dashboard.html`): on-time rate, overdue, cycle time, tracked time, weekly trend, by priority / label / assignee, last completed; filters by period, priority, label and assignee; hand-built SVG charts with a table view and keyboard-accessible tooltips · **Panel de estadísticas** independiente.
- `GET /stats` with filters (`priority`, `label`, `assignee`, `from`, `to`) and the available options (`facets`) · Estadísticas con filtros en el servidor.
- **PostgreSQL persistence** (Neon) behind a repository interface, with versioned idempotent migrations; the in-memory repository remains for development and tests. `/health` reports the storage in use (`storage`) · **Persistencia en PostgreSQL** con migraciones versionadas.
- Vercel adapter reads the connection string from `DATABASE_URL` or the names the Neon integration creates (`TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL`, `POSTGRES_URL`) · El adaptador de Vercel acepta los nombres de la integración de Neon.
- 214 new tests (428 → 642), including PGlite (real PostgreSQL in WebAssembly) for the SQL, end-to-end UI tests and **mutation testing of the new code** · 214 tests nuevos y mutantes del código nuevo.

### Changed · Cambiado
- The task service is asynchronous and receives its repository by injection · El servicio de tareas es asíncrono y recibe su repositorio inyectado.
- OpenAPI and the Postman collection document timer, import/export and statistics; the date pattern in the OpenAPI schema was malformed and is fixed · OpenAPI y Postman al día; corregido el patrón de fecha del esquema.

### Fixed · Corregido
- Checklist items ticked from the task list were not saved (the task row was looked up through a nested `li`) · Las subtareas marcadas desde la lista no se guardaban.

### Known limits · Límites conocidos
- Still no authentication: there is one shared task list · Sigue sin haber autenticación: una única lista compartida.
- Without `DATABASE_URL` data lives in memory (ADR 0003 still applies to that mode) · Sin `DATABASE_URL` los datos viven en memoria.
- Statistics compare dates in UTC; the interface uses the local calendar · Las estadísticas comparan fechas en UTC.

## [3.0.0] - 2026-12-03

### Added · Añadido
- **REST API** with Node.js and Express 5 (`server/`, an npm workspace): layered architecture (routes → controllers → services), strict validation at the network boundary, custom middlewares (request id, structured logging, rate limiting, security headers, CORS allow-list), global error handling with a generic 500, graceful shutdown, `/health` and `/ready` · **API REST** con Node.js y Express 5 (`server/`, un workspace de npm): arquitectura por capas, validación estricta en la frontera de red, middlewares propios, manejo global de errores con 500 genérico, apagado ordenado y sondas de salud.
- **Network layer in the client** (`public/js/api/client.js`) with explicit **loading, success and error states** in the UI, retry, request timeout and serialized writes · **Capa de red en el cliente** con estados de **carga, éxito y error** en la interfaz, reintento, tiempo máximo y escrituras en serie.
- **Container**: multi-stage `Dockerfile` (non-root, healthcheck, graceful stop), hardened `docker-compose.yml` and a container smoke test · **Contenedor** multi-etapa, endurecido y con prueba de humo.
- **CI/CD**: Node 20/22 matrix, coverage and mutation testing, dependency audit that blocks on high severity, container build + smoke test, CodeQL, Dependabot, release workflow publishing to GHCR with provenance and SBOM · **CI/CD** completo.
- **API contract**: OpenAPI 3.1 (`docs/api/openapi.json`) and a Postman collection (29 requests, including intentional-error scenarios), both **verified against the real server** by contract tests · **Contrato de la API** verificado por tests.
- Architecture Decision Records (`docs/adr`), operations runbook (`docs/operations.md`) and `docs/backend-api.md` (Axios, Postman, Sentry, Swagger) · ADR, manual de operación e investigación de herramientas.
- 185 new tests (243 → 428): server unit and HTTP integration, client network layer, and end-to-end UI tests (jsdom + real server) · 185 tests nuevos.

### Changed · Cambiado
- **The frontend no longer uses LocalStorage**: the server is the source of truth. The client keeps only filters (view state) · **El frontend ya no usa LocalStorage**: la fuente de la verdad es el servidor.
- Create, complete, edit and delete rules moved from the client domain to the server; the client domain keeps filtering, search, statistics and sanitising of external data · Las reglas de escritura pasan al servidor.
- `serve:prod` replaced by `npm start` (the Express server serves the frontend with the production security headers) · `serve:prod` sustituido por `npm start`.
- Mutation testing extended to the server and the network layer (**67 mutants**, all detected) · Prueba de mutación ampliada.

### Removed · Eliminado
- `public/js/infra/storage.js`, the `serve` dependency and `tools/quality/serve-with-headers.mjs`.

### Known limits · Límites conocidos
- Data lives in memory and is lost on restart (ADR 0003) · Los datos viven en memoria y se pierden al reiniciar.
- No authentication yet · Sin autenticación todavía.

## [2.0.0] - 2026-12-02

### Added · Añadido
- **Search** by text (case- and accent-insensitive, all words must match) · **Búsqueda** por texto (sin mayúsculas ni tildes, deben aparecer todas las palabras).
- **Priority filter**, combinable with the status filter · **Filtro por prioridad**, combinable con el de estado.
- **Inline editing** of title and priority, with validation, `Escape` to cancel and focus management · **Edición** de título y prioridad con validación, `Escape` para cancelar y gestión del foco.
- Results counter (`aria-live`) and a "Clear filters" action · Contador de resultados y acción «Limpiar filtros».
- Input validation module (`ValidationError`, 120-character limit) · Módulo de validación.
- Sanitising of data read from LocalStorage (`sanitizeTasks`) · Saneado de los datos leídos de LocalStorage.
- **Security headers** and a strict **Content-Security-Policy** (`vercel.json`) · Cabeceras de seguridad y CSP estricta.
- **Quality gates**: ESLint, TypeScript type checking over JSDoc (`strict`), unit + integration (jsdom) tests, hand-rolled mutation testing (30 mutants), coverage, **canary tests** against production, GitHub Actions CI (Node 20 and 22) · Puertas de calidad completas.
- MCP filesystem server configuration and a minimal MCP client used to verify it · Configuración de servidor MCP y cliente de verificación.
- AI-assisted development documentation in `docs/ai/` (assistant comparison benchmark, prompt-engineering experiments, reflection) · Documentación de desarrollo asistido por IA.
- Repository hygiene: `SECURITY.md`, `CONTRIBUTING.md`, `.editorconfig`, `.nvmrc`, pull request template, leak scanner test · Higiene del repositorio.

### Changed · Cambiado
- **Layered architecture** (`domain`, `infra`, `state`, `ui`, `app`) replacing the four-file structure; dependency injection for storage, clock and ids · **Arquitectura por capas** con inyección de dependencias.
- Immutable state with subscribers (`createStore`) · Estado inmutable con suscriptores.
- Entry point moved to `js/main.js` · Punto de entrada movido a `js/main.js`.
- All tests live under `test/` · Todos los tests están en `test/`.

### Fixed · Corregido
- Keyboard focus was lost after completing or deleting a task · El foco del teclado se perdía al completar o eliminar.
- The entry animation replayed on every task after each change · La animación se repetía en todas las tareas.

## [1.0.0] - 2026-12-01

### Added · Añadido
- First release: create, complete, delete and filter tasks; LocalStorage persistence; live statistics; priorities; responsive layout (CSS first, then Tailwind); keyboard accessibility; deployment on Vercel · Primera versión.

[3.1.0]: https://github.com/Unopunto80Jogan/taskflow/releases/tag/v3.1.0
[3.0.0]: https://github.com/Unopunto80Jogan/taskflow/releases/tag/v3.0.0
[2.0.0]: https://github.com/Unopunto80Jogan/taskflow/releases/tag/v2.0.0
[1.0.0]: https://github.com/Unopunto80Jogan/taskflow/releases/tag/v1.0.0
