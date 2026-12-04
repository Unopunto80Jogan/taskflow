# Security Policy · Política de seguridad

[English](#english) · [Español](#español)

## English

### Supported versions

Only the latest release on `main` receives fixes.

### Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through GitHub:
**Security → Report a vulnerability** on <https://github.com/Unopunto80Jogan/taskflow/security>.
Include steps to reproduce, the affected version and the impact you observed. You can expect an acknowledgement within a few days.

### Security design

| Measure | Where |
|---------|-------|
| **Never trust the client**: strict validation at the network boundary (types, length, unknown fields rejected, prototype pollution ignored) | `server/src/validators/`, tested in `test/server/validators.test.js` and `api.test.js` |
| User text is written with `textContent` / `.value`, never parsed as HTML (XSS); server error messages too | `public/js/ui/view.js`, tested in `test/integration/app.test.js` |
| Strict Content-Security-Policy (no inline scripts or styles, no third-party origins) | `vercel.json`, applied by the server to every response, guarded by `test/integration/csp.test.js` and the canary |
| `nosniff`, anti-framing, referrer and permissions headers; `X-Powered-By` removed | `vercel.json`, `server/src/app.js` |
| **Errors never leak internals**: a 500 returns a fixed generic message; the stack trace only goes to the server log | `server/src/middlewares/error-handler.js` |
| CORS **closed by default**; allowed origins are listed one by one (the `*` wildcard is rejected at startup) | `server/src/config/env.js`, `server/src/app.js` |
| Rate limiting per client (429 with `Retry-After`), request body limited to 10 KB, `Content-Type` enforced | `server/src/middlewares/` |
| Request bodies are **never logged** (they could contain personal data); client request ids are sanitised before reaching the logs | `server/src/middlewares/request-logger.js`, `request-id.js` |
| Static files are served only from `public/`; dotfiles, `server/`, `package.json` and path traversal are blocked | tested in `test/server/api.test.js` |
| **Import is untrusted input**: every row goes through the same per-field rules as the API, is all-or-nothing, capped at 500 tasks and 1 MB; ids, `completed` and timers in a file are ignored; CSV cells starting with `=`, `+`, `-` or `@` are neutralised on export (formula injection) | `server/src/services/transfer.js`, `test/server/transfer.test.js` |
| **SQL injection**: every user value reaches PostgreSQL as a bound parameter (`$1`, `$2`…), never concatenated; `CHECK` constraints as a second defence; the connection string is never echoed in errors or logs | `server/src/repositories/postgres.repository.js`, `test/server/repository.test.js` (real SQL on PGlite), `storage.test.js` |
| **The statistics dashboard** writes every value from the report with `textContent` and checks the shape of the report before drawing it | `public/js/dashboard/`, `test/integration/dashboard.test.js` |
| Configuration only from environment variables; the server **refuses to start** on invalid configuration; `.env` is git-ignored and docker-ignored | `server/src/config/env.js`, `.gitignore`, `.dockerignore` |
| Container runs **as non-root**, read-only filesystem, no Linux capabilities, `no-new-privileges`, memory and process limits | `Dockerfile`, `docker-compose.yml`, `scripts/container-smoke-test.sh` |
| Repository scanned for personal paths and API keys on every test run | `test/docs/no-leaks.test.js` |
| Dependencies pinned by `package-lock.json`; CI on Node 20 and 22; **dependency audit blocks on high severity**; CodeQL; Dependabot | `.github/workflows/`, `.github/dependabot.yml` |

### Dependency audit

- **Runtime dependencies: 4** (`express`, `cors`, `dotenv`, `@neondatabase/serverless`). `npm audit --omit=dev` reports **0 vulnerabilities**, and the CI blocks any high or critical finding in them.
- Development tooling: `npm audit` reports moderate findings from `minimatch` ReDoS (through `@modelcontextprotocol/server-filesystem` and `nodemon`; both are development-only tools). The fixed releases require a newer Node than the project's minimum (Node 20), so it is a **documented, accepted risk**: exploiting it needs attacker-controlled glob patterns on a developer machine. Revisit when the minimum Node version moves.

### Known limits

- **No authentication or authorisation yet**: anyone who can reach the API can read and change every task. Do not expose it to the internet as is.
- Data lives **in the server's memory** and is lost on restart; the rate limiter is also per process.
- The server speaks plain HTTP; TLS and HSTS are expected to be handled by the platform (reverse proxy, load balancer, hosting).

## Español

### Versiones soportadas

Solo la última versión de `main` recibe correcciones.

### Cómo informar de una vulnerabilidad

**No abras una incidencia pública** para problemas de seguridad. Infórmalo en privado desde GitHub:
**Security → Report a vulnerability** en <https://github.com/Unopunto80Jogan/taskflow/security>.
Incluye los pasos para reproducirlo, la versión afectada y el impacto observado.

### Diseño de seguridad

Ver la tabla de la sección en inglés: **no confiar nunca en el cliente** (validación estricta en la frontera de red), texto de usuario con `textContent`, CSP estricta y cabeceras de seguridad en todas las respuestas, **errores que no filtran detalles internos** (el 500 es genérico y la traza solo va al log), CORS cerrado por defecto, límite de peticiones y de tamaño del cuerpo, cuerpos de peticiones que nunca se registran, archivos estáticos solo desde `public/`, configuración solo por variables de entorno (el servidor se niega a arrancar si es inválida), contenedor sin root y con el sistema de archivos de solo lectura, escáner de fugas en los tests, y CI con auditoría de dependencias que bloquea, CodeQL y Dependabot.

### Auditoría de dependencias

- **Dependencias de ejecución: 4** (`express`, `cors`, `dotenv`, `@neondatabase/serverless`). `npm audit --omit=dev` da **0 vulnerabilidades** y el CI bloquea cualquier hallazgo alto o crítico en ellas.
- Herramientas de desarrollo: `npm audit` da hallazgos de gravedad moderada por `minimatch` (a través del servidor MCP de desarrollo y de `nodemon`, solo para desarrollo). Las versiones corregidas exigen un Node más reciente que el mínimo del proyecto (Node 20), así que es un **riesgo documentado y aceptado**. Se revisará al subir la versión mínima de Node.

### Límites conocidos

- **Todavía no hay autenticación ni autorización**: cualquiera que alcance la API puede leer y modificar todas las tareas. No la expongas a internet tal cual.
- Sin `DATABASE_URL` los datos viven **en la memoria del servidor** y se pierden al reiniciar; con ella persisten en PostgreSQL. El limitador de peticiones es por proceso.
- **Una única lista compartida:** sin usuarios, todo el que alcance la API ve y cambia las mismas tareas.
- La **cadena de conexión de la base de datos es una contraseña**: va solo en variables de entorno (nunca en el repositorio, `.env` está ignorado) y la aplicación no la repite en errores ni logs.
- El servidor habla HTTP sin cifrar; se espera que TLS y HSTS los gestione la plataforma (proxy inverso, balanceador, alojamiento).
