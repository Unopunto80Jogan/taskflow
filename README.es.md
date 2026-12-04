<div align="center">

# TaskFlow

**Un gestor de tareas con API REST (Node.js + Express 5) y un frontend sin frameworks — arquitectura por capas, PostgreSQL, 642 tests, CSP estricta, contenedor endurecido y un pipeline CI/CD completo.**

[![CI](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/ci.yml)
[![Canary](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml/badge.svg)](https://github.com/Unopunto80Jogan/taskflow/actions/workflows/canary.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-339933.svg)](.nvmrc)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-4-brightgreen.svg)](server/package.json)

[English](README.md) · **Español**

### [🚀 Demo en vivo](https://taskflow-eosin-five.vercel.app/)

<img src="assets/screenshot.png" alt="TaskFlow mostrando cinco tareas, el cuadro de búsqueda, el filtro de prioridad y el panel de estadísticas" width="760">

</div>

---

## Índice

1. [Funcionalidades](#1-funcionalidades)
2. [Tecnologías](#2-tecnologías)
3. [Puesta en marcha](#3-puesta-en-marcha)
4. [Scripts](#4-scripts)
5. [Arquitectura](#5-arquitectura)
6. [API REST](#6-api-rest)
7. [Estructura del proyecto](#7-estructura-del-proyecto)
8. [Calidad y pruebas](#8-calidad-y-pruebas)
9. [DevOps: contenedor y pipeline](#9-devops-contenedor-y-pipeline)
10. [Seguridad](#10-seguridad)
11. [Accesibilidad](#11-accesibilidad)
12. [Despliegue](#12-despliegue)
13. [Flujo de Git y versiones](#13-flujo-de-git-y-versiones)
14. [Desarrollo asistido por IA](#14-desarrollo-asistido-por-ia)
15. [Limitaciones conocidas y hoja de ruta](#15-limitaciones-conocidas-y-hoja-de-ruta)
16. [Contribuir, seguridad y licencia](#16-contribuir-seguridad-y-licencia)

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
| **Filtros** | Por estado (todas / pendientes / completadas) **y** por prioridad; se combinan |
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

> El servidor sirve también el frontend (mismo origen, no hace falta CORS). **No** abras `public/index.html` con doble clic: la página necesita la API y los módulos ES no se cargan con `file://`.

<details>
<summary>Solución de problemas</summary>

| Síntoma | Causa y solución |
|---------|------------------|
| `No se pudo iniciar el servidor: El puerto no está definido` | Falta `PORT`. Copia `server/.env.example` a `server/.env` (ver [`docs/operations.md`](docs/operations.md)) |
| `El puerto 3000 ya está en uso` | Otro proceso ocupa el puerto. Cambia `PORT` o páralo (`netstat -ano \| findstr :3000` en Windows) |
| La página no tiene estilos | `public/css/output.css` se genera. Ejecuta `npm run build` |
| La página dice *No se pudo conectar con el servidor* | El servidor no está en marcha o la página no la sirve él. Arráncalo con `npm start` |
| Las tareas «desaparecieron» | Es lo esperado: los datos viven en la memoria del servidor y se pierden al reiniciar (ADR 0003) |

</details>

## 4. Scripts

| Comando | Qué hace |
|---------|----------|
| `npm start` | Arranca el servidor (API + frontend) |
| `npm run server:dev` | Lo mismo, con recarga automática (nodemon) |
| `npm run build` | Compila y minifica Tailwind en `public/css/output.css` |
| `npm run dev` | Recompila el CSS en cada cambio |
| `npm run lint` | ESLint sobre cliente, servidor y tests |
| `npm run typecheck` | TypeScript sobre los tipos JSDoc (`strict`) |
| `npm test` | Todos los tests (642) |
| `npm run test:unit` · `npm run test:integration` · `npm run test:server` | Solo una capa |
| `npm run test:coverage` | Cobertura de cliente y servidor |
| `npm run quality:mutation` | Prueba de mutación: rompe el código de 67 formas y exige que los tests fallen |
| `npm run test:canary` | Comprobaciones de salud contra un despliegue (`BASE_URL=... ` para cambiar el destino) |
| `npm run check` | **lint + tipos + tests + build** (lo que ejecuta el CI) |
| `npm run mcp:verify` | Verifica el servidor MCP de archivos |

## 5. Arquitectura

```text
 NAVEGADOR                                            SERVIDOR (Express 5)
 main.js ─► app.js (eventos, conexión)                index.js ─► app.js: cadena de middlewares
              │                                          id de petición → log → cabeceras de seguridad → [CORS]
     ┌────────┴─────────┐                                → salud → límite de peticiones → sin caché → guarda JSON
     ▼                  ▼                                → lector de cuerpo (10 KB) → rutas → 404 → errores
 state/store.js     ui/view.js                                       │
 (asíncrono, escr.  (solo DOM)                              rutas ─► controladores ─► servicios
  en serie, estados)                                        (mapean)  (validan,        (lógica de
     │                                                                 HTTP)            negocio pura)
     ▼
 api/client.js ── fetch ──► /api/v1/tasks
 domain/ (puro: filtrar, buscar, estadísticas, saneado)
```

| Capa del cliente | Archivo(s) | Responsabilidad | Se prueba con |
|------------------|------------|-----------------|---------------|
| Dominio | `domain/validation.js`, `domain/tasks.js` | Lecturas: filtrado, búsqueda, estadísticas, saneado de datos no fiables | Unitarios (objetos congelados prueban que no se muta) |
| Red | `api/client.js` | El único módulo que habla con el servidor; convierte todo fallo en un único `ApiError` | Unitarios (cada escenario de fallo) |
| Estado | `state/store.js` | Única fuente de verdad, **escrituras en serie**, estados de carga/éxito/error | Unitarios |
| Vista | `ui/view.js` | Solo lee y escribe el DOM | Extremo a extremo (jsdom + servidor real) |
| Composición | `app.js`, `main.js` | Eventos delegados y conexión | Extremo a extremo |

| Capa del servidor | Archivo(s) | Responsabilidad | Se prueba con |
|-------------------|------------|-----------------|---------------|
| Rutas | `routes/task.routes.js` | Asocia verbo + URL a un controlador; no sabe nada más | Integración HTTP |
| Controladores | `controllers/task.controller.js` | Extrae datos, **valida en la frontera**, llama al servicio y da forma a la respuesta | Integración HTTP |
| Validadores | `validators/task.validator.js` | Validación pura y estricta (rechaza campos desconocidos) | Unitarios |
| Servicios | `services/task.service.js`, `services/transfer.js` | Lógica de negocio (cronómetro, repetición, importar/exportar); **nunca importa Express** | Unitarios (sin red) |
| Dominio | `domain/dates.js`, `domain/stats.js` | Funciones puras: fechas de calendario e informe de estadísticas | Unitarios |
| Repositorios | `repositories/*.js`, `db/*.js` | El almacén de tareas tras un único contrato asíncrono: en memoria o PostgreSQL (migraciones versionadas e idempotentes) | Unitarios, y los **mismos tests de contrato en ambos** (PGlite ejecuta el SQL real) |
| Middlewares | `middlewares/*` | Id de petición, log, cabeceras de seguridad, límite, guardas, errores | Unitarios y HTTP |
| Configuración | `config/env.js` | 12-Factor: valida el entorno y se niega a arrancar si es inválido | Unitarios |

**Decisiones clave** (cada una tiene su [ADR](docs/adr/README.md))

- **El servidor es la fuente de la verdad.** El cliente solo guarda el estado de la vista (filtros). Las escrituras esperan la confirmación del servidor, van **en serie**, y un fallo nunca corrompe lo que hay en pantalla.
- **No confiar nunca en el cliente:** cada cuerpo se valida en el servidor (tipos, longitud, campos desconocidos). El cliente también valida, pero solo para responder rápido.
- **Los errores tienen una sola forma** (`{ "error": { "code", "message", "details" } }`); un 500 es siempre genérico y su traza va solo al log.
- **Inyección de dependencias en todas partes** (servicio, logger, reloj, ids, `fetch`, documento): todo es determinista y se prueba sin red.
- **Un solo origen:** el mismo proceso sirve la API y el frontend, así que la CSP estricta no cambia y CORS sigue cerrado por defecto.

## 6. API REST

Prefijo `/api/v1`. Cuerpos en JSON. Contrato completo: [`docs/api/openapi.json`](docs/api/openapi.json) (OpenAPI 3.1) y una [colección de Postman](docs/api/TaskFlow.postman_collection.json) con el flujo feliz y todos los escenarios de error intencionado. Contexto sobre las herramientas: [`docs/backend-api.md`](docs/backend-api.md).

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

## 7. Estructura del proyecto

```text
taskflow/
├── server/                       # La API REST (un workspace de npm)
│   ├── src/
│   │   ├── index.js              # punto de entrada: configuración, escucha, apagado ordenado
│   │   ├── app.js                # la cadena de middlewares (createApp, sin puerto)
│   │   ├── config/env.js         # 12-Factor: entorno validado
│   │   ├── routes/ controllers/ services/ validators/
│   │   ├── middlewares/          # id de petición, logger, límite, cabeceras de seguridad, errores, guardas
│   │   └── utils/logger.js       # logger estructurado en JSON
│   ├── .env.example              # plantilla de configuración (el .env real lo ignora Git)
│   └── package.json
├── public/                       # El frontend (lo que sirve el contenedor)
│   ├── index.html  css/output.css (generado)
│   └── js/  main.js  app.js  api/client.js  domain/  state/store.js  ui/view.js
├── api/index.js                  # adaptador opcional para funciones de Vercel (demo)
├── src/input.css                 # Entrada de Tailwind
├── test/                         # TODOS los tests viven aquí
│   ├── unit/  integration/       #   lógica del cliente, red, estado; interfaz de extremo a extremo (jsdom + servidor real)
│   ├── server/                   #   servidor: unitarios, integración HTTP, ciclo de vida, contrato (OpenAPI, Postman)
│   ├── ai/  docs/  mcp/  tools/  #   banco de IA, enlaces de docs + escáner de fugas, MCP, herramientas
│   └── canary/                   #   comprobaciones contra un despliegue en marcha
├── tools/                        # ai-compare, canary, mcp, quality (ejecutores, mutación)
├── scripts/                      # prueba de humo del contenedor, demostración de la API
├── docs/                         # backend-api.md, operations.md, adr/ (decisiones), api/ (OpenAPI, Postman), ai/
├── Dockerfile  docker-compose.yml  .dockerignore
├── .github/                      # workflows (ci, canary, codeql, release), dependabot, CODEOWNERS, plantilla de PR
├── eslint.config.js  tsconfig.json  tailwind.config.cjs  vercel.json  package.json
└── README.md  README.es.md  CHANGELOG.md  CONTRIBUTING.md  SECURITY.md  LICENSE
```

## 8. Calidad y pruebas

Salida real, capturada el 2026-12-03 con Node v20.11.1 (Windows). Los nombres de los tests están en español.

### 8.1 La puerta de calidad completa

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

El test omitido es el del apagado con `SIGTERM`: Windows no entrega esa señal a los manejadores de Node, así que aquí se omite y se ejecuta en Linux dentro del CI. El mismo comportamiento se comprueba además dentro del contenedor real (ver 9.1).

### 8.2 Pirámide de tests

| Carpeta | Tests | Qué demuestra |
|---------|------:|---------------|
| `test/unit` | 132 | Dominio del cliente, **capa de red** (cada fallo: sin conexión, tiempo agotado, 4xx, 5xx, JSON incorrecto) y estado (escrituras en serie, estados, resincronización) |
| `test/integration` | 111 | El **`index.html` real** en jsdom hablando con un **servidor Express real por HTTP**: añadir, validar, completar, eliminar, filtrar, buscar, editar, foco del teclado, XSS, carga/error/reintento, sin conexión, dos pestañas |
| `test/server` | 282 | Configuración, validadores, servicios, middlewares, **integración HTTP de cada endpoint y error**, ciclo de vida del proceso (puerto ocupado, negarse a arrancar, apagado ordenado) y el **contrato** con OpenAPI y Postman |
| `test/ai` | 26 | El banco de asistentes de IA, su cliente de API y el constructor de variantes de prompt |
| `test/docs` | 66 | Todos los enlaces de la documentación se resuelven; el repositorio no contiene secretos ni rutas personales |
| `test/mcp` | 11 | El servidor MCP habla el protocolo y **no puede leer ni escribir fuera del proyecto** |
| `test/tools` | 14 | Ejecutor de tests y utilidades del canary |
| `test/canary` | 19 | Comprobaciones de salud de un despliegue, **incluida la API** (se ejecutan aparte, ver 8.6) |

### 8.3 Cobertura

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

`server/src/index.js` (la función `main()` y los manejadores de señales) no llega al 100 % porque esas líneas solo se ejecutan en **procesos hijo**, que los tests sí ejercitan (negarse a arrancar, puerto ocupado, apagado ordenado) pero la herramienta de cobertura no suma.

### 8.4 Pruebas de mutación: ¿los tests detectan de verdad los errores?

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

**Qué se comprobó después de esa ejecución.** Cada lote de mutantes añadido más tarde se ejecutó contra el código final y todos se detectaron: el del servidor (persistencia y Planner), los 12 de la interfaz Planner (tablero, calendario, subtareas, importación) y los 13 del panel y sus filtros. Varios **sobrevivieron** al principio y destaparon tests que faltaban (un periodo de un solo día en el filtro de estadísticas, que el cursor del gráfico se quede con la semana más cercana, y otros); se añadieron los tests y se repitieron los mutantes. **La ejecución completa de los 140 no se repitió de principio a fin tras el último cambio**: ejecuta `npm run quality:mutation` (alrededor de una hora) para reproducirla.

</details>

### 8.5 Tests de contrato: la documentación no puede mentir

`test/server/contract.test.js` comprueba el archivo OpenAPI y la colección de Postman contra el **servidor real**: las rutas documentadas son exactamente las implementadas; para cada operación y código de estado el servidor responde con ese estado y un cuerpo que **cumple el esquema**; los códigos de error del contrato son los que el servidor envía (y al revés); y la **colección de Postman entera se ejecuta en orden** contra el servidor. Si alguien cambia un código de estado sin actualizar la documentación, `npm test` falla.

### 8.6 Tests canary: ¿está sano el despliegue?

Un canary comprueba el **despliegue**, no el código. Se ejecuta tras cada despliegue de producción, cada 6 horas y bajo demanda ([`canary.yml`](.github/workflows/canary.yml)). Ahora también ejercita la **API** con peticiones de solo lectura o que el servidor debe rechazar (nunca escribe datos). Salida contra un servidor local:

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

### 8.7 Integración continua

Ver la [sección 9](#9-devops-contenedor-y-pipeline): lint, tipos, tests en **Node 20 y 22**, cobertura, mutación, auditoría de dependencias, construcción del contenedor y prueba de humo.

## 9. DevOps: contenedor y pipeline

### 9.1 El contenedor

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

`bash scripts/container-smoke-test.sh <imagen>` arranca la imagen como lo haría un orquestador y la comprueba. Salida (capturada el 2026-12-03, Docker 29 sobre Debian/WSL2):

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

### 9.2 El pipeline

| Trabajo (`ci.yml`) | Qué hace |
|--------------------|----------|
| **Verificar** (Node 20 y 22) | `npm ci`, lint, tipos, todos los tests, build de Tailwind |
| **Calidad** | Cobertura y la prueba de mutación completa |
| **Auditoría** | `npm audit --omit=dev --audit-level=high` **bloquea** el pipeline; la auditoría de desarrollo es informativa |
| **Contenedor** | Construye la imagen y ejecuta la prueba de humo anterior |
| **CI completo** | Una comprobación obligatoria que se pone en rojo si otro trabajo falló o se canceló |
| **CodeQL** (`codeql.yml`) | Análisis estático de seguridad, también semanal |
| **Dependabot** | Pull requests semanales para npm, GitHub Actions y la imagen base |
| **Release** (`release.yml`) | Con una etiqueta `vX.Y.Z`: verifica, comprueba que la etiqueta coincide con `package.json`, prueba el contenedor, publica la imagen en GHCR **con procedencia y SBOM** y crea la release a partir del CHANGELOG |

### 9.3 Operarlo

Todo lo que necesita quien opera el sistema está en [`docs/operations.md`](docs/operations.md): tabla de configuración, sondas de salud, cómo leer los logs estructurados, una guía para los fallos que de verdad se encontrarán (500, puerto ocupado, 429, CORS, «mis tareas desaparecieron») y una lista honesta de lo que aún falta para una producción real.

## 10. Seguridad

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
| Dependencias: 3 en ejecución, **0 vulnerabilidades**; el CI bloquea con severidad alta; CodeQL; Dependabot | `npm audit --omit=dev`. Ver [SECURITY.md](SECURITY.md) para los hallazgos moderados de herramientas de desarrollo aceptados hasta un Node más reciente |
| Sin secretos ni rutas personales en el repositorio | `test/docs/no-leaks.test.js` escanea cada archivo de texto en cada ejecución |

## 11. Accesibilidad

- Toda la interfaz se usa con el teclado; anillos `:focus-visible` visibles.
- Enlace «Saltar al contenido principal»; regiones semánticas (`header`, `main`, `aside`, `nav`, `search`).
- Cada control tiene nombre programático: `label for`, etiquetas que envuelven en el editor y `aria-label` por tarea (`Completar: …`, `Editar: …`, `Eliminar: …`).
- `aria-live="polite"` en las estadísticas, el contador de resultados y el estado de carga; `role="alert"` en los errores del formulario y de red.
- `aria-busy` en la lista mientras carga o guarda; `aria-pressed` en los botones de filtro.
- **El foco se gestiona** tras redibujar la lista (completar, eliminar, editar, guardar, cancelar, limpiar filtros), cubierto por tests de extremo a extremo y de mutación.
- `prefers-reduced-motion` desactiva las animaciones, incluida la ruedecita de carga.

## 12. Despliegue

| Opción | Estado | Notas |
|--------|--------|-------|
| **Contenedor** (`docker compose up --build`, o la imagen publicada en GHCR por el workflow de release) | **Artefacto principal**, verificado aquí | API y frontend en un proceso y un origen. Necesita un host de contenedores |
| **Vercel + Neon** | El frontend es estático y la API se ejecuta como función con `api/index.js`, guardando las tareas en **PostgreSQL de Neon** | **Funciona con persistencia** cuando hay cadena de conexión (la integración de Neon crea `TASKFLOW_DATABASE_URL`; `DATABASE_URL` también sirve). Sin ella usa memoria, que en serverless **sí** pierde datos: comprueba `GET /api/v1/health` → `"storage":"postgres"` (ADR 0009 y 0008) |

Por qué importa la elección: el servidor es un proceso de larga duración con estado en memoria. Un alojamiento estático no puede ejecutarlo, así que un frontend desplegado allí solo mostraría el estado de error «no se pudo conectar». Ver el [ADR 0008](docs/adr/0008-contenedor-y-despliegue.md).

## 13. Flujo de Git y versiones

Una rama `feature/*` por paso, fusionada en `main` con `--no-ff`, cada etapa etiquetada. Los mensajes de commit siguen [Conventional Commits](https://www.conventionalcommits.org/).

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

## 14. Desarrollo asistido por IA

La fase 2 del curso integra herramientas de IA en el flujo de trabajo. Todo está documentado en **[`docs/ai/`](docs/ai/README.md)**:

| Documento | Contenido |
|-----------|-----------|
| [01 Comparativa de asistentes](docs/ai/01-comparativa-asistentes.md) | Un banco reproducible con puntuación objetiva (funciones generadas ejecutadas contra tests; 9 fallos introducidos; un control negativo), ejecutado con Claude, ChatGPT y Copilot |
| [02 Flujo con Cursor](docs/ai/02-flujo-cursor.md) | Configuración, reglas del proyecto, laboratorios prácticos con criterios de aceptación y evidencias registradas |
| [03 Catálogo de prompts](docs/ai/03-prompts.md) | Todos los prompts, literales |
| [04 Refactorización y MCP](docs/ai/04-refactorizacion-y-mcp.md) | La refactorización por capas, las puertas de calidad y un servidor MCP verificado |
| [05 Ingeniería de prompts](docs/ai/05-prompt-engineering.md) | Roles, few-shot, el experimento con y sin IA (el intento humano de 25 minutos puntuó 12/13) |
| [06 Reflexión](docs/ai/06-reflexion.md) | Riesgos y beneficios respaldados por incidentes de este mismo proyecto |

> **Estado, dicho sin rodeos.** Lo que no se pudo hacer queda registrado como *no realizado* con su motivo (por ejemplo, las cuentas de la API de OpenAI no tenían crédito y el plan de Cursor se agotó antes del último laboratorio); **no se inventa ningún resultado**.

## 15. Limitaciones conocidas y hoja de ruta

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

## 16. Contribuir, seguridad y licencia

- [CONTRIBUTING.md](CONTRIBUTING.md) — puesta en marcha, flujo de trabajo, reglas de arquitectura.
- [SECURITY.md](SECURITY.md) — cómo informar de una vulnerabilidad y el diseño de seguridad.
- [`docs/adr`](docs/adr/README.md) — las razones de cada decisión de arquitectura.
- [Licencia MIT](LICENSE) © 2026 Unopunto80Jogan.
