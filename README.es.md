<div align="center">

# TaskFlow

**Un gestor de tareas con API REST (Node.js + Express 5), persistencia en PostgreSQL y un frontend sin frameworks: arquitectura por capas, 651 tests, CSP estricta, contenedor endurecido y un pipeline CI/CD.**

[![CI](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml)
[![Canary](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-339933.svg)](.nvmrc)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-4-brightgreen.svg)](server/package.json)

[English](README.md) · **Español**

### [🚀 Demo en vivo](https://taskflow-eosin-five.vercel.app/) · [📊 Panel de estadísticas](https://taskflow-eosin-five.vercel.app/dashboard.html)

<img src="assets/planner-lista.png" alt="TaskFlow en vista de lista: tareas con fecha límite, responsable, etiquetas, subtareas, selector de estado y botón de cronómetro" width="760">

</div>

---

Construí TaskFlow como mi entrega de la Fase 3 (*Backend con Node.js y Express*) y lo traté como un pequeño servicio de producción, no como un ejercicio: una API por capas con validación estricta, una base de datos real detrás de una interfaz de repositorio, un contrato verificado contra el servidor en ejecución, un contenedor que pasa una prueba de humo automática y un pipeline que bloquea ante cualquiera de esas cosas. Este README es el manual de todo el repositorio: qué hace, cómo se ejecuta, cómo está construido, por qué tomé cada decisión y para qué sirve cada archivo. Todas las salidas que verás abajo se capturaron ejecutando el comando, no se escribieron a mano.

| Tablero | Calendario |
|:---:|:---:|
| <img src="assets/planner-tablero.png" alt="Vista de tablero con una columna por estado" width="380"> | <img src="assets/planner-calendario.png" alt="Calendario mensual por fecha límite" width="380"> |

| Panel de estadísticas (indicadores y gráficos) | Tendencia semanal |
|:---:|:---:|
| <img src="assets/panel-estadisticas.png" alt="Panel: % entregado a tiempo, indicadores, barra de estado y barra de plazos" width="380"> | <img src="assets/panel-tendencia.png" alt="Panel: tendencia semanal de tareas creadas y completadas" width="380"> |

## Índice

