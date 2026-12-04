# Contributing · Contribuir

[English](#english) · [Español](#español)

## English

### Setup

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm ci                       # installs the project AND the server/ workspace (one lockfile)
cp server/.env.example server/.env
npm run build                # generates public/css/output.css (required to see styles)
npm start                    # http://localhost:3000 (API + frontend, one process)
```

Requires Node.js 20.11 or newer (`.nvmrc` pins 20). Docker is optional: `docker compose up --build`.

### Workflow

1. Create a branch: `git checkout -b feature/short-name` (or `fix/...`, `docs/...`).
2. Make small, focused commits using **Conventional Commits** in the form `type(scope): description` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`, `style`). Present tense, no trailing full stop.
3. **Write the test first** (or alongside). Behaviour changes without tests will not be merged.
4. Run the whole gate before pushing:

   ```bash
   npm run check    # lint + type check + tests + build
   ```

5. Open a pull request using the template. CI runs lint, types, tests (Node 20 and 22), coverage, **mutation testing**, a dependency audit and a **container smoke test**.

### Architecture rules

**Server (`server/src/`)**
- Strict layers, one direction: `routes` → `controllers` → `services`. Routes only map a URL and a verb to a controller. Controllers are thin: they extract input, **validate at the boundary**, call the service and shape the HTTP response. **Services never import Express** and never see `req` or `res`.
- **Never trust the client.** Every body goes through `validators/` (strict: unknown fields are rejected). Add a test for each new rule.
- Errors: services throw plain `Error`s (`NOT_FOUND`); only the final error middleware decides the HTTP status. A 500 is always generic; the stack trace goes to the log only.
- Dependencies are injected (service, logger, clock, ids, config) so everything is testable without a network.
- Configuration comes **only** from environment variables (`config/env.js`). Never hardcode a value that changes between environments. Never log request bodies.
- A new endpoint must be added to `docs/api/openapi.json` and, if it is user-facing, to the Postman collection: the contract test fails otherwise.

**Client (`public/js/`)**
- `domain/` is pure: no DOM, no network, **no mutation of arguments**.
- All network access goes through `api/client.js`. The UI must handle the three states: **loading, success and error**.
- User text (and server error messages) is written with `textContent` or `.value`, **never** `innerHTML`. The CSP forbids inline scripts, styles and event handlers: do not add them.
- Tailwind classes must appear as complete strings in the source so the compiler finds them.
- **No browser storage** (LocalStorage, SessionStorage): the server is the source of truth. A test enforces it.

**General**
- A new runtime dependency needs a justification and an [ADR](docs/adr/README.md); it must support Node 20.
- Architecture decisions are recorded in `docs/adr/`. Do not edit an old one: write a new one that supersedes it.

### Useful commands

| Command | Purpose |
|---------|---------|
| `npm run server:dev` | Server with automatic reload (nodemon) |
| `npm run test:unit` / `test:integration` / `test:server` | A single test layer |
| `npm run test:coverage` | Coverage report |
| `npm run quality:mutation` | Breaks the code on purpose and checks the tests notice |
| `npm run test:canary` | Health checks against a running deployment (`BASE_URL=... ` to change the target) |
| `docker compose up --build` | Run the production image locally |
| `bash scripts/container-smoke-test.sh taskflow:local` | Test a built image like an orchestrator would |

## Español

### Puesta en marcha

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm ci                       # instala el proyecto Y el workspace server/ (un solo lockfile)
cp server/.env.example server/.env
npm run build                # genera public/css/output.css (necesario para ver los estilos)
npm start                    # http://localhost:3000 (API + frontend, un solo proceso)
```

Requiere Node.js 20.11 o superior. Docker es opcional: `docker compose up --build`.

### Flujo de trabajo

1. Crea una rama: `git checkout -b feature/nombre-corto` (o `fix/...`, `docs/...`).
2. Commits pequeños con **Conventional Commits**: `tipo(ámbito): descripción`, en presente y sin punto final.
3. **Escribe el test primero** (o a la vez). No se fusionan cambios de comportamiento sin tests.
4. Antes de subir: `npm run check` (lint + tipos + tests + build).
5. Abre una pull request con la plantilla. El CI ejecuta lint, tipos, tests (Node 20 y 22), cobertura, **prueba de mutación**, auditoría de dependencias y una **prueba de humo del contenedor**.

### Reglas de arquitectura

**Servidor (`server/src/`)**
- Capas estrictas en una sola dirección: `routes` → `controllers` → `services`. Las rutas solo asocian URL y verbo con un controlador. Los controladores son delgados: extraen datos, **validan en la frontera**, llaman al servicio y dan forma a la respuesta. **Los servicios nunca importan Express** ni ven `req` o `res`.
- **No confiar nunca en el cliente.** Todo cuerpo pasa por `validators/` (estricto: los campos desconocidos se rechazan). Cada regla nueva lleva su test.
- Errores: los servicios lanzan `Error` simples (`NOT_FOUND`); solo el middleware final decide el estado HTTP. Un 500 es siempre genérico; la traza va solo al log.
- Las dependencias se inyectan (servicio, logger, reloj, ids, configuración).
- La configuración viene **solo** de variables de entorno (`config/env.js`). Nunca registres cuerpos de peticiones.
- Un endpoint nuevo se documenta en `docs/api/openapi.json` (y en la colección de Postman): si no, el test de contrato falla.

**Cliente (`public/js/`)**
- `domain/` es puro: sin DOM, sin red y **sin mutar argumentos**.
- Todo acceso a la red pasa por `api/client.js`. La interfaz debe gestionar los tres estados: **carga, éxito y error**.
- El texto del usuario (y los mensajes de error del servidor) se escribe con `textContent` o `.value`, **nunca** con `innerHTML`. La CSP prohíbe scripts, estilos y manejadores en línea.
- Las clases de Tailwind deben aparecer completas en el código para que el compilador las detecte.
- **Nada de almacenamiento del navegador** (LocalStorage, SessionStorage): la fuente de la verdad es el servidor. Un test lo vigila.

**General**
- Una dependencia de ejecución nueva necesita justificación y un [ADR](docs/adr/README.md), y soporte para Node 20.
- Las decisiones de arquitectura se registran en `docs/adr/`. No se edita un ADR antiguo: se escribe uno nuevo que lo sustituya.
