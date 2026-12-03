# Backend y API: herramientas del ecosistema

Este documento responde a la pregunta del laboratorio de la Fase 3: **qué son Axios, Postman, Sentry y Swagger, y por qué se usan**. Para cada herramienta se explica el problema que resuelve, cuándo conviene y **qué papel tiene (o no tiene) en TaskFlow**. Al final hay un resumen de la API y de las decisiones del proyecto.

> **Honestidad sobre el uso real.** En TaskFlow se **usan** Postman (colección con tests y ejecución automática) y OpenAPI/Swagger (especificación comprobada contra el servidor). **No se usan** Axios ni Sentry: se explica por qué, y en Sentry se deja la integración documentada pero sin instalar.

| Herramienta | Qué es | ¿Se usa en TaskFlow? |
|-------------|--------|----------------------|
| **Axios** | Cliente HTTP para JavaScript (navegador y Node) | No. Se usa `fetch` nativo, con una capa propia (`public/js/api/client.js`) |
| **Postman** | Plataforma para probar y documentar APIs | **Sí**: `docs/api/TaskFlow.postman_collection.json` |
| **Sentry** | Monitorización de errores y rendimiento en producción | No. Documentado como siguiente paso |
| **Swagger / OpenAPI** | Estándar para describir APIs REST y su ecosistema de herramientas | **Sí**: `docs/api/openapi.json` |

---

## 1. Axios

### Qué es

**Axios** es una librería de cliente HTTP basada en promesas. Funciona en el navegador (sobre `XMLHttpRequest`/`fetch`) y en Node.js (sobre el módulo `http`). Su objetivo es hacer cómodas las tareas repetitivas de hablar con una API.

### Qué aporta frente a `fetch`

| Aspecto | `fetch` (nativo) | Axios |
|---------|------------------|-------|
| Errores HTTP (404, 500) | **No rechaza** la promesa: hay que mirar `response.ok` | **Rechaza** automáticamente en cualquier estado fuera de 2xx |
| JSON | Hay que llamar a `.json()` y serializar el cuerpo a mano | Serializa y parsea solo |
| Tiempo máximo | Hay que implementarlo con `AbortController` | Opción `timeout` |
| Interceptores | No existen (se envuelve `fetch`) | Interceptores de petición y respuesta (por ejemplo, añadir un token a todas las llamadas) |
| Cancelación | `AbortController` | `AbortController` (antes, tokens propios) |
| Progreso de subida/descarga | Limitado | Eventos de progreso |
| Instancias con configuración base | A mano | `axios.create({ baseURL, timeout, headers })` |
| Dependencia | Ninguna (viene con el navegador y Node) | Una dependencia más (unos 13 KB comprimidos) |

### Por qué se usa

Cuando una aplicación hace **muchas llamadas** a una API y necesita cosas transversales (autenticación, reintentos, registro de errores, cabeceras comunes), los **interceptores** y la configuración por instancia ahorran mucho código repetido.

```js
// Ejemplo ilustrativo (NO está en el proyecto): una instancia con un interceptor
import axios from "axios";

const api = axios.create({ baseURL: "/api/v1", timeout: 8000 });

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Un único punto donde traducir errores de red y de servidor
    return Promise.reject(new Error(error.response?.data?.error?.message ?? "Sin conexión"));
  },
);

const { data } = await api.get("/tasks"); // data ya es el JSON; si hay un 404, lanza
```

### Por qué TaskFlow usa `fetch` y no Axios

1. **Cero dependencias en el navegador.** El frontend es JavaScript sin paso de empaquetado (sin Vite ni Webpack): añadir Axios obligaría a cargarlo desde un CDN, lo cual **choca con la Content-Security-Policy** estricta del proyecto (`script-src 'self'`).
2. **Lo que Axios resuelve ya está resuelto en 100 líneas** (`public/js/api/client.js`): traducir errores HTTP y de red a un único `ApiError`, tiempo máximo con `AbortController`, y mensajes aptos para el usuario. Y está cubierto por 20 tests.
3. **Superficie de ataque.** Cada dependencia es código de terceros que hay que auditar y actualizar.

