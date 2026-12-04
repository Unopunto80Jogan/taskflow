# 0001. Arquitectura por capas y backend como *workspace* de npm

**Estado:** Aceptada

## Contexto

El enunciado de la Fase 3 exige separar la aplicación en rutas, controladores y servicios, y crear un directorio `server/` con su propio `package.json`. El repositorio ya tiene un `package.json` en la raíz (frontend, herramientas, tests) y un `package-lock.json`.

## Decisión

1. **Tres capas unidireccionales**: `routes` → `controllers` → `services`.
   - *Rutas*: solo asocian verbo y URL con un controlador. No toman decisiones.
   - *Controladores*: extraen `req.params`, `req.body` y `req.query`, **validan en la frontera**, llaman al servicio y dan forma a la respuesta HTTP. Son delgados.
   - *Servicios*: lógica de negocio pura. **No conocen Express, HTTP, `req` ni `res`.**
2. **Inyección de dependencias**: `createApp`, `createTaskController`, `createTaskService` reciben lo que necesitan (configuración, servicio, logger, reloj, generador de ids). Los tests construyen la aplicación con piezas controladas y no necesitan red ni *mocks* de módulos.
3. `server/` es un **workspace de npm** (`"workspaces": ["server"]` en el `package.json` raíz): tiene su propio `package.json` (dependencias de producción `express`, `cors`, `dotenv`; desarrollo `nodemon`), pero se instala todo con un único `npm ci` y un único `package-lock.json`.

## Alternativas descartadas

- **`server/` totalmente independiente** (su propio `package-lock.json`): obliga a hacer `npm ci` en dos sitios en el CI, en el `Dockerfile` y en Vercel, y duplica el trabajo de auditoría y de Dependabot.
- **Lógica en las rutas** (el error que el enunciado llama «flagrante»): imposible de probar sin levantar el servidor y mezcla HTTP con negocio.

## Consecuencias

- (+) La capa de servicios se prueba con **tests unitarios sin red** (`test/server/task.service.test.js`).
- (+) Cambiar la persistencia (ver [0003](0003-persistencia-en-memoria.md)) solo afecta a `services/`.
- (+) Un único `npm ci` y un único lockfile.
- (−) Los *workspaces* elevan (*hoist*) las dependencias al `node_modules` de la raíz; el `Dockerfile` debe copiar ambos `package.json` para que la caché de capas funcione.
- Regla del proyecto: **ninguna función de `services/` puede importar `express`.** (La vigilan la revisión y la prueba de mutación.)