1. [Funcionalidades](#1-funcionalidades)
2. [Tecnologías](#2-tecnologías)
3. [Puesta en marcha](#3-puesta-en-marcha)
4. [Configuración](#4-configuración)
5. [Scripts](#5-scripts)
6. [Arquitectura](#6-arquitectura)
7. [Modelo de datos y persistencia](#7-modelo-de-datos-y-persistencia)
8. [API REST](#8-api-rest)
9. [Frontend](#9-frontend)
10. [Mapa del repositorio](#10-mapa-del-repositorio)
11. [Calidad y pruebas](#11-calidad-y-pruebas)
12. [DevOps: contenedor y pipeline](#12-devops-contenedor-y-pipeline)
13. [Seguridad](#13-seguridad)
14. [Accesibilidad](#14-accesibilidad)
15. [Despliegue](#15-despliegue)
16. [Flujo de Git y versiones](#16-flujo-de-git-y-versiones)
17. [Índice de documentación](#17-índice-de-documentación)
18. [Contexto: el curso y el trabajo con IA](#18-contexto-el-curso-y-el-trabajo-con-ia)
19. [Limitaciones conocidas y hoja de ruta](#19-limitaciones-conocidas-y-hoja-de-ruta)
20. [Contribuir, seguridad y licencia](#20-contribuir-seguridad-y-licencia)

---

## 1. Funcionalidades

| Área | Qué hace |
|------|----------|
| **Tareas** | Crear, completar, eliminar y **editar en línea** |
| **Campos tipo Planner** | Descripción, estado (por hacer / en curso / hecha), fechas de inicio y límite, etiquetas, responsable, subtareas (se marcan desde la lista) y **repetición** (diaria, semanal, mensual: al completar una tarea repetitiva nace la siguiente) |
| **Vistas** | **Lista**, **tablero** (una columna por estado; las tarjetas se mueven con botones o arrastrando) y **calendario** (cuadrícula mensual por fecha límite). Las tres comparten los mismos filtros |
| **Control de tiempo** | Un cronómetro por tarea, que se arranca y se para desde la tarjeta; el tiempo avanza en vivo y completar la tarea lo detiene |
| **Importar / exportar** | Descarga todo en JSON o en CSV compatible con Excel, e importa cualquiera de los dos (combinar o reemplazar) con validación estricta fila a fila: todo o nada, 500 tareas, 1 MB |
| **API REST** | Endpoints orientados a recursos con la semántica HTTP correcta (201, 204, 400, 404, 405, 413, 415, 429), un formato de error uniforme y un contrato OpenAPI |
| **Estados de red** | La interfaz muestra los estados de **carga, éxito y error**, ofrece «Reintentar» ante fallos temporales y nunca pierde lo que escribiste |
| **Prioridades** | Baja, Media y Alta, con código de color |
| **Filtros** | Por estado (todas / pendientes / completadas), prioridad y etiqueta, más la búsqueda de texto. Se combinan todos y se aplican a la lista, el tablero y el calendario |
| **Búsqueda** | Sin distinguir mayúsculas ni tildes (`arbol` encuentra `Árbol`); deben aparecer todas las palabras, en cualquier orden |
| **Estadísticas** | Total, pendientes, completadas y % de progreso, en vivo, en el panel lateral |
| **Panel de estadísticas** | Una página independiente (`/dashboard.html`): % entregado a tiempo, vencidas, tiempo hasta completar, tiempo cronometrado, tendencia semanal, desglose por prioridad / etiqueta / responsable y últimas completadas, con filtros (periodo, prioridad, etiqueta, responsable). Los gráficos son SVG construidos a mano, sin librería de gráficos, y cada uno tiene vista de tabla y tooltips accesibles con teclado |
| **Persistencia** | En el **servidor**: **PostgreSQL** (Neon) si hay `DATABASE_URL`, con migraciones versionadas; si no, en memoria. `GET /health` informa de cuál se usa (`storage`). El navegador no guarda nada: sin LocalStorage |
| **Validación** | Dos veces: en el formulario, para dar respuesta rápida, y **de forma estricta en el servidor** (nunca se confía en el cliente) |
| **Operable** | Sondas de salud, logs estructurados en JSON con identificador de petición, apagado ordenado, límite de peticiones |
| **Accesible** | Uso completo con teclado, foco visible, enlace de salto, etiquetas ARIA, regiones vivas, `prefers-reduced-motion` |
| **Seguro** | Sin `innerHTML`, Content-Security-Policy estricta, CORS cerrado por defecto, errores 500 genéricos, contenedor sin root |

## 2. Tecnologías

| Capa | Tecnología |
|------|------------|
| Servidor | Node.js ≥ 20.11, **Express 5**, módulos ES. Dependencias de ejecución: `express`, `cors`, `dotenv`, `@neondatabase/serverless` |
| Base de datos | PostgreSQL con `@neondatabase/serverless` (driver HTTP, apto para serverless) detrás de una interfaz de repositorio; los tests ejecutan el SQL real en **PGlite** (PostgreSQL compilado a WebAssembly) |
| Cliente | HTML5, Tailwind CSS 3.4 (CLI), JavaScript ES2022 con módulos y `fetch`, sin framework |
| Tipos | JSDoc comprobado por TypeScript (`strict`, `checkJs`) sobre cliente **y** servidor |
| Tests | El ejecutor de tests integrado de Node, jsdom, HTTP real contra un servidor real |
| Calidad | ESLint 9, cobertura, pruebas de mutación, tests de contrato con OpenAPI y Postman |
| Contenedor | Dockerfile multi-etapa sobre Alpine, Docker Compose |
| CI/CD | GitHub Actions (Node 20 y 22), CodeQL, Dependabot, publicación en GHCR |

## 3. Puesta en marcha

**Requisitos:** [Node.js](https://nodejs.org/) 20.11 o superior y [Git](https://git-scm.com/). [Docker](https://www.docker.com/) es opcional.

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm ci                          # instala el proyecto y el workspace server/
cp server/.env.example server/.env   # configuración (PORT es obligatorio)
npm run build                   # genera public/css/output.css (ignorado por Git)
npm start                       # API + frontend en http://localhost:3000
```

Con Docker, en lugar de los tres últimos pasos: `docker compose up --build` (y abre http://localhost:3000).

Sin base de datos el servidor guarda las tareas en memoria, que es todo lo que hace falta para desarrollar. Para probar PostgreSQL, pon una cadena de conexión en `server/.env` como `DATABASE_URL` (sección 4); las tablas se crean en la primera petición que las necesita. Antes de enviar un cambio ejecuto `npm run check`, que es exactamente lo que ejecuta el CI.

> El servidor sirve también el frontend (mismo origen, no hace falta CORS). **No** abras `public/index.html` con doble clic: la página necesita la API y los módulos ES no se cargan con `file://`.

<details>
<summary>Solución de problemas</summary>

| Síntoma | Causa y solución |
|---------|------------------|
| `No se pudo iniciar el servidor: El puerto no está definido` | Falta `PORT`. Copia `server/.env.example` a `server/.env` (ver [`docs/operations.md`](docs/operations.md)) |
| `El puerto 3000 ya está en uso` | Otro proceso ocupa el puerto. Cambia `PORT` o páralo (`netstat -ano \| findstr :3000` en Windows) |
| La página no tiene estilos | `public/css/output.css` se genera. Ejecuta `npm run build` |
| La página dice *No se pudo conectar con el servidor* | El servidor no está en marcha o la página no la sirve él. Arráncalo con `npm start` |
| Las tareas «desaparecieron» | Sin `DATABASE_URL` los datos viven en memoria y se pierden al reiniciar (ADR 0003). `GET /api/v1/health` debe decir `"storage":"postgres"` para que las tareas persistan (ADR 0009) |
| `/api/v1/health` dice `"storage":"memory"` en Vercel | La cadena de conexión no llega al despliegue: revisa el nombre de la variable (sección 4) y vuelve a desplegar |

</details>

## 4. Configuración

Todo se configura con variables de entorno (12-Factor). La plantilla es [`server/.env.example`](server/.env.example); el `server/.env` real lo ignoran Git y Docker. **Las variables del entorno real tienen prioridad sobre el archivo**, y `ENV_FILE` apunta a otro archivo.

| Variable | Obligatoria | Por defecto | Para qué sirve |
|----------|:-----------:|-------------|----------------|
| `PORT` | **sí** | — | Puerto de escucha. No tiene valor por defecto a propósito: un servicio que adivina su puerto esconde errores |
| `HOST` | no | `127.0.0.1` | Interfaz donde escucha. La imagen del contenedor fija `0.0.0.0` |
| `NODE_ENV` | no | `development` | `development`, `test` o `production` |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn`, `error` o `silent` |
| `CORS_ORIGIN` | no | vacío | Orígenes autorizados, separados por comas. Vacío = solo el mismo origen. `*` se rechaza al arrancar |
| `SERVE_FRONTEND` | no | `true` | Sirve también `public/` (un proceso, un origen) |
| `RATE_LIMIT_MAX` · `RATE_LIMIT_WINDOW_MS` | no | `100` · `60000` | Peticiones permitidas por ventana y cliente |
| `TRUST_PROXY` | no | `false` | `true` o un número de saltos si hay un proxy delante; si no, todos los clientes parecen el proxy |
| `SHUTDOWN_TIMEOUT_MS` | no | `10000` | Tiempo para terminar las peticiones en curso al apagar |
| `ENV_FILE` | no | `server/.env` | Ruta de otro archivo `.env` |
| `PUBLIC_DIR` | no | `public/` | Carpeta del frontend |
| `DATABASE_URL` | no | vacío | Cadena de conexión de PostgreSQL (`postgres://` o `postgresql://`). **Es una contraseña.** Con ella las tareas persisten en PostgreSQL; sin ella, en memoria |

En Vercel el adaptador (`server/src/config/vercel-env.js`) rellena `PORT=0`, `SERVE_FRONTEND=false` y `TRUST_PROXY=true`, y busca la cadena de conexión en `DATABASE_URL` y después en `TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL` y `POSTGRES_URL` (los nombres que crea la integración de Neon).

Un servicio debe fallar pronto y con claridad. Estas son salidas reales; fíjate en que la cadena de conexión nunca se repite:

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

$ PORT=3058 SERVE_FRONTEND=false node server/src/index.js      (primeras líneas del log, un objeto JSON por línea)
{"time":"2026-12-04T14:15:10.840Z","level":"info","msg":"storage_ready","driver":"memory","persistent":false}
{"time":"2026-12-04T14:15:10.887Z","level":"info","msg":"server_started","port":3058,"host":"127.0.0.1","nodeEnv":"development","serveFrontend":false}
```

La visión de quien opera todo esto (sondas, logs, guías de actuación) está en [`docs/operations.md`](docs/operations.md).

## 5. Scripts

Todos los scripts están en el `package.json` de la raíz. Los que más uso son `npm run check` (la puerta de calidad completa) y `npm run server:dev`.

| Comando | Qué hace |
|---------|----------|
| `npm start` | Arranca el servidor: API + frontend en `PORT` |
| `npm run server:dev` | Lo mismo, con recarga automática (`nodemon`, en el workspace `server`) |
| `npm run build` | Compila y minifica Tailwind en `public/css/output.css` (generado, lo ignora Git) |
| `npm run dev` | Recompila el CSS en cada cambio |
| `npm run lint` | ESLint sobre cliente, servidor, tests y herramientas |
| `npm run typecheck` | TypeScript sobre los tipos JSDoc (`strict`, `checkJs`), cliente y servidor |
| `npm test` | Todos los tests: unitarios, integración, servidor, banco de pruebas, documentación, MCP y herramientas (651 tests) |
| `npm run test:unit` · `npm run test:integration` · `npm run test:server` | Solo una capa |
| `npm run test:coverage` | Tests unitarios, de integración y de servidor con la cobertura integrada de Node |
| `npm run test:canary` | Los tests canary contra un despliegue en marcha (`BASE_URL`; por defecto, producción) |
| `npm run quality:mutation` | Pruebas de mutación: fallos deliberados que la suite debe detectar (unas 2 a 3 horas para los 140) |
| `npm run check` | `lint` + `typecheck` + `test` + `build`: lo que ejecuta el CI, en un solo comando |
| `npm run mcp:verify` | Habla con el servidor MCP de archivos del proyecto como lo haría un cliente |
| `npm run ai:dry` · `ai:run` | Muestra / ejecuta los prompts del banco contra la API de OpenAI (`ai:run` necesita `OPENAI_API_KEY`) |
| `npm run ai:score` | Puntúa las soluciones candidatas con los tests del banco (sin conexión) |
| `npm run ai:experiment` · `ai:experiment:dry` | Experimento de ingeniería de prompts (zero-shot, rol, few-shot) |

Salida real de la puerta de calidad:

```text
$ npm run lint
> eslint .                                   (sin salida: 0 problemas)

$ npm run typecheck
> tsc -p tsconfig.json && tsc -p tsconfig.server.json   (sin salida: 0 errores)

$ npm run build
> tailwindcss -c tailwind.config.cjs -i ./src/input.css -o ./public/css/output.css --minify
Rebuilding...
Done in 1304ms.                              (public/css/output.css: 26.596 bytes)

$ npm audit --omit=dev
found 0 vulnerabilities
```

## 6. Arquitectura

```text
 NAVEGADOR                                              SERVIDOR (Express 5)
 index.html ─► main.js ─► app.js (eventos, conexión)    index.js ─► app.js: cadena de middlewares
                 │                                        id de petición → log → cabeceras de seguridad → [CORS]
        ┌────────┴─────────┐                              → salud → límite → sin caché → guarda JSON
        ▼                  ▼                              → analizador de cuerpo (10 KB; 1 MB al importar) → rutas
  state/store.js      ui/view.js                          → 404 → errores
  (asíncrono, en      (solo DOM)                                      │
   serie, estados)                                         rutas ─► controladores ─► servicios ─► repositorios
        │                                                  (asocian) (validan,       (cronómetro,   ├─ memoria
        ▼                                                            HTTP)           repetición,    └─ PostgreSQL
  api/client.js ── fetch ──► /api/v1/tasks …                                         importar)         (Neon)
  domain/ (puro: filtrar, buscar, estado del plazo,        domain/ (puro: fechas, estadísticas)
           utilidades de tablero y calendario)

 dashboard.html ─► dashboard/main.js ─► dashboard.js ─► charts.js (SVG construido con el DOM) ── fetch ──► /api/v1/stats
```

| Capa del cliente | Archivo(s) | Responsabilidad | Se prueba con |
|------------------|------------|-----------------|---------------|
| Dominio | `domain/validation.js`, `domain/tasks.js` | Filtrado, búsqueda, estado del plazo, formato, utilidades del tablero y del calendario, saneado de datos no fiables | Unitarios (objetos congelados prueban que no se muta) |
| Red | `api/client.js` | El único módulo que habla con el servidor; convierte todo fallo en un único `ApiError` | Unitarios (cada escenario de fallo) |
| Estado | `state/store.js` | Única fuente de verdad, **escrituras en serie**, estados de carga/éxito/error | Unitarios |
| Vista | `ui/view.js` | Solo lee y escribe el DOM | Extremo a extremo (jsdom + servidor real) |
| Composición | `app.js`, `main.js` | Eventos delegados, el reloj del cronómetro e importación de archivos | Extremo a extremo |
| Panel | `dashboard/dashboard.js`, `dashboard/charts.js` | Pide y valida el informe, dibuja indicadores y gráficos SVG | Unitarios (gráficos) y extremo a extremo (página) |

| Capa del servidor | Archivo(s) | Responsabilidad | Se prueba con |
|-------------------|------------|-----------------|---------------|
| Rutas | `routes/task.routes.js` | Asocia verbo + URL a un controlador; no sabe nada más | Integración HTTP |
| Controladores | `controllers/task.controller.js` | Extrae datos, **valida en la frontera**, llama al servicio y da forma a la respuesta | Integración HTTP |
| Validadores | `validators/task.validator.js`, `validators/stats.validator.js` | Validación pura y estricta (rechaza campos y parámetros desconocidos) | Unitarios |
| Servicios | `services/task.service.js`, `services/transfer.js` | Lógica de negocio (cronómetro, repetición, importar/exportar); **nunca importa Express** | Unitarios (sin red) |
| Dominio | `domain/dates.js`, `domain/stats.js` | Funciones puras: fechas de calendario e informe de estadísticas | Unitarios |
| Repositorios | `repositories/*.js`, `db/*.js` | El almacén de tareas tras un único contrato asíncrono: en memoria o PostgreSQL (migraciones versionadas e idempotentes) | Unitarios, y los **mismos tests de contrato en ambos** (PGlite ejecuta el SQL real) |
| Middlewares | `middlewares/*` | Id de petición, log, cabeceras de seguridad, límite, guardas, errores | Unitarios y HTTP |
| Configuración | `config/env.js` | 12-Factor: valida el entorno y se niega a arrancar si es inválido | Unitarios |

**Decisiones clave** (cada una tiene su [ADR](docs/adr/README.md))

- **El servidor es la fuente de la verdad.** Eliminé LocalStorage por completo: el cliente solo guarda el estado de la vista (filtros, vista actual, mes mostrado). Las escrituras esperan la confirmación del servidor, van **en serie** y un fallo nunca corrompe lo que se ve en pantalla.
- **Nunca confiar en el cliente.** Todo cuerpo, parámetro de URL y archivo importado se valida en el servidor (tipos, longitudes, campos desconocidos). El cliente también valida, pero solo para responder rápido.
- **Los errores tienen una sola forma** (`{ "error": { "code", "message", "details" } }`). Un 500 es siempre genérico y su traza de pila va solo al log.
- **Inyección de dependencias en todas partes** (repositorio, logger, reloj, generador de ids, `fetch`, documento), así todo es determinista y se prueba sin red. Por eso la suite ejecuta el SQL real en PGlite y nunca simula la base de datos.
- **Un solo origen.** El mismo proceso sirve la API y el frontend, de modo que la CSP estricta no necesita excepciones y CORS queda cerrado por defecto.
- **Funciones puras para todo lo que calcula.** Las estadísticas (`server/src/domain/stats.js`), las fechas, importar/exportar y la geometría de los gráficos reciben datos y devuelven datos, sin reloj ni E/S propios. Es el código más fácil de probar y el más difícil de romper sin querer.
- **Sin librería de gráficos.** Un script de terceros rompería la CSP y un panel de este tamaño no justifica el peso; el SVG se construye a mano y se prueba ([ADR 0011](docs/adr/0011-panel-de-estadisticas-con-svg-propio.md)).
- **Fallar con ruido es mejor que adivinar.** Sin puerto por defecto, sin retroceso silencioso de PostgreSQL a memoria y negarse a arrancar con una configuración inválida.

## 7. Modelo de datos y persistencia

### 7.1 La tarea

| Campo | Tipo | Reglas | Quién lo fija |
|-------|------|--------|---------------|
| `id` | string (UUID) | único | servidor |
| `title` | string | de 1 a 120 caracteres, espacios colapsados | cliente |
| `description` | string | hasta 2000 caracteres, texto plano (nunca HTML) | cliente |
| `status` | `todo` · `in_progress` · `done` | **fuente de la verdad** del progreso | cliente / cronómetro |
| `completed` | boolean | derivado: `status === "done"`. Se mantiene por compatibilidad con la v1; si llega junto a `status` deben coincidir | derivado |
| `priority` | `low` · `medium` · `high` | obligatoria | cliente |
| `startDate` · `dueDate` | `AAAA-MM-DD` o `null` | fechas reales del calendario (`2026-02-30` se rechaza); `dueDate` no puede ser anterior a `startDate`, **tampoco en un `PATCH`** | cliente |
| `labels` | string[] | hasta 10, de 1 a 30 caracteres cada una, sin repetidas (sin distinguir mayúsculas) | cliente |
| `checklist` | `{ id, text, done }[]` | hasta 30 elementos, texto de 1 a 120 caracteres | cliente |
| `assignee` | string o `null` | hasta 60 caracteres | cliente |
| `recurrence` | `daily` · `weekly` · `monthly` o `null` | al completar la tarea nace la siguiente ocurrencia | cliente |
| `createdAt` · `completedAt` | milisegundos desde 1970 | `completedAt` solo existe mientras la tarea está `done` | **servidor** |
| `timeSpentMs` · `timerStartedAt` | entero · ms o `null` | los gestionan los endpoints del cronómetro; completar la tarea detiene el cronómetro | **servidor** |

El cliente nunca puede fijar `id`, `createdAt`, `completedAt`, `timeSpentMs` ni `timerStartedAt`: los campos desconocidos se rechazan, lo que además cierra la asignación masiva. El razonamiento está en el [ADR 0010](docs/adr/0010-modelo-de-tarea-tipo-planner.md).

**Reglas que viven en el servicio** (`server/src/services/task.service.js`), porque necesitan la tarea guardada:

- Arrancar un cronómetro que ya corre, parar uno que no corre o cronometrar una tarea `done` es un **409 `CONFLICT`**.
- Completar una tarea detiene su cronómetro y suma el tramo en curso a `timeSpentMs`.
- Completar una tarea repetitiva inserta la siguiente ocurrencia: fechas desplazadas, sin progreso y con las subtareas desmarcadas. La mensual conserva el día y se ajusta al último día de los meses más cortos (31 de enero + 1 mes = 28 o 29 de febrero).
- Importar asigna ids nuevos, ignora `id`, `completed` y cualquier cronómetro en marcha, y conserva `createdAt`, `completedAt` y `timeSpentMs` para que el histórico importado alimente las estadísticas.

### 7.2 Almacenamiento tras un único contrato

El servicio recibe un **repositorio** inyectado y nunca sabe cuál tiene. Las dos implementaciones cumplen el mismo contrato asíncrono (`findAll`, `findById`, `insert`, `update`, `delete`, `deleteCompleted`, `replaceAll`) y **los mismos tests de contrato se ejecutan contra las dos**.

| Repositorio | Archivo | Cuándo se usa |
|-------------|---------|---------------|
| En memoria | `server/src/repositories/memory.repository.js` | sin `DATABASE_URL`: desarrollo, tests, un contenedor suelto |
| PostgreSQL | `server/src/repositories/postgres.repository.js` | hay `DATABASE_URL` |

`GET /api/v1/health` dice cuál está activo, así que una base de datos ausente nunca pasa en silencio (me ocurrió una vez con la integración de Neon, que antepone un prefijo a sus variables; el campo existe por eso):

```text
$ curl -s https://taskflow-eosin-five.vercel.app/api/v1/health
{"status":"ok","version":"3.1.0","uptimeSeconds":8,"storage":"postgres"}
```

### 7.3 El esquema y sus migraciones

Las migraciones son una lista ordenada en `server/src/db/migrations.js`. Viven en JavaScript y no en archivos `.sql` para viajar dentro del código que empaquetan Vercel y Docker. Las reglas que me impongo: una migración aplicada **nunca se edita** (un cambio de esquema es una migración nueva) y cada sentencia es **idempotente** (`IF NOT EXISTS`), porque dos instancias pueden arrancar a la vez; `server/src/db/migrate.js` además las serializa con `pg_advisory_xact_lock` y registra cada una en `schema_migrations`.

```sql
CREATE TABLE IF NOT EXISTS tasks (
  seq              bigserial PRIMARY KEY,            -- orden de inserción: la más reciente primero sin mantener otra clave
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

Otros puntos que importan:

- **Solo parámetros enlazados.** Cada valor del usuario llega a PostgreSQL como `$1`, `$2`… y ninguno se concatena en el texto SQL; las restricciones `CHECK` son una segunda línea de defensa, no la primera.
- **La cadena de conexión es un secreto.** Se valida al arrancar, pero los errores y los logs nunca la repiten (los tests lo demuestran).
- **El driver** es el HTTP de Neon (`@neondatabase/serverless`): cada consulta es una petición, lo que encaja con las funciones serverless, donde una conexión TCP por instancia agotaría la base de datos. Se importa de forma diferida, así que trabajar en memoria nunca lo carga. El adaptador de Vercel también crea el repositorio de forma perezosa y reintenta tras un fallo en lugar de quedarse roto hasta que se recicle la función.
- **El SQL se prueba de verdad** con PGlite (PostgreSQL compilado a WebAssembly): las restricciones, los tipos y las transacciones son los auténticos, sin red y sin instalar nada. El `replaceAll` de «importar y reemplazar» es una única transacción: todo o nada.

## 8. API REST

Prefijo `/api/v1`. Cuerpos en JSON. Contrato completo: [`docs/api/openapi.json`](docs/api/openapi.json) (OpenAPI 3.1) y una [colección de Postman](docs/api/TaskFlow.postman_collection.json) con 49 peticiones (flujo feliz, endpoints del Planner, filtros de estadísticas y cada error intencionado), cada una con sus comprobaciones. Contexto sobre las herramientas: [`docs/backend-api.md`](docs/backend-api.md).

| Verbo y ruta | Qué hace | Éxito | Errores |
|--------------|----------|-------|---------|
| `GET /tasks` | Lista (la más reciente primero) | 200 | 429 |
| `GET /tasks/:id` | Una tarea | 200 | 404 |
| `POST /tasks` | Crea (**no idempotente**) | **201** + `Location` | 400, 413, 415, 429 |
| `PUT /tasks/:id` | Reemplaza **todo** (idempotente) | 200 | 400, 404, 413, 415 |
| `PATCH /tasks/:id` | Cambia **solo lo enviado** | 200 | 400, 404, 413, 415 |
| `DELETE /tasks/:id` | Elimina | **204** sin cuerpo | 404 |
| `DELETE /tasks?completed=true` | Borra todas las completadas | 204 | 400 sin el parámetro |
| `POST /tasks/:id/timer/start` · `.../stop` | Arranca / para el cronómetro (409 si ya corre, no corre o la tarea está hecha) | 200 | 404, 409 |
| `GET /tasks/export?format=json` o `csv` | Descarga todas las tareas como archivo | 200 | 400 |
| `POST /tasks/import` | Importa JSON o CSV (`mode`: `merge` o `replace`), todo o nada | **201** | 400, 413, 415 |
| `GET /stats` | Informe de estadísticas; filtros `priority`, `label`, `assignee`, `from`, `to` | 200 | 400 |
| `GET /health` · `GET /ready` | Liveness · readiness (503 mientras se apaga) | 200 | — |

Endpoints del Planner (v3.1). Salida real, capturada el 2026-12-04 contra un servidor local (ids y tiempos enmascarados):

```text
$ curl -s http://localhost:3000/api/v1/health
{"status":"ok","version":"3.1.0","uptimeSeconds":<s>,"storage":"memory"}

# POST /tasks con campos de planificación
$ curl -s -X POST .../tasks -H 'Content-Type: application/json' -d '{"title":"Preparar la entrega","priority":"high","dueDate":"2026-12-31","labels":["trabajo"],"assignee":"Ana","checklist":[{"text":"Borrador","done":true},{"text":"Revisión","done":false}]}'
{"id":"<id>","title":"Preparar la entrega","description":"","completed":false,"status":"todo","priority":"high","createdAt":<ms>,"startDate":null,"dueDate":"2026-12-31","completedAt":null,"labels":["trabajo"],"checklist":[{"id":"<id>","text":"Borrador","done":true},{"id":"<id>","text":"Revisión","done":false}],"assignee":"Ana","timeSpentMs":0,"timerStartedAt":null,"recurrence":null}

# Cronómetro: arrancarlo dos veces es un conflicto
$ curl -s -i -X POST .../tasks/<id>/timer/start        # 200, el estado pasa a "in_progress"
$ curl -s -i -X POST .../tasks/<id>/timer/start        # otra vez
HTTP/1.1 409 Conflict
{"error":{"code":"CONFLICT","message":"La operación no es posible en el estado actual de la tarea."}}

# Exportar (el CSV se abre en Excel: UTF-8 con BOM)
$ curl -s -i ".../tasks/export?format=csv"
HTTP/1.1 200 OK
Content-Disposition: attachment; filename="taskflow-2026-12-04.csv"
Content-Type: text/csv; charset=utf-8

title,description,status,priority,startDate,dueDate,labels,assignee,recurrence,checklist,createdAt,completedAt,timeSpentMs
Preparar la entrega,,in_progress,high,,2026-12-31,trabajo,Ana,,[x] Borrador | [ ] Revisión,2026-12-04T<hora>Z,,<ms>

# Importar: un CSV válido y una petición con una fila inválida (no se importa nada)
$ curl -s -i -X POST .../tasks/import -H 'Content-Type: application/json' -d '{"format":"csv","mode":"merge","data":"title,priority,dueDate\r\nPagar la luz,low,2026-12-20\r\n"}'
HTTP/1.1 201 Created
{"imported":1,"mode":"merge"}
$ curl -s -i -X POST .../tasks/import -H 'Content-Type: application/json' -d '{"tasks":[{"title":"Buena"},{"title":""}]}'
HTTP/1.1 400 Bad Request
{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"tasks[1].title","message":"El título no puede estar vacío."}]}}

# Estadísticas con un filtro, y un filtro inválido
$ curl -s ".../stats?label=trabajo"
{"totals":{"total":1,"todo":0,"inProgress":1,"done":0,...},"deadlines":{"evaluated":0,"onTime":0,"late":0,"onTimeRate":null,...},"timeTracking":{"totalMs":<ms>,"tasksTracked":1,...},"filters":{"label":"trabajo"},"facets":{"labels":["trabajo"],"assignees":["Ana"]},...}
$ curl -s -i ".../stats?priority=urgente"
HTTP/1.1 400 Bad Request
{"error":{"code":"VALIDATION_ERROR","message":"Los datos enviados no son válidos.","details":[{"field":"priority","message":"La prioridad debe ser una de: low, medium, high."}]}}
```

La importación admite el formato de exportación de TaskFlow, una lista suelta en `tasks` o CSV (con coma o punto y coma, como lo escribe Excel en español). El `id`, `completed` y el cronómetro en marcha de un archivo se ignoran (se asignan ids nuevos), las celdas que empiezan por `=`, `+`, `-` o `@` se neutralizan al exportar y se restauran al importar, y **cualquier** fila inválida rechaza el archivo entero indicando la fila y el campo (`tasks[3].dueDate`). Los filtros de estadísticas se combinan; el periodo filtra por fecha de creación.

Salida real de los endpoints originales (`bash scripts/api-demo.sh`, capturada el 2026-12-03; ids y tiempos enmascarados). Fíjate en que los fallos son tan informativos como los éxitos:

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

### 8.1 Contrato, errores y límites

El recurso tarea y sus reglas están en la [sección 7.1](#71-la-tarea). Todo lo siguiente está también en el archivo OpenAPI, y un test falla si alguna vez dejan de coincidir.

| HTTP | `error.code` | Cuándo |
|:----:|--------------|--------|
| 400 | `VALIDATION_ERROR` | Un cuerpo, un parámetro de URL o una fila importada no es válido; `details` lista `{ field, message }` (en importaciones: `tasks[3].dueDate`) |
| 400 | `INVALID_JSON` | El cuerpo no es JSON interpretable |
| 400 | `BAD_REQUEST` | Cualquier otro error del cliente que detecta el propio Express (por ejemplo, una URL mal codificada) |
| 404 | `NOT_FOUND` · `ROUTE_NOT_FOUND` | La tarea no existe · la ruta no existe (JSON, nunca una página HTML) |
| 405 | `METHOD_NOT_ALLOWED` | La ruta existe pero no para ese verbo; la cabecera `Allow` lista los válidos |
| 409 | `CONFLICT` | Una transición del cronómetro que no es válida en el estado actual de la tarea |
| 413 | `PAYLOAD_TOO_LARGE` | Cuerpo de más de 10 KB (1 MB en `/tasks/import`) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Un cuerpo que no es `application/json` |
| 429 | `RATE_LIMITED` | Más de `RATE_LIMIT_MAX` peticiones por ventana; `Retry-After` dice cuándo reintentar |
| 500 | `INTERNAL_ERROR` | Fallo inesperado. El mensaje es siempre el mismo texto genérico |

Toda respuesta lleva `X-Request-Id` (que también se escribe en el log), `Cache-Control: no-store`, las cabeceras de seguridad y las `RateLimit-*`. Los cuerpos nunca se registran.

### 8.2 El informe de estadísticas

`GET /api/v1/stats` devuelve un solo objeto; los filtros (`priority`, `label`, `assignee`, `from`, `to`) se combinan, el periodo filtra por fecha de creación y `facets` lista las etiquetas y los responsables de **todas** las tareas, para que un filtro nunca esconda las opciones que permitirían quitarlo. Los porcentajes llevan un decimal y son `null` cuando no hay nada entre lo que dividir (nunca `NaN`).

| Clave | Contenido |
|-------|-----------|
| `totals` | `total`, `todo`, `inProgress`, `done`, `completionRate`, `overdue`, `dueToday`, `dueNext7Days`, `withoutDueDate`, `recurring` |
| `deadlines` | `evaluated`, `onTime`, `late`, `onTimeRate`, `averageDaysLate`, `maxDaysLate`. Una tarea está **a tiempo** si el día UTC de `completedAt` es igual o anterior a `dueDate` |
| `cycleTime` | `samples`, `averageMs`, `medianMs`, `fastestMs`, `slowestMs` (desde la creación hasta la finalización) |
| `timeTracking` | `totalMs` (incluidos los cronómetros en marcha), `tasksTracked`, `averagePerTaskMs`, `runningTimers` |
| `checklist` | `items`, `done`, `progressRate` |
| `byPriority` · `byLabel` · `byAssignee` | `{ name, total, done, timeMs }` por grupo (las 8 primeras en etiquetas y responsables) |
| `weekly` | Las últimas 8 semanas (de lunes a domingo): `weekStart`, `created`, `completed`, `timeMs` |
| `recentlyCompleted` | Las 10 últimas: tiempo de ciclo, tiempo cronometrado, `onTime` y `daysLate` |
| `filters` · `facets` | Lo que se aplicó · lo que se puede elegir |

## 9. Frontend

Módulos ES2022 puros, sin framework y sin empaquetador: lo que el navegador descarga es lo que hay en `public/js`. Lo dejé sin dependencias porque la ingeniería interesante está en las fronteras (estado, red, validación) y un framework las habría escondido.

### 9.1 Módulos

| Módulo | Responsabilidad | Nunca hace |
|--------|-----------------|------------|
| `public/js/main.js` | Punto de entrada de la página de tareas; lee el prefijo de la API de `<meta name="api-base-url">` | ninguna lógica |
| `public/js/app.js` | Cableado: eventos delegados (lista, tablero, calendario, formularios), el reloj del cronómetro, la importación de archivos | tocar la red ni construir DOM |
| `public/js/api/client.js` | **El único módulo que habla con el servidor.** Convierte cada fallo (sin conexión, tiempo agotado, 4xx, 5xx, JSON incorrecto) en un único `ApiError` | fiarse de una respuesta |
| `public/js/state/store.js` | Fuente única de la verdad: tareas, filtros, vista actual, mes del calendario, estados de carga y error. **Las escrituras van en serie** y son pesimistas: el estado cambia solo cuando el servidor confirma | leer o escribir el DOM |
| `public/js/ui/view.js` | Dibuja el estado: filas de la lista, tarjetas del tablero, celdas del calendario, editor, formulario de importación. Todo texto con `textContent` | llamar a la API |
| `public/js/domain/validation.js` | Reglas puras para dar respuesta rápida: título, fechas, etiquetas, subtareas, responsable | sustituir la validación del servidor |
| `public/js/domain/tasks.js` | Funciones puras: filtrado, búsqueda sin tildes, estado del plazo, formato (duraciones, fechas), agrupación del tablero, cuadrícula del mes, saneado de lo que llega de la red | mutar sus argumentos |
| `public/js/dashboard/main.js` | Punto de entrada de la página del panel | ninguna lógica |
| `public/js/dashboard/dashboard.js` | Pide el informe con los filtros elegidos, **comprueba su forma** (`parseReport`), dibuja indicadores y gráficos, ignora respuestas atrasadas | fiarse del informe |
| `public/js/dashboard/charts.js` | Barra segmentada, barras ordenadas, gráfico de líneas con cursor, columnas, vista de tabla y tooltip: construidos con el DOM | depender de una librería |

### 9.2 Vistas

- **Lista.** Cada tarjeta muestra el estado del plazo (vencida, hoy, pronto, más adelante), responsable, repetición, etiquetas filtrables, descripción, subtareas marcables, un selector de estado y un cronómetro que avanza en vivo. El reloj solo corre mientras hay un cronómetro en pantalla: arrancar uno inicia un intervalo y parar el último lo borra.
- **Tablero.** Una columna por estado con contadores. Las tarjetas se mueven con sus botones (accesibles con teclado) o arrastrando. Ambos caminos usan la misma acción del almacén.
- **Calendario.** Una cuadrícula mensual fija de 6 × 7, con el lunes primero, para que no cambie de altura. Cada tarea está en su fecha límite; un día con más de tres tareas muestra «+N más»; las tareas sin fecha límite se cuentan debajo. Al pulsar una tarea se abre su editor.
- Las tres comparten los mismos filtros (estado, prioridad, etiqueta, texto) y los mismos datos, y cambiar de vista nunca pierde nada.

### 9.3 Importar y exportar en la interfaz

Exportar es un enlace directo a la API (atributo `download`), así que el navegador gestiona el archivo. Importar lee en el navegador el archivo elegido, comprueba tipo y tamaño (1 MB), interpreta el JSON, envía el CSV como texto y pide confirmación antes de **reemplazar**. La validación de verdad la hace el servidor, que informa de la fila y el campo del primer error.

### 9.4 El panel de estadísticas

`/dashboard.html` es una página independiente. Los números se calculan en el servidor (`GET /api/v1/stats`), de modo que hay una sola definición de «a tiempo» o «tiempo de ciclo»; el cliente solo dibuja. El razonamiento está en el [ADR 0011](docs/adr/0011-panel-de-estadisticas-con-svg-propio.md).

| Bloque | Qué muestra | Gráfico |
|--------|-------------|---------|
| Cifra principal | **% entregado a tiempo**: tareas completadas con fecha límite que se terminaron en ella o antes | la única cifra grande |
| Indicadores | Total, % completadas, vencidas, que vencen hoy y en 7 días, tiempo medio de ciclo, tiempo cronometrado, retraso medio, tareas sin fecha límite | tarjetas |
| Estado | Por hacer / en curso / hecha | barra segmentada |
| Plazos | A tiempo frente a con retraso, con retraso medio y máximo | barra segmentada con icono y texto |
| Tendencia semanal | Creadas y completadas por semana, últimas 8 semanas | línea con un cursor que se ajusta a la semana más cercana |
| Tiempo trabajado | Tiempo del cronómetro de las tareas completadas cada semana | columnas |
| Tiempo de ciclo | Media, mediana, más rápida, más lenta | tarjetas |
| Prioridad, etiquetas, responsables | Totales y completadas por grupo | barras horizontales ordenadas |
| Subtareas | Marcadas frente a pendientes | barra segmentada |
| Últimas completadas | Tiempo de ciclo, tiempo cronometrado y si se cumplió el plazo | tabla |

Reglas de diseño que apliqué (y probé): un solo eje, nunca dos; el color pertenece a la *entidad* (el mismo estado es del mismo color en todas partes); el verde y el rojo nunca van solos, llevan un icono y una palabra (✓ A tiempo, ▲ Con retraso), porque medí que son difíciles de distinguir con deuteranopía; cuadrícula de línea fina; leyenda siempre que hay dos series; **cada gráfico tiene su «Ver como tabla»**; los tooltips se abren al pasar el ratón y al enfocar con el teclado, y el gráfico de líneas responde también a las flechas; mientras se recarga, el contenido se queda en su sitio, atenuado. La paleta se comprobó con un validador de paletas (separación para daltonismo entre colores contiguos, banda de luminosidad, contraste).

### 9.5 CSS y la CSP

Tailwind 3.4 compila a un solo archivo (`public/css/output.css`, generado, lo ignora Git). La Content-Security-Policy prohíbe los estilos en línea, así que el código nunca escribe un atributo `style`: los anchos y las proporciones se fijan con el CSSOM (`element.style.width = …`), que la política permite. Un test de extremo a extremo comprueba que ninguna de las dos páginas HTML contiene un atributo `style`, un script en línea ni un manejador en línea.

## 10. Mapa del repositorio

Todos los archivos rastreados están listados aquí con la razón por la que existen. Un test (`test/docs/readme-files.test.js`) falla si se añade un archivo al repositorio sin que aparezca en esta sección, así que este mapa no puede quedarse anticuado en silencio. Las entradas que terminan en `/` cubren una carpeta entera cuyos archivos se nombran en la descripción.

```text
taskflow/
├── server/        la API REST (un workspace de npm)
├── public/        el frontend que sirve el servidor: página de tareas + panel
├── api/           adaptador serverless de Vercel
├── src/           entrada de Tailwind
├── test/          TODOS los tests viven aquí
├── tools/         ejecutores de calidad, pruebas de mutación, utilidades del canary, MCP y banco de pruebas
├── scripts/       prueba de humo del contenedor y demostración de la API
├── docs/          ADR, contrato de la API, manual de operación, documentación del curso
├── assets/        capturas usadas en este README
├── .github/       workflows, Dependabot, CODEOWNERS, plantilla de PR
├── .cursor/       reglas del editor y configuración MCP
└── Dockerfile  docker-compose.yml  vercel.json  package.json  …
```

### 10.1 Raíz

| Ruta | Qué es |
|------|--------|
| `package.json` | Manifiesto raíz: todos los scripts, dependencias de desarrollo, el workspace `server`, Node ≥ 20.11 |
| `package-lock.json` | El único lockfile (raíz y workspace). El CI y la imagen usan `npm ci` para que las instalaciones sean reproducibles |
| `README.md` · `README.es.md` | Este manual en inglés y en español, mantenidos equivalentes |
| `CHANGELOG.md` | Historial por versión en formato Keep a Changelog, bilingüe |
| `CONTRIBUTING.md` | Puesta en marcha, flujo de trabajo y las reglas de arquitectura que debe respetar un cambio |
| `SECURITY.md` | Cómo informar de una vulnerabilidad, el diseño de seguridad y los límites aceptados |
| `LICENSE` | MIT |
| `.nvmrc` | Node 20, la versión que el CI toma como base |
| `.editorconfig` · `.gitattributes` | Ajustes del editor · `* text=auto eol=lf`, para que Windows y Linux produzcan archivos idénticos |
| `.gitignore` | Ignora `node_modules`, el CSS generado, todo `.env` real, logs y **todo lo que hay bajo `docs/` salvo las carpetas documentadas**, para que un documento privado suelto no se pueda subir por accidente |
| `.dockerignore` | Deja fuera del contexto de construcción los tests, la documentación, el historial de Git y cualquier secreto |
| `.cursorignore` | Lo mismo para la indexación del editor (`node_modules`, CSS generado, lockfile) |
| `eslint.config.js` | Configuración plana de ESLint 9: reglas estrictas para cliente, servidor y tests; ignora los candidatos del banco y los archivos con fallos plantados, que son evidencia y no código que analizar |
| `tsconfig.json` · `tsconfig.server.json` | Comprobación de tipos de JSDoc (`strict`, `checkJs`): cliente, y servidor con los tipos de Node |
| `tailwind.config.cjs` | Tailwind: patrones de contenido, el color `primary` y la paleta del panel (`viz-*`) |
| `vercel.json` | Compilación en Vercel, la reescritura de `/api/*` y las cabeceras de seguridad (CSP, nosniff…) que el servidor también lee, de modo que hay una sola lista |
| `Dockerfile` · `docker-compose.yml` | Imagen multi-etapa, sin root, con healthcheck · la forma endurecida de ejecutarla (solo lectura, sin capacidades) |
| `src/input.css` | Entrada de Tailwind: capas base, las clases de componente `.field`/`.btn`/`.chip` y las reglas de movimiento reducido |

### 10.2 Servidor (`server/`)

| Ruta | Qué es |
|------|--------|
| `server/package.json` | Manifiesto del workspace: dependencias de ejecución (`express`, `cors`, `dotenv`, `@neondatabase/serverless`) y `nodemon` |
| `server/.env.example` | Plantilla de configuración con comentarios (`DATABASE_URL` vacía). El `.env` real nunca se sube |
| `server/src/index.js` | Entrada del proceso: carga la configuración, crea el repositorio, escucha y gestiona `SIGTERM`/`SIGINT` para un apagado ordenado |
| `server/src/app.js` | `createApp`: la cadena de middlewares, sin puerto, para que la envuelvan los tests y Vercel |
| `server/src/config/env.js` | Configuración 12-Factor: interpreta y valida el entorno, se niega a arrancar si es inválido, nunca repite `DATABASE_URL` |
| `server/src/config/vercel-env.js` | Valores por defecto de Vercel y los nombres admitidos para la cadena de conexión |
| `server/src/routes/task.routes.js` | Asocia verbo + URL con controladores (tareas, cronómetro, exportar, importar, estadísticas); no sabe nada más |
| `server/src/controllers/task.controller.js` | Extrae la entrada, valida en la frontera, llama al servicio y da forma a la respuesta HTTP |
| `server/src/services/task.service.js` | Reglas de negocio: cronómetro, repetición, coherencia del estado, importación. Nunca importa Express |
| `server/src/services/transfer.js` | Importar/exportar puro: JSON y CSV, validación por fila, neutralización de fórmulas en CSV |
| `server/src/validators/task.validator.js` | La tabla de reglas por campo (`FIELD_CHECKS`) compartida por POST, PUT, PATCH y la importación |
| `server/src/validators/stats.validator.js` | Valida los filtros de estadísticas de la URL |
| `server/src/domain/dates.js` | Funciones puras de fechas de calendario en UTC (validación, día ISO, sumar un periodo) |
| `server/src/domain/stats.js` | Estadísticas puras: `computeStats`, `filterForStats`, `buildReport` |
| `server/src/repositories/index.js` | Elige memoria o PostgreSQL según la configuración; el repositorio perezoso para serverless |
| `server/src/repositories/memory.repository.js` | Implementación en memoria del contrato de repositorio |
| `server/src/repositories/postgres.repository.js` | Implementación en PostgreSQL: solo SQL parametrizado |
| `server/src/db/migrations.js` | La lista ordenada e idempotente de migraciones |
| `server/src/db/migrate.js` | Aplica las migraciones bajo un bloqueo asesor y las registra |
| `server/src/db/neon.js` | Adaptador del driver HTTP de Neon a la interfaz mínima `Db` |
| `server/src/middlewares/request-id.js` | Asigna/sanea `X-Request-Id` |
| `server/src/middlewares/request-logger.js` | Una línea de log estructurada por petición, nunca el cuerpo |
| `server/src/middlewares/security-headers.js` | Aplica las cabeceras leídas de `vercel.json` |
| `server/src/middlewares/rate-limit.js` | Limitador por cliente con `RateLimit-*` y `Retry-After` |
| `server/src/middlewares/http-guards.js` | `requireJson`, `noStore`, 404 en JSON para la API y 404 simple para el resto |
| `server/src/middlewares/method-not-allowed.js` | 405 con la cabecera `Allow` |
| `server/src/middlewares/error-handler.js` | La red de seguridad: traduce los fallos conocidos a 4xx y todo lo demás a un 500 genérico |
| `server/src/utils/logger.js` | Logger estructurado en JSON (info/warn/debug a stdout, errores a stderr) |

### 10.3 Frontend (`public/`, `api/`, `src/`)

| Ruta | Qué es |
|------|--------|
| `public/index.html` | La página de tareas: formulario, filtros, vistas, plantillas, importar/exportar |
| `public/dashboard.html` | La página del panel de estadísticas |
| `public/js/main.js` · `public/js/app.js` | Punto de entrada · cableado de eventos, reloj del cronómetro e importación |
| `public/js/api/client.js` | La capa de red (el único módulo que llama al servidor) |
| `public/js/state/store.js` | Estado y escrituras en serie |
| `public/js/ui/view.js` | Dibujo de la lista, el tablero, el calendario y el editor |
| `public/js/domain/validation.js` · `public/js/domain/tasks.js` | Reglas y utilidades puras del cliente |
| `public/js/dashboard/main.js` · `dashboard.js` · `charts.js` | Entrada del panel · datos y maquetación · las primitivas de gráficos |
| `api/index.js` | La función de Vercel: envuelve la app Express, repositorio perezoso, traducción del entorno de Vercel |
| `assets/screenshot.png` | Captura original de la lista de tareas |
| `assets/planner-lista.png` · `assets/planner-tablero.png` · `assets/planner-calendario.png` | Vistas de lista, tablero y calendario |
| `assets/panel-estadisticas.png` · `assets/panel-tendencia.png` | Panel: indicadores y tendencia semanal |

### 10.4 Tests (`test/`)

| Ruta | Qué demuestra |
|------|---------------|
| `test/unit/tasks.test.js` · `validation.test.js` · `planner.test.js` | Dominio del cliente: filtrado, búsqueda, validación, campos Planner, utilidades del tablero y del calendario, operaciones del almacén |
| `test/unit/api-client.test.js` · `store.test.js` | La capa de red (cada modo de fallo) y el almacén asíncrono (escrituras en serie, resincronización) |
| `test/unit/charts.test.js` | Escalas, barras, gráficos de líneas y columnas, tooltip, vista de tabla, formato |
| `test/integration/app.test.js` | El `index.html` real en jsdom contra un servidor real: añadir, validar, completar, filtrar, editar, foco, XSS, sin conexión, dos pestañas |
| `test/integration/planner-ui.test.js` | La interfaz Planner de extremo a extremo: formulario completo, tarjetas, cronómetro, subtareas, etiquetas, importar/exportar, tablero y arrastrar y soltar, calendario |
| `test/integration/dashboard.test.js` | La página del panel de extremo a extremo: datos, filtros, errores, respuestas atrasadas, XSS, forma del informe |
| `test/integration/csp.test.js` | La CSP es la de `vercel.json` y la página la respeta |
| `test/server/harness.mjs` · `test/server/pglite-db.mjs` | Ayudantes: arrancar la app real en un puerto libre · PostgreSQL en WebAssembly para los tests |
| `test/server/api.test.js` | Integración HTTP de cada endpoint y cada error |
| `test/server/config.test.js` · `lifecycle.test.js` | Interpretación de la configuración · ciclo de vida del proceso (puerto ocupado, negarse a arrancar, apagado ordenado) |
| `test/server/validators.test.js` · `dates.test.js` · `stats.test.js` · `transfer.test.js` | Reglas de validación · fechas de calendario · estadísticas y filtros · importar/exportar |
| `test/server/task.service.test.js` · `repository.test.js` · `storage.test.js` · `vercel-adapter.test.js` | Reglas de negocio · el contrato en los dos repositorios · elección de almacenamiento y adaptador de Neon · la función de Vercel |
| `test/server/middlewares.test.js` | Id de petición, logging, límite, cabeceras de seguridad, guardas, manejador de errores |
| `test/server/contract.test.js` | OpenAPI y Postman comprobados contra el servidor real |
| `test/canary/production.test.js` | Comprobaciones de un **despliegue**: página, recursos, grafo de módulos, panel, cabeceras, API (se ejecuta con `npm run test:canary`) |
| `test/docs/readme.test.js` · `docs-links.test.js` · `no-leaks.test.js` · `readme-files.test.js` | Coherencia del README y los manifiestos · cada enlace se resuelve · sin secretos ni rutas personales · todos los archivos están en el mapa de arriba |
| `test/ai/ai-bench.test.js` · `ai-tools.test.js` · `variants.test.js` | El propio banco (¿distingue lo bueno de lo malo?), su cliente de API y el constructor de variantes de prompt |
| `test/ai/specs/` | Las especificaciones ejecutables del banco: `parseQuickAdd.spec.mjs`, `sortTasks.spec.mjs`, `debounce.spec.mjs`, `history.spec.mjs`, más `fake-timers.mjs` y `load.mjs` |
| `test/mcp/config.test.js` · `filesystem.test.js` | La configuración MCP es válida · el servidor de archivos no puede salirse del proyecto |
| `test/tools/canary-lib.test.js` · `test-files.test.js` | Utilidades del canary · el enumerador portable de archivos de test |

### 10.5 Herramientas y scripts

| Ruta | Qué es |
|------|--------|
| `tools/quality/run-tests.mjs` · `test-files.mjs` | Lanzador de tests portable (Node 20 y 22 tratan las carpetas de forma distinta) y su enumerador de archivos |
| `tools/quality/mutation-smoke.mjs` | Pruebas de mutación: 140 mutantes, cada uno aplicado, probado y **siempre restaurado** |
| `tools/canary/lib.mjs` | Utilidades puras del canary: extracción de imports, reintentos, ayudante de expresiones regulares |
| `tools/mcp/client.mjs` · `verify-filesystem.mjs` | Un cliente MCP mínimo por stdio · verifica el servidor MCP del proyecto como un cliente real |
| `tools/ai-compare/openai-client.mjs` · `run-openai.mjs` | Cliente de OpenAI sin dependencias · ejecuta los prompts del banco contra la API |
| `tools/ai-compare/run-experiment.mjs` · `variants.mjs` · `score.mjs` | Experimento de variantes de prompt · construye las variantes · puntuación objetiva de cada candidato |
| `scripts/container-smoke-test.sh` | Arranca la imagen como lo haría un orquestador y comprueba 39 cosas (salida en la sección 12.1) |
| `scripts/api-demo.sh` | Arranca un servidor y muestra cada petición con su respuesta real |

### 10.6 CI, editor y comunidad (`.github/`, `.cursor/`)

| Ruta | Qué es |
|------|--------|
| `.github/workflows/ci.yml` | Verificar (Node 20 y 22), calidad, auditoría, contenedor y una comprobación obligatoria «CI completo» |
| `.github/workflows/canary.yml` | Tras cada despliegue a producción, cada 6 horas y bajo demanda: ejecuta el canary y exige PostgreSQL |
| `.github/workflows/codeql.yml` | Análisis estático de seguridad en cada push y pull request a `main`, y cada semana |
| `.github/workflows/release.yml` | Con una etiqueta `vX.Y.Z`: verifica, prueba de humo, publica la imagen en GHCR con procedencia y SBOM y crea la release |
| `.github/dependabot.yml` | Actualizaciones semanales de dependencias de npm, GitHub Actions y la imagen base |
| `.github/CODEOWNERS` · `.github/pull_request_template.md` | Responsables de revisión · la lista de comprobación con la que empieza cada pull request |
| `.cursor/rules/taskflow.mdc` | Reglas del proyecto para el editor: arquitectura, estilo, convenciones de commit |
| `.cursor/mcp.json` | Registra el servidor MCP de archivos del proyecto para el editor |

### 10.7 Documentación (`docs/`)

| Ruta | Qué es |
|------|--------|
| `docs/operations.md` | El manual de quien opera: configuración, sondas, logs, guías de actuación, la base de datos |
| `docs/backend-api.md` | Qué son Axios, Postman, Sentry y Swagger y cuáles de ellos usa este proyecto |
| `docs/api/openapi.json` | El contrato OpenAPI 3.1, verificado contra el servidor real |
| `docs/api/TaskFlow.postman_collection.json` · `TaskFlow.postman_environment.json` | La colección de Postman (flujo feliz, Planner, errores) y su entorno |
| `docs/adr/README.md` | Índice de los registros de decisiones de arquitectura |
| `docs/adr/0001-arquitectura-por-capas-y-workspace.md` · `0002-express-5-y-modulos-es.md` · `0003-persistencia-en-memoria.md` · `0004-validacion-manual-estricta.md` · `0005-fetch-en-lugar-de-axios.md` · `0006-un-solo-origen.md` · `0007-contrato-de-errores.md` · `0008-contenedor-y-despliegue.md` | Capas y workspace · Express 5 · persistencia en memoria · validación estricta · `fetch` en lugar de Axios · un solo origen · contrato de errores · el contenedor como artefacto |
| `docs/adr/0009-postgresql-en-neon-detras-de-un-repositorio.md` | PostgreSQL detrás de un repositorio |
| `docs/adr/0010-modelo-de-tarea-tipo-planner.md` | El modelo de tarea tipo Planner, el cronómetro, la repetición y la importación |
| `docs/adr/0011-panel-de-estadisticas-con-svg-propio.md` | El panel: estadísticas en el servidor, SVG construido a mano |

### 10.8 Documentación del curso (`docs/ai/`)

La Fase 2 del curso trató de trabajar con asistentes de IA. Esta carpeta es ese trabajo: documentación y evidencias, no parte de la aplicación en ejecución. La sección 18 explica cómo encaja.

| Ruta | Qué es |
|------|--------|
| `docs/ai/README.md` | Índice y estado del trabajo del curso |
| `docs/ai/01-comparativa-asistentes.md` | La comparativa de asistentes: método, cuentas y modelos, banco de pruebas, resultados, límites |
| `docs/ai/02-flujo-cursor.md` | Puesta en marcha y laboratorios prácticos con un editor con IA, con evidencias |
| `docs/ai/03-prompts.md` | Cada prompt del banco, literal |
| `docs/ai/04-refactorizacion-y-mcp.md` | La refactorización por capas, las puertas de calidad y el servidor MCP verificado |
| `docs/ai/05-prompt-engineering.md` | Roles, few-shot y el experimento con y sin IA |
| `docs/ai/06-reflexion.md` | Riesgos y beneficios, cada uno respaldado por un incidente de este proyecto |
| `docs/ai/capturas/` | Capturas de evidencia de los laboratorios del editor (`L1-chat-1.png`, `L1-chat-2.png`, `L2-edicion.png`, `L3-resultado.png`) y su `README.md` |
| `docs/ai/ejercicios/prompts.json` · `variants.json` | Los prompts del banco y las variantes de prompt, como datos |
| `docs/ai/ejercicios/bugs/` | Cuatro módulos con fallos y nueve fallos plantados (`B1-progress.js`, `B2-remove.js`, `B3-storage.js`, `B4-render.js`) y `ground-truth.json` |
| `docs/ai/ejercicios/candidatos/` | Las soluciones candidatas que puntúa el banco. Una carpeta por participante, cada una con `debounce.js`, `history.js`, `parseQuickAdd.js` y `sortTasks.js`: `claude/`, `chatgpt/`, `copilot/`, `chatgpt-zero-shot/`, `chatgpt-rol/`, `chatgpt-few-shot/`, `_control-negativo/`. `manual/` contiene mi `history.js` sin IA y su `README.md` |
| `docs/ai/resultados/claude/` · `docs/ai/resultados/chatgpt/` · `docs/ai/resultados/copilot/` | Las respuestas registradas a los prompts del banco (`B1`–`B4`, `C1`–`C4` y `G1`–`G4` para las tareas de generación de código) |
| `docs/ai/resultados/copilot-labs/` | Evidencia literal de los laboratorios con Copilot: `L1-respuesta.md`, `L2-diff.md`, `L3-informe.md` |
| `docs/ai/resultados/mcp-verificacion.txt` · `rubrica-autor.md` · `score.md` | Salida de `npm run mcp:verify` · mi hoja de puntuación de las rúbricas · la tabla de puntuación objetiva generada |

## 11. Calidad y pruebas

Salida real, capturada el 2026-12-04 con Node v20.11.1 (Windows). Los nombres de los tests están en español.

### 11.1 La puerta de calidad completa

```text
$ npm run lint
> eslint .                                   (no output: 0 problems)

$ npm run typecheck
> tsc -p tsconfig.json && tsc -p tsconfig.server.json   (sin salida: 0 errores)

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

El test omitido es el del apagado con `SIGTERM`: Windows no entrega esa señal a los manejadores de Node, así que aquí se omite y se ejecuta en Linux dentro del CI. El mismo comportamiento se comprueba además dentro del contenedor real (ver 12.1).

### 11.2 Pirámide de tests

| Carpeta | Tests | Qué demuestra |
|---------|------:|---------------|
| `test/unit` | 133 | Dominio del cliente, **capa de red** (cada fallo: sin conexión, tiempo agotado, 4xx, 5xx, JSON incorrecto) y estado (escrituras en serie, estados, resincronización) |
| `test/integration` | 113 | El **`index.html` real** en jsdom hablando con un **servidor Express real por HTTP**: añadir, validar, completar, eliminar, filtrar, buscar, editar, foco del teclado, XSS, carga/error/reintento, sin conexión, dos pestañas |
| `test/server` | 284 | Configuración, validadores, servicios, middlewares, **integración HTTP de cada endpoint y error**, ciclo de vida del proceso (puerto ocupado, negarse a arrancar, apagado ordenado) y el **contrato** con OpenAPI y Postman |
| `test/ai` | 26 | El banco de asistentes de IA, su cliente de API y el constructor de variantes de prompt |
| `test/docs` | 70 | Todos los enlaces de la documentación se resuelven; el repositorio no contiene secretos ni rutas personales |
| `test/mcp` | 11 | El servidor MCP habla el protocolo y **no puede leer ni escribir fuera del proyecto** |
| `test/tools` | 14 | Ejecutor de tests y utilidades del canary |
| `test/canary` | 25 | Comprobaciones de un despliegue: página, recursos, grafo de módulos, panel, cabeceras y **toda la API**, incluidos `/stats`, la exportación y el almacenamiento en uso (se ejecutan aparte, ver 11.6) |

### 11.3 Cobertura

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

La tabla está abreviada a los archivos fuente, sin la columna de líneas no cubiertas. La cobertura es del 99,81 % de las líneas. `server/src/index.js` (la función `main()` y los manejadores de señales) es el único archivo por debajo del 100 % porque esas líneas solo se ejecutan en **procesos hijo**, que los tests sí ejercitan (negarse a arrancar, puerto ocupado, apagado ordenado) pero la herramienta de cobertura no suma. Cerré todos los demás huecos con un test en lugar de dejar un número redondo que mirar.

### 11.4 Pruebas de mutación: ¿los tests detectan de verdad los errores?

Un 100 % de cobertura demuestra que las líneas se ejecutaron, no que los tests notarían un error. `tools/quality/mutation-smoke.mjs` define **140 mutantes** (empezó con 67 y creció con cada funcionalidad: persistencia, importar/exportar, estadísticas, la interfaz Planner y el panel). Introduce fallos deliberados de uno en uno (cliente, capa de red **y servidor**: un 404 que falta, un 200 en vez de 201, un 500 que filtra su mensaje, CORS abierto a `*`...), restaura siempre el código y exige que la suite falle cada vez. Un mutante resultó ser *equivalente* (no puede cambiar el comportamiento) y está documentado en la herramienta en lugar de «matarlo» con un test artificial.

<details>
<summary><code>npm run quality:mutation</code> — salida de la ejecución original de 67 mutantes, 67/67 detectados (pulsa para desplegar)</summary>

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

**Qué se comprobó después de esa ejecución.** Cada lote de mutantes añadido más tarde se ejecutó contra el código final y todos se detectaron: el del servidor (persistencia y Planner), los 12 de la interfaz Planner (tablero, calendario, subtareas, importación) y los 13 del panel y sus filtros. Varios **sobrevivieron** al principio y destaparon tests que faltaban (un periodo de un solo día en el filtro de estadísticas, que el cursor del gráfico se quede con la semana más cercana, y otros); se añadieron los tests y se repitieron los mutantes. **La ejecución completa, el 2026-12-04:** los 140 mutantes contra el código de `main` dieron 138 detectados, 0 supervivientes y 2 obsoletos (apuntaban a código que yo había cambiado después; los obsoletos son lo que puso el CI en rojo). Actualicé esos dos y se detectan. El CI ejecutó después los 140 en la rama de la corrección y **pasó**: 32 minutos en un runner de GitHub y unas 2 a 3 horas en mi equipo. `npm run quality:mutation` lo reproduce, y una comprobación estática rápida lista cualquier mutante obsoleto sin ejecutar la suite.

</details>

### 11.5 Tests de contrato: la documentación no puede mentir

`test/server/contract.test.js` comprueba el archivo OpenAPI y la colección de Postman contra el **servidor real**: las rutas documentadas son exactamente las implementadas; para cada operación y código de estado el servidor responde con ese estado y un cuerpo que **cumple el esquema**; los códigos de error del contrato son los que el servidor envía (y al revés); y la **colección de Postman entera se ejecuta en orden** contra el servidor. Si alguien cambia un código de estado sin actualizar la documentación, `npm test` falla.

### 11.6 Tests canary: ¿está sano el despliegue?

Un canary comprueba el **despliegue**, no el código. Se ejecuta tras cada despliegue de producción, cada 6 horas y bajo demanda ([`canary.yml`](.github/workflows/canary.yml)). Ahora también ejercita la **API** con peticiones de solo lectura o que el servidor debe rechazar (nunca escribe datos). Salida real contra el despliegue de producción (un `npm start` local da 24 correctas y 1 omitida: la comprobación de HTTPS no aplica a `http://localhost`):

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

### 11.7 Integración continua

Ver la [sección 12](#12-devops-contenedor-y-pipeline): lint, tipos, tests en **Node 20 y 22**, cobertura, mutación, auditoría de dependencias, construcción del contenedor y prueba de humo.

## 12. DevOps: contenedor y pipeline

### 12.1 El contenedor

El `Dockerfile` es multi-etapa y la imagen final es un Alpine pelado con **solo el binario de `node`** (npm y yarn no existen en ella; borrarlos en una capa posterior no reduciría la imagen). Se construyó y probó de verdad, no solo se escribió:

| Propiedad | Cómo |
|-----------|------|
| Pequeña y limpia | Etapas `deps` (solo producción), `build` (Tailwind) y `runtime`; sin tests, herramientas ni gestores de paquetes |
| **Sin root** | Se ejecuta como uid 1000 |
| Endurecida con `docker-compose.yml` | Sistema de archivos de solo lectura, todas las capacidades de Linux eliminadas, `no-new-privileges`, máximo de 256 MB y 100 procesos |
| Sana | `HEALTHCHECK` sobre `/api/v1/health`; `/ready` pasa a 503 al apagarse |
| **Parada ordenada** | `STOPSIGNAL SIGTERM` y `CMD ["node", …]` (no `npm start`, que no reenvía las señales) |
| Reproducible | Un único lockfile, `npm ci`, etiquetas de la imagen base fijadas y mantenidas por Dependabot |
| Con lint | `hadolint` (Dockerfile), `shellcheck` (scripts) y `actionlint` (workflows) pasan sin avisos |

`bash scripts/container-smoke-test.sh <imagen>` arranca la imagen como lo haría un orquestador y la comprueba. Salida (capturada el 2026-12-04, Docker 29 sobre Debian/WSL2, imagen construida con el código de este repositorio):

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

### 12.2 El pipeline

| Trabajo (`ci.yml`) | Qué hace |
|--------------------|----------|
| **Verificar** (Node 20 y 22) | `npm ci`, lint, tipos, todos los tests, build de Tailwind |
| **Calidad** | Cobertura y la prueba de mutación completa: los 140 mutantes, unos 30 minutos en un runner (`timeout-minutes: 60`) |
| **Auditoría** | `npm audit --omit=dev --audit-level=high` **bloquea** el pipeline; la auditoría de desarrollo es informativa |
| **Contenedor** | Construye la imagen y ejecuta la prueba de humo anterior |
| **CI completo** | Una comprobación obligatoria que se pone en rojo si otro trabajo falló o se canceló |
| **Canary** (`canary.yml`) | Tras cada despliegue a producción, cada 6 horas y bajo demanda: 25 comprobaciones sobre el sitio en vivo, que exigen `"storage":"postgres"` en producción |
| **CodeQL** (`codeql.yml`) | Análisis estático de seguridad, también semanal |
| **Dependabot** | Pull requests semanales para npm, GitHub Actions y la imagen base |
| **Release** (`release.yml`) | Con una etiqueta `vX.Y.Z`: verifica, comprueba que la etiqueta coincide con `package.json`, prueba el contenedor, publica la imagen en GHCR **con procedencia y SBOM** y crea la release a partir del CHANGELOG |

### 12.3 Operarlo

Todo lo que necesita quien opera el sistema está en [`docs/operations.md`](docs/operations.md): tabla de configuración, sondas de salud, cómo leer los logs estructurados, una guía para los fallos que de verdad se encontrarán (500, puerto ocupado, 429, CORS, «mis tareas desaparecieron») y una lista honesta de lo que aún falta para una producción real.

## 13. Seguridad

| Medida | Evidencia |
|--------|-----------|
| **No confiar nunca en el cliente**: validación estricta en el servidor (tipos, límite de 120 caracteres, campos desconocidos rechazados, contaminación de prototipo ignorada) | `validators.test.js`, `api.test.js`; los mutantes «acepta campos desconocidos» y «título vacío aceptado» se detectan |
| El texto del usuario **y los mensajes de error del servidor** se escriben con `textContent`, nunca como HTML | Los tests de extremo a extremo inyectan `<img onerror>` por el formulario, por la API y en las respuestas de error; nada se ejecuta. Ambos mutantes de XSS se detectan |
| **CSP estricta**: `script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'`… aplicada por el servidor a todas las respuestas | `csp.test.js`, el canary y la prueba de humo del contenedor. Un navegador real la aplicó en la versión anterior |
| **Los errores nunca filtran detalles internos**: un 500 es un mensaje fijo y genérico; la traza va solo al log | Los tests inyectan un error con una contraseña de base de datos falsa y comprueban que nunca llega a la respuesta |
| CORS **cerrado por defecto**; los orígenes se listan uno a uno y `*` se rechaza al arrancar | `config.test.js`, `api.test.js`, canary |
| Límite de peticiones (429 + `Retry-After`), cuerpo de 10 KB como máximo, `Content-Type` obligatorio, *path traversal* bloqueado | `api.test.js`; los mutantes correspondientes se detectan |
| Los cuerpos de las peticiones **nunca se registran**; los identificadores de petición del cliente se sanean | `api.test.js` |
| Configuración solo desde el entorno; el servidor **se niega a arrancar** si es inválida; `.env` lo ignoran Git y Docker | `config.test.js`, `lifecycle.test.js`, prueba de humo |
| Contenedor sin root, de solo lectura y sin capacidades | Prueba de humo y `docker compose` |
| Dependencias: 4 en ejecución, **0 vulnerabilidades**; el CI bloquea con severidad alta; CodeQL; Dependabot | `npm audit --omit=dev`. Ver [SECURITY.md](SECURITY.md) para los hallazgos moderados de herramientas de desarrollo aceptados hasta un Node más reciente |
| **Importar es entrada no fiable**: cada fila pasa por las mismas reglas por campo que la API, todo o nada, 500 tareas y 1 MB como máximo; los ids, `completed` y los cronómetros de un archivo se ignoran; las celdas CSV que empiezan por `=`, `+`, `-` o `@` se neutralizan al exportar (inyección de fórmulas) | `transfer.test.js`, `api.test.js`; los mutantes correspondientes se detectan |
| **Inyección SQL**: cada valor llega a PostgreSQL como parámetro enlazado, nunca concatenado; restricciones `CHECK` como segunda defensa; la cadena de conexión nunca se repite en errores ni logs | `repository.test.js` (SQL real en PGlite), `storage.test.js` |
| El panel escribe cada valor del informe con `textContent` y comprueba la forma del informe antes de dibujarlo | `dashboard.test.js` inyecta `<img onerror>` por títulos, etiquetas y responsables |
| Sin secretos ni rutas personales en el repositorio | `test/docs/no-leaks.test.js` escanea cada archivo de texto en cada ejecución |

## 14. Accesibilidad

- Toda la interfaz se usa con el teclado; anillos `:focus-visible` visibles.
- Enlace «Saltar al contenido principal»; regiones semánticas (`header`, `main`, `aside`, `nav`, `search`).
- Cada control tiene nombre programático: `label for`, etiquetas que envuelven en el editor y `aria-label` por tarea (`Completar: …`, `Editar: …`, `Eliminar: …`).
- `aria-live="polite"` en las estadísticas, el contador de resultados y el estado de carga; `role="alert"` en los errores del formulario y de red.
- `aria-busy` en la lista mientras carga o guarda; `aria-pressed` en los botones de filtro.
- **El foco se gestiona** tras redibujar la lista (completar, eliminar, editar, guardar, cancelar, limpiar filtros), cubierto por tests de extremo a extremo y de mutación.
- `prefers-reduced-motion` desactiva las animaciones, incluida la ruedecita de carga.
- **Tablero y calendario:** cada tarjeta tiene botones para moverla, así que arrastrar nunca es la única vía; una celda del calendario lleva un `aria-label` con su fecha y el número de tareas; sus tareas son botones que abren el editor.
- **Panel:** cada gráfico tiene una **vista de tabla** y un nombre accesible; los tooltips se abren al enfocar con el teclado y el gráfico de líneas responde a las flechas; los estados nunca dependen solo del color (✓ / ▲ más texto); el texto de «última actualización» es una región viva.
- `<input type="date">` nativo para las fechas y `<details>` para la lista de subtareas y las opciones extra: comportamiento del navegador que no tuve que reimplementar ni probar.

## 15. Despliegue

| Opción | Estado | Notas |
|--------|--------|-------|
| **Contenedor** (`docker compose up --build`, o la imagen publicada en GHCR por el workflow de release) | **Artefacto principal**, verificado aquí | API y frontend en un proceso y un origen. Necesita un host de contenedores |
| **Vercel + Neon** | El frontend es estático y la API se ejecuta como función con `api/index.js`, guardando las tareas en **PostgreSQL de Neon** | **Funciona con persistencia** cuando hay cadena de conexión (la integración de Neon crea `TASKFLOW_DATABASE_URL`; `DATABASE_URL` también sirve). Sin ella usa memoria, que en serverless **sí** pierde datos: comprueba `GET /api/v1/health` → `"storage":"postgres"` (ADR 0009 y 0008) |

Por qué importa la elección: el servidor es un proceso de larga duración con estado en memoria. Un alojamiento estático no puede ejecutarlo, así que un frontend desplegado allí solo mostraría el estado de error «no se pudo conectar». Ver el [ADR 0008](docs/adr/0008-contenedor-y-despliegue.md).

### 15.1 Vercel y Neon, paso a paso

1. Importa el repositorio en Vercel (**Add New → Project**). `vercel.json` ya define el comando de compilación, la carpeta de salida y la reescritura de `/api/*`.
2. En el proyecto, **Storage → Create → Neon** (Marketplace). La integración añade la cadena de conexión como variables de entorno, con el nombre del proyecto como prefijo (por ejemplo `TASKFLOW_DATABASE_URL`), para Production y Preview. El adaptador acepta `DATABASE_URL`, `TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL` y `POSTGRES_URL`.
3. Vuelve a desplegar: las variables se leen al construir el despliegue.
4. Compruébalo: `curl -s https://<tu-despliegue>/api/v1/health` debe responder `"storage":"postgres"`. La primera petición que necesita la base de datos crea las tablas.
5. Los despliegues de vista previa están protegidos por Vercel Authentication por defecto; solo producción es pública. Para enseñar un cambio a alguien, fusiónalo y deja que producción se despliegue.

`.github/workflows/canary.yml` se ejecuta tras cada despliegue a producción y **falla si `/health` dice `memory`**, de modo que una base de datos que deja de llegar al despliegue se detecta en minutos en lugar de descubrirse como datos perdidos.

### 15.2 Contenedor

```bash
docker compose up --build                       # http://localhost:3000, sistema de archivos de solo lectura, sin capacidades
docker run --rm -p 3000:3000 -e DATABASE_URL="…" taskflow:local     # con PostgreSQL
```

La imagen solo contiene el binario de `node` y las dependencias de producción; el workflow de release la publica en GHCR con procedencia y SBOM en cada etiqueta de versión.

## 16. Flujo de Git y versiones

Una rama `feature/*` por paso, fusionada en `main` con `--no-ff`, cada etapa etiquetada. Los mensajes de commit siguen [Conventional Commits](https://www.conventionalcommits.org/). El CI se ejecuta en `main`, en cada rama `feature/**` y `release/**` y en las pull requests, así que un cambio se valida **antes** de llegar a `main`; aprendí a fiarme de eso cuando un mutante que no había actualizado puso el CI en rojo en `main` y solo lo vi después.

| Etiqueta | Contenido |
|----------|-----------|
| `v0.1-setup` … `v1.0.0` | Fase 1: HTML, CSS (puro y luego Tailwind), JavaScript, accesibilidad, despliegue |
| `v2.0-ai-01` … `v2.0.0` | Fase 2: desarrollo asistido por IA, refactorización por capas, puertas de calidad, MCP, cabeceras de seguridad |
| `v3.0.0` | Fase 3: API REST, capa de red en el cliente, contenedor, CI/CD, contrato y documentación de operación |
| `v3.1.0` | Fase 3, ampliada: tareas tipo Planner, cronómetro, lista / tablero / calendario, importar y exportar, panel de estadísticas, PostgreSQL |

```bash
git checkout v1.0.0              # ver el proyecto tal como quedó tras la fase 1
git checkout main                # volver
git log --oneline --graph --all  # ver ramas y fusiones
```

Consulta el [CHANGELOG](CHANGELOG.md).

## 17. Índice de documentación

| Documento | Léelo cuando quieras… |
|-----------|----------------------|
| [`README.md`](README.md) · [`README.es.md`](README.es.md) | entender todo el repositorio (este archivo) |
| [`docs/operations.md`](docs/operations.md) | ejecutarlo, configurarlo, leer sus logs o arreglarlo a las tres de la madrugada |
| [`docs/api/openapi.json`](docs/api/openapi.json) | ver el contrato exacto de la API (OpenAPI 3.1) o generar un cliente a partir de él |
| [`docs/api/TaskFlow.postman_collection.json`](docs/api/TaskFlow.postman_collection.json) · [`TaskFlow.postman_environment.json`](docs/api/TaskFlow.postman_environment.json) | probar la API con Postman: flujo feliz, endpoints del Planner y errores intencionados, cada uno con sus comprobaciones |
| [`docs/adr/`](docs/adr/README.md) | saber **por qué** se tomó una decisión: once registros con contexto, alternativas y consecuencias |
| [`docs/backend-api.md`](docs/backend-api.md) | ver qué son Axios, Postman, Sentry y Swagger, y cuáles usa realmente este proyecto |
| [`CHANGELOG.md`](CHANGELOG.md) | ver qué cambió en cada versión |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | cambiar el código sin romper las reglas de arquitectura |
| [`SECURITY.md`](SECURITY.md) | informar de una vulnerabilidad o revisar el diseño de seguridad |
| [`docs/ai/`](docs/ai/README.md) | leer el trabajo de la Fase 2: comparativa de asistentes, banco de pruebas, laboratorios, reflexión |

La API está documentada de tres maneras a propósito, y un test (`test/server/contract.test.js`) falla si alguna deja de coincidir con el servidor: el archivo OpenAPI, la colección de Postman y las transcripciones de salida real de la [sección 8](#8-api-rest).

## 18. Contexto: el curso y el trabajo con IA

Este repositorio es trabajo de curso acumulativo y el historial forma parte de él:

| Fase | Qué construí | Dónde está |
|------|--------------|------------|
| 1 | El gestor de tareas estático: HTML, CSS (puro y luego Tailwind), JavaScript, accesibilidad, primer despliegue | etiquetas `v0.1-setup` … `v1.0.0` |
| 2 | Trabajo con asistentes de IA, la refactorización en capas, puertas de calidad (tests, tipos, mutación, canary), MCP, cabeceras de seguridad | etiquetas `v2.0-ai-01` … `v2.0.0` y [`docs/ai/`](docs/ai/README.md) |
| 3 | Este backend: API REST, capa de red, contenedor, CI/CD, contrato y documentación de operación | `v3.0.0` |
| 3, ampliada | Tareas tipo Planner, cronómetro, tres vistas, importar/exportar, panel de estadísticas, PostgreSQL | `v3.1.0` |

En la Fase 2 comparé asistentes de IA con un banco de pruebas que se puede reproducir, y además resolví yo mismo un problema, sin ayuda, para tener una línea base (12 de 13 tests en 25 minutos; el fallo fue `options.limit || 50`, que convierte `0` en `50`). Todo está en **[`docs/ai/`](docs/ai/README.md)**:

| Documento | Contenido |
|-----------|-----------|
| [01 Comparativa de asistentes](docs/ai/01-comparativa-asistentes.md) | Un banco reproducible con puntuación objetiva (funciones generadas ejecutadas contra tests; 9 fallos plantados; un control negativo) y las preguntas de conceptos puntuadas con rúbrica |
| [02 Flujo con Cursor](docs/ai/02-flujo-cursor.md) | Puesta en marcha, reglas del proyecto, laboratorios prácticos con criterios de aceptación y evidencias registradas |
| [03 Catálogo de prompts](docs/ai/03-prompts.md) | Cada prompt, literal |
| [04 Refactorización y MCP](docs/ai/04-refactorizacion-y-mcp.md) | La refactorización por capas, las puertas de calidad y un servidor MCP verificado |
| [05 Ingeniería de prompts](docs/ai/05-prompt-engineering.md) | Roles, few-shot y el experimento con y sin IA |
| [06 Reflexión](docs/ai/06-reflexion.md) | Riesgos y beneficios, cada uno respaldado por un incidente de este proyecto |

> **Una nota sobre el rigor.** Todo resultado de esos documentos procede de una ejecución documentada. Lo que no pude medir (por ejemplo, la versión exacta del modelo detrás de una ventana de chat) figura como no registrado y no se inventa ninguna cifra. Los archivos `tools/ai-compare/*` y `npm run ai:score` reproducen sin conexión la parte objetiva.

Nada de eso hace falta para ejecutar o desplegar TaskFlow: es documentación y evidencia, y por eso está en `docs/ai/` y no en la aplicación.

## 19. Limitaciones conocidas y hoja de ruta

**Limitaciones**

- **Sin `DATABASE_URL`, los datos viven en la memoria del servidor** y se pierden al reiniciar; con ella, las tareas persisten en PostgreSQL (ADR 0009).
- **Una única lista de tareas compartida:** no hay usuarios, así que cualquiera que alcance la API ve y cambia las mismas tareas.
- **Todavía no hay autenticación ni autorización:** cualquiera que alcance la API puede cambiar todas las tareas. No la expongas a internet tal cual.
- El servidor habla HTTP; se espera que TLS lo termine un proxy o la plataforma.
- La colección de Postman se verifica con el ejecutor del test de contrato; no se ha ejecutado con el Runner de Postman ni con Newman en este entorno.
- Verificado en Chrome y en jsdom; el diseño adaptable no está cubierto por tests visuales automáticos.
- Los filtros y la búsqueda no se persisten (a propósito).
- **Zonas horarias:** las estadísticas comparan fechas en UTC (una tarea completada justo después de medianoche, hora local, puede contar para el día UTC siguiente), mientras que la interfaz usa el calendario local del usuario.
- El cronómetro en vivo usa el instante de inicio del **servidor**; un reloj mal ajustado en el dispositivo solo desvía el número que se ve mientras corre.
- El calendario muestra cada tarea solo en su fecha límite (sin rangos de inicio a fin), y arrastrar tarjetas necesita un puntero (los botones dan la misma función con teclado).
- El panel se comprobó en Chrome de escritorio con datos de ejemplo; su diseño en móvil usa clases adaptables pero no se ha verificado visualmente.

**Hoja de ruta:** autenticación y datos por usuario · métricas y seguimiento de errores (Sentry) · limitador de peticiones compartido · tests de extremo a extremo en un navegador real (Playwright) · modo oscuro · i18n.

## 20. Contribuir, seguridad y licencia

- [CONTRIBUTING.md](CONTRIBUTING.md) — puesta en marcha, flujo de trabajo, reglas de arquitectura.
- [SECURITY.md](SECURITY.md) — cómo informar de una vulnerabilidad y el diseño de seguridad.
- [`docs/adr`](docs/adr/README.md) — las razones de cada decisión de arquitectura.
- [Licencia MIT](LICENSE) © 2026 Unopunto80Jogan.
