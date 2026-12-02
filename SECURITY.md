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
| User text is written with `textContent` / `.value`, never parsed as HTML (XSS) | `public/js/ui/view.js`, tested in `test/integration/app.test.js` |
| Strict Content-Security-Policy (no inline scripts or styles, no third-party origins) | `vercel.json`, guarded by `test/integration/csp.test.js` and the canary |
| `nosniff`, anti-framing, referrer and permissions headers | `vercel.json` |
| Data read from LocalStorage is treated as untrusted and sanitised | `sanitizeTasks` in `public/js/domain/tasks.js` |
| No backend, no cookies, no third-party requests, no secrets | — |
| Repository scanned for personal paths and API keys on every test run | `test/docs/no-leaks.test.js` |
| Dependencies pinned by `package-lock.json`; CI on Node 20 and 22 | `.github/workflows/ci.yml` |

### Dependency audit

- **Runtime dependencies: 0.** Production serves only static files, so `npm audit --omit=dev` reports 0 vulnerabilities.
- Development tooling: `npm audit` reports **3 moderate** findings, all from `minimatch` ReDoS through `@modelcontextprotocol/server-filesystem` (a local MCP server used only during development). The fixed release requires Node 24 and this project supports Node 20, so it is a **documented, accepted risk**: exploiting it needs attacker-controlled glob patterns sent to a local stdio server. Revisit when the minimum Node version moves to 24.

### Known limits

- Data lives in the browser (LocalStorage): anyone with access to that browser profile can read it. Do not store sensitive information.
- HSTS is managed by the hosting platform and is not configured in this repository.

## Español

### Versiones soportadas

Solo la última versión de `main` recibe correcciones.

### Cómo informar de una vulnerabilidad

**No abras una incidencia pública** para problemas de seguridad. Infórmalo en privado desde GitHub:
**Security → Report a vulnerability** en <https://github.com/Unopunto80Jogan/taskflow/security>.
Incluye los pasos para reproducirlo, la versión afectada y el impacto observado.

### Diseño de seguridad

Ver la tabla de la sección en inglés: texto de usuario con `textContent`, CSP estricta, cabeceras de seguridad, datos de LocalStorage tratados como no fiables, sin backend ni secretos, escáner de fugas en los tests y CI en Node 20 y 22.

### Auditoría de dependencias

- **Dependencias de ejecución: 0.** Producción solo sirve archivos estáticos: `npm audit --omit=dev` da 0 vulnerabilidades.
- Herramientas de desarrollo: `npm audit` da **3 moderadas**, todas por `minimatch` a través de `@modelcontextprotocol/server-filesystem` (servidor MCP local, solo para desarrollo). La versión corregida exige Node 24 y el proyecto soporta Node 20, así que es un **riesgo documentado y aceptado**. Se revisará al subir la versión mínima de Node a 24.

### Límites conocidos

- Los datos viven en el navegador (LocalStorage): cualquiera con acceso a ese perfil puede leerlos. No guardes información sensible.
- HSTS lo gestiona la plataforma de despliegue y no se configura en este repositorio.