La decisión está registrada en [`docs/adr/0005-fetch-en-lugar-de-axios.md`](adr/0005-fetch-en-lugar-de-axios.md). **Cuándo habría que cambiarla:** si la aplicación creciera hasta necesitar autenticación con renovación de tokens, reintentos con *backoff* o muchos interceptores, Axios (o `ky`) pasaría a compensar.

---

## 2. Postman

### Qué es

**Postman** es una plataforma para **diseñar, probar, documentar y monitorizar APIs**. Se usa como cliente gráfico: construyes una petición (verbo, URL, cabeceras, cuerpo), la envías y ves la respuesta con su estado, tiempos y cabeceras. Alternativas equivalentes: **Thunder Client** (extensión de VS Code), **Insomnia**, **Bruno** (guarda las colecciones como archivos de texto en el repositorio) y **HTTPie** o **curl** en terminal.

### Conceptos clave

| Concepto | Para qué sirve |
|----------|----------------|
| **Colección** | Un conjunto ordenado de peticiones agrupadas en carpetas. Es un archivo JSON que se puede versionar en Git |
| **Entorno y variables** | Valores que cambian según dónde se pruebe (`{{baseUrl}}` apunta a local, a staging o a producción) sin tocar las peticiones |
| **Tests (`pm.test`)** | Código JavaScript que se ejecuta tras cada respuesta y comprueba estado, cuerpo o cabeceras. Convierte una petición manual en una **prueba automática** |
| **Scripts previos** | Código que se ejecuta antes de enviar (generar datos, firmar peticiones) |
| **Runner** | Ejecuta toda la colección en orden y resume qué tests pasan y cuáles fallan |
| **Newman** | El ejecutor de colecciones **por línea de comandos**: permite lanzarlas en el CI |
| **Mock servers y monitores** | Simular una API que aún no existe y ejecutar la colección periódicamente contra producción |

### Por qué se usa

Probar solo con "hago un GET y veo que funciona" no basta: un servidor serio se juzga por **cómo falla**. Postman permite documentar y repetir las pruebas, incluidas las que fuerzan errores (¿qué responde un POST sin título?, ¿y un DELETE de algo que no existe?), y compartirlas con el equipo.

### Cómo se usa en TaskFlow

La colección está en [`docs/api/TaskFlow.postman_collection.json`](api/TaskFlow.postman_collection.json) (29 peticiones, con su entorno en `TaskFlow.postman_environment.json`):

1. **Salud**: `GET /health` y `GET /ready`.
2. **Flujo feliz** (en orden): crear (guarda el `id` en una variable), listar, leer, completar con PATCH, reemplazar con PUT, borrar en bloque y borrar una tarea.
3. **Errores intencionados**: POST sin título, título en blanco o demasiado largo, prioridad inválida, campo no permitido, JSON mal formado, `Content-Type` incorrecto, PATCH vacío, PUT incompleto, GET y DELETE de tareas que no existen, verbo no permitido (405), ruta inexistente y URL mal codificada. Cada una comprueba el **código HTTP exacto** y el **código de error** del cuerpo.

**Cómo ejecutarla:**

```bash
npm start                       # arranca el servidor en http://localhost:3000
# En Postman: Import → la colección y el entorno → Runner → Run
# O desde la terminal, sin instalar nada en el proyecto:
npx newman run docs/api/TaskFlow.postman_collection.json -e docs/api/TaskFlow.postman_environment.json
```

**Garantía de que no se desactualiza:** el test `test/server/contract.test.js` ejecuta la colección **entera, en orden, contra el servidor real** y comprueba el estado, el código de error y la cabecera `Allow` de cada petición. Si alguien cambia un código de estado de la API sin actualizar la colección, `npm test` falla.

