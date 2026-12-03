<div align="center">

# TaskFlow

**Gestor de tareas sin dependencias de ejecución, hecho con JavaScript puro, Tailwind CSS y LocalStorage: arquitectura por capas, más de 200 tests, CSP estricta y CI/CD.**

[![CI](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml)
[![Canary](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-339933.svg)](.nvmrc)
[![Dependencias de ejecución](https://img.shields.io/badge/dependencias%20de%20ejecuci%C3%B3n-0-brightgreen.svg)](package.json)

[English](README.md) · **Español**

### [🚀 Demo en vivo](https://taskflow-eosin-five.vercel.app/)

<img src="assets/screenshot.png" alt="TaskFlow con cinco tareas, el buscador, el filtro de prioridad y el panel de estadísticas" width="760">

</div>

---

## Índice

1. [Características](#1-características)
2. [Tecnologías](#2-tecnologías)
3. [Puesta en marcha](#3-puesta-en-marcha)
4. [Scripts](#4-scripts)
5. [Arquitectura](#5-arquitectura)
6. [Estructura del proyecto](#6-estructura-del-proyecto)
7. [Calidad y pruebas](#7-calidad-y-pruebas)
8. [Seguridad](#8-seguridad)
9. [Accesibilidad](#9-accesibilidad)
10. [Despliegue](#10-despliegue)
11. [Flujo de Git y versiones](#11-flujo-de-git-y-versiones)
12. [Desarrollo asistido por IA](#12-desarrollo-asistido-por-ia)
13. [Limitaciones conocidas y hoja de ruta](#13-limitaciones-conocidas-y-hoja-de-ruta)
14. [Contribuir, seguridad y licencia](#14-contribuir-seguridad-y-licencia)

---

## 1. Características

| Área | Qué hace |
|------|----------|
| **Tareas** | Crear, completar, eliminar y **editar en línea** (título y prioridad) |
| **Prioridades** | Baja, Media y Alta, con color |
| **Filtros** | Por estado (todas / pendientes / completadas) **y** por prioridad; se combinan |
| **Búsqueda** | Sin distinguir mayúsculas ni tildes (`arbol` encuentra `Árbol`); deben aparecer todas las palabras, en cualquier orden |
| **Estadísticas** | Total, pendientes, completadas y % de progreso, en tiempo real |
| **Persistencia** | LocalStorage; los datos sobreviven a recargas. Lo guardado se valida al cargar |
| **Validación** | Título obligatorio, límite de 120 caracteres, espacios normalizados, mensajes de error claros |
| **Responsive** | Diseño móvil primero; dos columnas desde 768 px |
| **Accesible** | Uso completo con teclado, foco visible, enlace de salto, etiquetas ARIA, regiones vivas, `prefers-reduced-motion` |
| **Seguro** | Sin `innerHTML`, Content-Security-Policy estricta, cabeceras HTTP reforzadas |

## 2. Tecnologías

| Capa | Tecnología |
|------|------------|
| Marcado | HTML5 (landmarks semánticos, `<template>`) |
| Estilos | Tailwind CSS 3.4 (CLI). La primera versión en CSS puro se conserva en la etiqueta `v0.3-css-vanilla` |
| Lógica | Módulos ES2022 de JavaScript, sin framework y sin dependencias de ejecución |
| Tipos | JSDoc comprobado por TypeScript (`strict`, `checkJs`), sin paso de compilación para el JS |
| Tests | Test runner integrado de Node, jsdom |
| Lint | ESLint 9 |
| Hosting | Vercel (estático), desplegado desde GitHub en cada push a `main` |
| CI | GitHub Actions (Node 20 y 22) + canary programado |

## 3. Puesta en marcha

**Requisitos:** [Node.js](https://nodejs.org/) 20.11 o superior y [Git](https://git-scm.com/).

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm install
npm run build        # genera public/css/output.css (ignorado por Git; necesario para ver los estilos)
npm run serve        # http://localhost:3000
```

> **No** abras `public/index.html` con doble clic: los módulos ES no cargan con `file://`. Usa siempre `npm run serve`.

<details>
<summary>Solución de problemas</summary>

| Síntoma | Causa y solución |
|---------|------------------|
| La página no tiene estilos | `public/css/output.css` se genera. Ejecuta `npm run build` |
| `npx`/`npm` falla con `ENOENT ... AppData\Roaming\npm` (Windows) | Crea la carpeta: `mkdir $env:APPDATA\npm` |
| Página en blanco y errores de módulos | Abriste el archivo directamente; usa `npm run serve` |
| Las tareas «han desaparecido» | LocalStorage es por navegador, perfil y dirección (`localhost:3000` ≠ la web desplegada) |

</details>

## 4. Scripts

| Comando | Qué hace |
|---------|----------|
| `npm run serve` | Sirve `public/` en el puerto 3000 |
| `npm run serve:prod` | Igual, **con las cabeceras de seguridad de producción** de `vercel.json` |
| `npm run build` | Compila y minifica Tailwind en `public/css/output.css` |
| `npm run dev` | Recompila el CSS en cada cambio |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript sobre los tipos JSDoc (`strict`) |
| `npm test` | Todos los tests (243) |
| `npm run test:unit` · `npm run test:integration` | Una sola capa |
| `npm run test:coverage` | Cobertura de `public/js` |
| `npm run quality:mutation` | Pruebas de mutación: rompe el código de 30 formas y exige que los tests fallen |
| `npm run test:canary` | Comprobaciones sobre la web desplegada (`BASE_URL=... ` para cambiar el destino) |
| `npm run check` | **lint + tipos + tests + build** (lo que ejecuta el CI) |
| `npm run mcp:verify` | Verifica el servidor MCP de archivos |

## 5. Arquitectura

```text
 main.js ──► app.js            composición: conecta estado, vista y eventos
                │
        ┌───────┴────────┐
        ▼                ▼
   state/store.js    ui/view.js         sin lógica de negocio
        │                │
        ▼                ▼
   infra/storage.js   domain/tasks.js · domain/validation.js
   (inyectable)       puro: sin DOM, sin almacenamiento, nunca muta argumentos
```

| Capa | Archivo(s) | Responsabilidad | Se prueba con |
|------|------------|-----------------|---------------|
| Dominio | `domain/validation.js`, `domain/tasks.js` | Reglas, filtrado, búsqueda, edición, saneado | Unitarios (objetos congelados prueban que no hay mutación) |
| Infraestructura | `infra/storage.js` | Persistencia tras un backend inyectable | Unitarios (backends falsos: lleno, bloqueado, corrupto) |
| Estado | `state/store.js` | Única fuente de verdad, suscriptores, persistencia | Unitarios |
| Vista | `ui/view.js` | Solo lee y escribe el DOM | Integración (jsdom) |
| Composición | `app.js`, `main.js` | Eventos (delegados) y conexión | Integración (jsdom) |

**Decisiones clave**

- **Flujo de datos en un solo sentido:** evento → acción del store → nuevo estado inmutable → persistir → dibujar.
- **Inyección de dependencias** (`storage`, `document`, `generateId`, `now`): todo es determinista y se prueba sin navegador.
- **Fallar de forma segura:** datos corruptos, almacenamiento bloqueado o cuota llena no rompen la app; sigue funcionando en memoria.
- **Errores esperados vs inesperados:** `ValidationError` se muestra al usuario; cualquier otro se propaga.
- **Delegación de eventos:** un listener por tipo de evento atiende a todas las tareas, también a las futuras.

## 6. Estructura del proyecto

```text
taskflow/
├── public/                       # Lo que se despliega
│   ├── index.html
│   ├── css/output.css            # generado por Tailwind (ignorado por Git)
│   └── js/
│       ├── main.js               # punto de entrada del navegador
│       ├── app.js                # composición
│       ├── domain/               # lógica pura: tasks.js, validation.js
│       ├── infra/storage.js      # LocalStorage tras una interfaz
│       ├── state/store.js        # estado inmutable + suscriptores
│       └── ui/view.js            # dibujo del DOM
├── src/input.css                 # entrada de Tailwind
├── test/                         # TODOS los tests están aquí
│   ├── unit/  integration/       #   lógica, estado, almacenamiento, app (jsdom), CSP
│   ├── ai/    docs/  mcp/  tools/#   banco de IA, enlaces y fugas, MCP, herramientas
│   └── canary/                   #   comprobaciones sobre la web desplegada
├── tools/                        # ai-compare, canary, mcp, quality (lanzadores, mutación)
├── docs/ai/                      # documentación del desarrollo asistido por IA
├── assets/screenshot.png
├── .github/                      # workflows (ci, canary) y plantilla de PR
├── .cursor/  .cursorignore       # reglas del proyecto y configuración MCP
├── eslint.config.js  tsconfig.json  tailwind.config.cjs  vercel.json  package.json
└── README.md  README.es.md  CHANGELOG.md  CONTRIBUTING.md  SECURITY.md  LICENSE
```

## 7. Calidad y pruebas

Salida real, capturada el 2 de diciembre de 2026 con Node v20.11.1. Los nombres de los tests están en español.

### 7.1 La puerta completa

```text
$ npm run lint
> eslint .                                   (sin salida: 0 problemas)

$ npm run typecheck
> tsc -p tsconfig.json                       (sin salida: 0 errores)

$ npm test
# tests 243
# suites 0
# pass 243
# fail 0
# cancelled 0
# skipped 0
# todo 0

$ npm run build
Rebuilding...
Done in 672ms.                               (public/css/output.css: 14.054 bytes)
```

### 7.2 Pirámide de tests

| Carpeta | Tests | Qué demuestra |
|---------|------:|---------------|
| `test/unit` | 70 | Reglas del dominio, estado, almacenamiento (incluidos los fallos). Inmutabilidad comprobada con `Object.freeze` |
| `test/integration` | 50 | El **`index.html` real** + la app completa sobre jsdom, manejada como un usuario: alta, validación, completar, eliminar, filtrar, buscar, editar, persistir, foco del teclado, XSS y compatibilidad del HTML con la CSP |
| `test/ai` | 26 | El banco de comparación de asistentes de IA, su cliente de API y el constructor de variantes de prompt |
| `test/docs` | 38 | Todos los enlaces de la documentación resuelven; el repositorio no contiene secretos ni rutas personales |
| `test/mcp` | 11 | El servidor MCP cumple el protocolo, expone las herramientas y **no puede leer ni escribir fuera del proyecto** |
| `test/tools` | 20 | Lanzador de tests, utilidades del canary, servidor estático con cabeceras (incluido *path traversal*) |
| `test/canary` | 9 | Comprobaciones de la web desplegada (se ejecutan aparte, ver 7.5) |

### 7.3 Cobertura

```text
$ npm run test:coverage
# archivo                    | líneas % | ramas % | funciones %
# public\js\app.js           |   100.00 |   77.14 |      100.00
# public\js\domain\tasks.js  |   100.00 |   98.77 |      100.00
# public\js\domain\validation.js | 100.00 | 100.00 |     100.00
# public\js\infra\storage.js |   100.00 |  100.00 |      100.00
# public\js\state\store.js   |   100.00 |  100.00 |      100.00
# public\js\ui\view.js       |   100.00 |   90.24 |      100.00
# todos (incl. tests)        |   100.00 |   96.66 |       98.97
```

### 7.4 Pruebas de mutación: ¿los tests detectan errores de verdad?

Un 100 % de cobertura demuestra que las líneas se ejecutan, no que los tests notarían un fallo. `tools/quality/mutation-smoke.mjs` introduce 30 fallos deliberados de uno en uno (y restaura siempre el código) y exige que la batería falle cada vez:

<details>
<summary><code>npm run quality:mutation</code> — 30/30 detectados (pulsa para ver)</summary>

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

### 7.5 Tests canary: ¿está sana *producción*?

Un canary comprueba el **despliegue**, no el código. Se ejecuta tras cada despliegue de producción, cada 6 horas y a demanda ([`canary.yml`](.github/workflows/canary.yml)). Recorre todo el grafo de módulos ES, así que un archivo olvidado en un despliegue se detecta.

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

También se comprobó que el canary **falla cuando debe**: contra un despliegue roto a propósito (un módulo borrado, el CSS vacío y un `.env` expuesto) fallaron exactamente las tres comprobaciones correspondientes, con mensajes que indican qué se rompió.

### 7.6 Integración continua

[`ci.yml`](.github/workflows/ci.yml) ejecuta lint, comprobación de tipos, tests y build en **Node 20 y 22** en cada push y pull request, con permisos mínimos (`contents: read`).

## 8. Seguridad

| Medida | Evidencia |
|--------|-----------|
| El texto del usuario se escribe con `textContent` / `.value`, nunca se interpreta como HTML | Los tests de integración inyectan `<img onerror>` y `<script>`; no se ejecuta nada. El mutante «XSS» se detecta |
| **CSP estricta**: `script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'`… | En un navegador real la política se aplicó (eventos `securitypolicyviolation` bloquearon un script en línea, un estilo en línea y una imagen de terceros) y la app siguió funcionando |
| `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` | Verificadas por el canary en cada despliegue |
| Los datos de LocalStorage son no fiables | `sanitizeTasks` descarta elementos mal formados e ids repetidos; probado con datos manipulados |
| Sin secretos ni rutas personales en el repositorio | `test/docs/no-leaks.test.js` escanea todos los archivos de texto en cada ejecución |
| **0 dependencias de ejecución** | `npm audit --omit=dev`: 0 vulnerabilidades. En [SECURITY.md](SECURITY.md) los 3 hallazgos moderados de herramientas de desarrollo, aceptados hasta Node 24 |

Para reproducir las cabeceras de producción en local: `npm run serve:prod`.

## 9. Accesibilidad

- Toda la interfaz se puede usar con el teclado; anillos `:focus-visible` visibles.
- Enlace «Saltar al contenido principal»; landmarks semánticos (`header`, `main`, `aside`, `nav`, `search`).
- Todo control tiene nombre accesible: `label for`, etiquetas que envuelven los campos en el editor y `aria-label` por tarea (`Completar: …`, `Editar: …`, `Eliminar: …`).
- `aria-live="polite"` en las estadísticas y en el contador de resultados; `role="alert"` en los errores con `aria-invalid`.
- `aria-pressed` en los botones de filtro.
- **El foco se gestiona** tras redibujar la lista (completar, eliminar, editar, guardar, cancelar, limpiar filtros): cubierto por tests de integración y de mutación.
- `prefers-reduced-motion` desactiva las animaciones.

## 10. Despliegue

Alojado en **Vercel** como sitio estático, conectado a este repositorio de GitHub. Cada push a `main` compila y despliega automáticamente.

| Ajuste | Valor (de `vercel.json`) |
|--------|--------------------------|
| Comando de build | `npm run build` |
| Carpeta de salida | `public` |
| Comando de instalación | `npm install` |
| Cabeceras | Cabeceras de seguridad y CSP (sección 8) |

Para desplegar tu propia copia: importa el repositorio en Vercel (**Add New → Project**); no hacen falta variables de entorno. Tras cada despliegue, el workflow canary comprueba producción.

## 11. Flujo de Git y versiones

Una rama `feature/*` por paso, fusionada en `main` con `--no-ff`, cada etapa etiquetada. Los mensajes de commit siguen [Conventional Commits](https://www.conventionalcommits.org/).

| Etiqueta | Contenido |
|----------|-----------|
| `v0.1-setup` | README, LICENSE, `.gitignore` |
| `v0.2-html` | HTML semántico |
| `v0.3-css-vanilla` | Diseño en CSS puro (variables, Flexbox, media queries) |
| `v0.3b-tailwind` | Migrado a Tailwind |
| `v0.4-js` | Lógica JavaScript y LocalStorage |
| `v1.0.0` | Accesibilidad, configuración de despliegue y README final de la fase 1 |
| `v2.0-ai-01` … `v2.0-ai-05` | Fase 2, una etiqueta por paso |
| `v2.0.0` | Versión final de la fase 2 |

```bash
git checkout v0.3-css-vanilla    # ver el proyecto en ese punto
git checkout main                # volver
git log --oneline --graph --all  # ver ramas y fusiones
```

Consulta el [CHANGELOG](CHANGELOG.md).

## 12. Desarrollo asistido por IA

La fase 2 del curso integra herramientas de IA en el flujo de trabajo. Todo está documentado en **[`docs/ai/`](docs/ai/README.md)**:

| Documento | Contenido |
|-----------|-----------|
| [01 Comparativa de asistentes](docs/ai/01-comparativa-asistentes.md) | Un banco reproducible con puntuación objetiva (funciones generadas ejecutadas contra tests; 9 fallos introducidos; un control negativo) |
| [02 Flujo con Cursor](docs/ai/02-flujo-cursor.md) | Configuración, reglas del proyecto, laboratorios con criterios de aceptación |
| [03 Catálogo de prompts](docs/ai/03-prompts.md) | Cada prompt, literal |
| [04 Refactorización y MCP](docs/ai/04-refactorizacion-y-mcp.md) | La refactorización por capas, las puertas de calidad y un servidor MCP verificado |
| [05 Ingeniería de prompts](docs/ai/05-prompt-engineering.md) | Roles, few-shot, experimento con y sin IA, las funciones de búsqueda, filtro y edición |
| [06 Reflexión](docs/ai/06-reflexion.md) | Riesgos y beneficios respaldados por incidentes de este mismo proyecto |

> **Estado, con claridad.** Todos los resultados de esos documentos proceden de ejecuciones reales y documentadas; lo que no se pudo medir (por ejemplo, la versión exacta de los modelos) figura como no registrado y no se inventa ningún dato.

## 13. Limitaciones conocidas y hoja de ruta

**Limitaciones**

- Los datos viven en el navegador: no se comparten entre dispositivos ni usuarios.
- Verificado en Chrome. El diseño responsive se apoya en los puntos de corte de Tailwind y **no** está cubierto por tests visuales automáticos.
- Los tests no se ejecutan en un motor de navegador real (jsdom); las comprobaciones en navegador real documentadas aquí fueron manuales.
- Los filtros y la búsqueda no se guardan (por diseño).

**Hoja de ruta:** reordenar con arrastrar y soltar · fechas límite · tests de extremo a extremo con Playwright · modo oscuro · sincronización opcional con un backend · i18n.

## 14. Contribuir, seguridad y licencia

- [CONTRIBUTING.md](CONTRIBUTING.md): puesta en marcha, flujo de trabajo, reglas de arquitectura.
- [SECURITY.md](SECURITY.md): cómo informar de una vulnerabilidad y el diseño de seguridad.
- [Licencia MIT](LICENSE) © 2026 Unopunto80Jogan.
