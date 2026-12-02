# Changelog

All notable changes to this project are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).
Todos los cambios relevantes se documentan aquí.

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

[2.0.0]: https://github.com/Unopunto80Jogan/taskflow/releases/tag/v2.0.0
[1.0.0]: https://github.com/Unopunto80Jogan/taskflow/releases/tag/v1.0.0