> **Qué no se ha hecho:** la colección se ha verificado con el ejecutor del test de contrato, que interpreta los `pm.response.to.have.status(...)` y las variables de la colección. No se ha ejecutado con el *Runner* de Postman ni con Newman en este entorno; las capturas de la ejecución en Postman las aporta quien lo ejecute.

---

## 3. Sentry

### Qué es

**Sentry** es una plataforma de **monitorización de errores y rendimiento** (*error tracking* y *application performance monitoring*). Se integra en la aplicación con un SDK; cuando ocurre una excepción en producción, la envía a Sentry con su traza, el contexto de la petición, la versión del código y el entorno. Hay una versión alojada y otra autoalojable (de código abierto).

### Qué problema resuelve

En desarrollo ves los errores en tu consola. **En producción no hay consola**: un usuario ve «Error interno del servidor» y tú no te enteras. Sentry responde a las preguntas que importan cuando algo falla:

| Pregunta | Qué aporta Sentry |
|----------|-------------------|
| ¿Qué ha fallado? | La excepción, su traza y la línea exacta |
| ¿A cuántos usuarios afecta y desde cuándo? | Agrupa errores idénticos, cuenta ocurrencias y usuarios, e indica la primera y última vez |
| ¿Lo introdujo la última versión? | Relaciona errores con versiones (*releases*) y con el commit |
| ¿Qué hacía el usuario? | *Breadcrumbs*: las acciones previas (peticiones, clics) |
| ¿Es lento? | Trazas de rendimiento y tiempos por endpoint |
| ¿Quién se entera? | Alertas por correo, Slack, etc., con reglas |

### Por qué se usa

Un servidor serio no se opera «a ciegas». Los **logs** dicen lo que pasó, pero hay que ir a buscarlos; Sentry **te avisa** y agrupa el ruido. Complementa (no sustituye) a los logs estructurados y a las métricas.

### Cómo encajaría en TaskFlow (no instalado)

TaskFlow ya tiene la mitad del trabajo hecho: el middleware de errores (`server/src/middlewares/error-handler.js`) **es el único punto** por donde pasan todos los fallos inesperados, y ya registra la traza completa con el identificador de la petición. Integrar Sentry sería enchufarlo ahí:

```js
// Ejemplo ilustrativo (NO está en el proyecto). Con el SDK @sentry/node, a revisar contra su documentación actual:
// 1) instrument.js (se carga ANTES que el resto: node --import ./instrument.js src/index.js)
import * as Sentry from "@sentry/node";

Sentry.init({
  dsn: process.env.SENTRY_DSN, // como toda configuración, por variable de entorno (nunca en el código)
  environment: process.env.NODE_ENV,
  release: process.env.npm_package_version,
  tracesSampleRate: 0.1, // muestrea el 10 % de las peticiones para medir rendimiento
});

// 2) en app.js, ANTES del middleware de errores propio:
Sentry.setupExpressErrorHandler(app);
```

**Por qué no se ha instalado:** añade una dependencia de terceros y una **cuenta externa** (el DSN) para un proyecto de práctica sin tráfico real; y enviar errores a un servicio externo exige pensar en privacidad (que no viajen datos personales). Es el **siguiente paso natural** cuando haya usuarios reales. Queda anotado en [`docs/operations.md`](operations.md).

Una nota de seguridad: los errores que se envían a Sentry deben **filtrar datos sensibles** (cabeceras de autenticación, cuerpos con datos personales). Por eso el servidor ya **no registra los cuerpos de las peticiones** en sus logs.

---

## 4. Swagger / OpenAPI

### Qué es (y la diferencia entre los dos nombres)

- **OpenAPI** es la **especificación**: un formato estándar (JSON o YAML) para **describir una API REST**: sus rutas, verbos, parámetros, cuerpos, respuestas y errores. Antes se llamaba «Swagger Specification».
- **Swagger** es hoy el nombre del **conjunto de herramientas** alrededor de OpenAPI: **Swagger UI** (documentación interactiva en el navegador), **Swagger Editor** (editor con validación en vivo) y **Swagger Codegen**. Alternativas: **Redoc** (documentación), **OpenAPI Generator** (generación de clientes y servidores) y **Stoplight**.

