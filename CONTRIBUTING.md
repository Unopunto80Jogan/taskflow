# Contributing · Contribuir

[English](#english) · [Español](#español)

## English

### Setup

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm install
npm run build        # generates public/css/output.css (required to see styles)
npm run serve        # http://localhost:3000
```

Requires Node.js 20.11 or newer (`.nvmrc` pins 20).

### Workflow

1. Create a branch: `git checkout -b feature/short-name` (or `fix/...`, `docs/...`).
2. Make small, focused commits using **Conventional Commits** in the form `type(scope): description` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`, `style`). Present tense, no trailing full stop.
3. **Write the test first** (or alongside). Behaviour changes without tests will not be merged.
4. Run the whole gate before pushing:

   ```bash
   npm run check    # lint + type check + tests + build
   ```

5. Open a pull request using the template. CI runs on Node 20 and 22.

### Architecture rules

- `domain/` is pure: no DOM, no storage, **no mutation of arguments**.
- User text is written with `textContent` or `.value`, **never** `innerHTML`. The CSP forbids inline scripts, styles and event handlers: do not add them.
- Tailwind classes must appear as complete strings in the source so the compiler finds them.
- Dependencies are injected (storage, clock, ids, document) so everything is testable without a browser.
- No runtime dependencies. A new dev dependency needs a justification and must support Node 20.

### Useful commands

| Command | Purpose |
|---------|---------|
| `npm run test:unit` / `test:integration` | A single test layer |
| `npm run test:coverage` | Coverage report |
| `npm run quality:mutation` | Breaks the code on purpose and checks the tests notice |
| `npm run serve:prod` | Serves `public/` with the production security headers |
| `npm run test:canary` | Health checks against production (`BASE_URL=... ` to change the target) |

## Español

### Puesta en marcha

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm install
npm run build        # genera public/css/output.css (necesario para ver los estilos)
npm run serve        # http://localhost:3000
```

Requiere Node.js 20.11 o superior.

### Flujo de trabajo

1. Crea una rama: `git checkout -b feature/nombre-corto` (o `fix/...`, `docs/...`).
2. Commits pequeños con **Conventional Commits**: `tipo(ámbito): descripción`, en presente y sin punto final.
3. **Escribe el test primero** (o a la vez). No se fusionan cambios de comportamiento sin tests.
4. Antes de subir: `npm run check` (lint + tipos + tests + build).
5. Abre una pull request con la plantilla. El CI se ejecuta en Node 20 y 22.

### Reglas de arquitectura

- `domain/` es puro: sin DOM, sin almacenamiento y **sin mutar argumentos**.
- El texto del usuario se escribe con `textContent` o `.value`, **nunca** con `innerHTML`. La CSP prohíbe scripts, estilos y manejadores en línea: no los añadas.
- Las clases de Tailwind deben aparecer completas en el código para que el compilador las detecte.
- Las dependencias se inyectan (almacenamiento, reloj, ids, documento).
- Sin dependencias de ejecución. Una dependencia de desarrollo nueva necesita justificación y soporte para Node 20.
