# 0002. Express 5 y módulos ES

**Estado:** Aceptada

## Contexto

Hay que elegir la versión de Express y el sistema de módulos (el enunciado admite CommonJS o módulos ES). El proyecto ya usa módulos ES (`"type": "module"`) en el frontend, las herramientas y los tests, y exige Node.js 20.11 o superior.

## Decisión

- **Express 5.x** (la versión que npm instala por defecto) y **módulos ES** (`import`/`export`) también en el servidor.

## Por qué Express 5

- **Gestión de errores asíncronos integrada**: una promesa rechazada o una excepción en un manejador `async` llega al middleware de errores sin envolver cada manejador en `try/catch` ni usar librerías auxiliares. En Express 4, un rechazo no capturado dejaba la petición colgada.
- Es la versión con soporte activo y compatible con Node 20, 22 y superiores.
- `req.query` y otras propiedades pasan a ser *getters*, lo que evita mutaciones accidentales.

## Por qué módulos ES

- Un solo sistema de módulos en todo el repositorio (no hay que mezclar `require` e `import`).
- Los tests importan el servidor directamente (`import { startServer } from "../../server/src/index.js"`).
- La carga del `.env` se hace con `dotenv` importado como módulo ES, sin efectos secundarios ocultos (`loadConfig()` es una función explícita).

## Alternativas descartadas

- **Express 4 + CommonJS**: es lo que aparece en el ejemplo del enunciado (`require('express')`), pero obliga a gestionar los errores asíncronos a mano y a mezclar sistemas de módulos.
- **Fastify / Koa / Hono**: el enunciado pide Express.

## Consecuencias

- (+) Menos código defensivo en los controladores.
- (−) Algún tutorial en internet sigue siendo de Express 4; hay que comprobar la versión al copiar código.
- Las importaciones llevan la extensión (`./app.js`), obligatoria en módulos ES de Node.