### Qué problema resuelve

Sin una descripción formal, la documentación de una API se queda en un `README` que se desactualiza, y cada cliente tiene que **adivinar** qué enviar y qué recibirá. Un contrato OpenAPI es la **fuente única de verdad** que entienden las personas **y las máquinas**:

| Para qué | Cómo |
|----------|------|
| **Documentación interactiva** | Swagger UI lee el archivo y genera una página donde se puede probar cada endpoint |
| **Generar clientes** | Con OpenAPI Generator se crean clientes tipados (TypeScript, Python, Java...) sin escribirlos a mano |
| **Validar peticiones y respuestas** | Middlewares que rechazan lo que no cumple el esquema |
| **Pruebas de contrato** | Comprobar automáticamente que el servidor hace lo que dice el contrato |
| **Trabajo en paralelo** | Frontend y backend acuerdan el contrato primero y trabajan a la vez (*API first*) |
| **Servidores simulados** | Generar un *mock* de la API antes de que exista |

### Cómo se usa en TaskFlow

El contrato está en [`docs/api/openapi.json`](api/openapi.json) (OpenAPI 3.1): 10 operaciones, los esquemas de `Task`, `TaskCreate`, `TaskReplace`, `TaskPatch` y `Error`, y todas las respuestas de error documentadas.

**Para verlo como documentación interactiva** (sin instalar nada): abre <https://editor.swagger.io>, elige *File → Import file* y selecciona `docs/api/openapi.json`.

**Garantía de que no miente:** `test/server/contract.test.js` comprueba que:

1. las rutas documentadas son **exactamente** las que tiene el router (nada sin documentar y nada inventado);
2. por cada operación y código de estado documentado, el servidor real responde con **ese** estado y un cuerpo que **cumple el esquema** (con un validador de JSON Schema propio y mínimo);
3. los **códigos de error** que documenta el contrato son los que el servidor envía de verdad, y viceversa;
4. la versión del contrato coincide con la de `package.json`.

**Por qué no se sirve Swagger UI desde el propio servidor** (con `swagger-ui-express`): añadiría una dependencia de producción y una página con scripts propios que **chocaría con la Content-Security-Policy** estricta (`script-src 'self'`, sin scripts en línea). Se prefiere un contrato verificado y visor externo.

---

## 5. Resumen de la API de TaskFlow

Prefijo: `/api/v1`. Cuerpos en JSON. Todas las respuestas de error tienen la misma forma:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Los datos enviados no son válidos.", "details": [{ "field": "title", "message": "El título es obligatorio y debe ser un texto." }] } }
```

| Verbo y ruta | Qué hace | Éxito | Errores |
|--------------|----------|-------|---------|
| `GET /tasks` | Lista (la más reciente primero) | 200 | 429 |
| `GET /tasks/:id` | Una tarea | 200 | 404 |
| `POST /tasks` | Crea (**no idempotente**) | **201** + `Location` | 400, 413, 415, 429 |
| `PUT /tasks/:id` | Reemplaza **todo** (idempotente) | 200 | 400, 404, 413, 415 |
| `PATCH /tasks/:id` | Modifica **solo lo enviado** | 200 | 400, 404, 413, 415 |
| `DELETE /tasks/:id` | Elimina | **204** sin cuerpo | 404 |
| `DELETE /tasks?completed=true` | Borra las completadas | 204 | 400 si falta el parámetro |
| `GET /health` | Liveness | 200 | — |
| `GET /ready` | Readiness | 200 | 503 al apagarse |

Documentación completa: [`openapi.json`](api/openapi.json). Decisiones de diseño: [`docs/adr`](adr/). Operación y diagnóstico: [`docs/operations.md`](operations.md).
