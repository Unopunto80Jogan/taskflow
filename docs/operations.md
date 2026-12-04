# Manual de operación (runbook)

Guía para **quien opera** TaskFlow: cómo arrancarlo, configurarlo, vigilarlo y qué hacer cuando algo falla. Está escrita para consultarse con prisa, a las tres de la madrugada.

## 1. Arrancar

| Cómo | Comando | Dónde |
|------|---------|-------|
| Local, con recarga automática | `npm run server:dev` | <http://localhost:3000> |
| Local, como en producción | `npm run build && npm start` | <http://localhost:3000> |
| Contenedor | `docker compose up --build` | <http://localhost:3000> |
| Contenedor sin Compose | `docker build -t taskflow . && docker run --rm -p 3000:3000 taskflow` | <http://localhost:3000> |

El servidor **se niega a arrancar** (código de salida 1, un mensaje claro y sin traza) si la configuración es inválida: sin `PORT`, con `PORT` que no es un número, con `CORS_ORIGIN` mal escrito, etc.

## 2. Configuración (variables de entorno)

Todo se configura por entorno (12-Factor). Plantilla: [`server/.env.example`](../server/.env.example). **Las variables del entorno real tienen prioridad sobre `server/.env`.** `.env` **no se versiona**.

| Variable | Obligatoria | Por defecto | Para qué |
|----------|-------------|-------------|----------|
| `PORT` | **Sí** | — | Puerto de escucha |
| `HOST` | No | `127.0.0.1` | Interfaz. En contenedores: `0.0.0.0` (la imagen ya lo fija) |
| `NODE_ENV` | No | `development` | `development`, `test` o `production` |
| `LOG_LEVEL` | No | `info` | `debug`, `info`, `warn`, `error` o `silent` |
| `CORS_ORIGIN` | No | vacío | Orígenes autorizados, separados por comas. Vacío = solo mismo origen. El comodín `*` se rechaza |
| `SERVE_FRONTEND` | No | `true` | Sirve también `public/` |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | No | `100` / `60000` | Peticiones por ventana y cliente |
| `TRUST_PROXY` | No | `false` | `true` o nº de saltos si hay un proxy delante (si no, el límite de peticiones vería siempre la IP del proxy) |
| `SHUTDOWN_TIMEOUT_MS` | No | `10000` | Tiempo máximo para terminar las peticiones en curso al apagar |
| `ENV_FILE` | No | `server/.env` | Ruta de otro archivo `.env` |
| `PUBLIC_DIR` | No | `public/` | Carpeta del frontend |
| `DATABASE_URL` | No | vacío | Cadena de conexión de PostgreSQL (`postgres://` o `postgresql://`). **Es una contraseña: nunca va en el repositorio ni en los logs.** Con ella las tareas se guardan en la base de datos; sin ella, en memoria. `GET /health` informa de cuál se usa (`storage`) |

## 3. Comprobar que está sano

```bash
curl -s http://localhost:3000/api/v1/health   # {"status":"ok","version":"3.1.0","uptimeSeconds":42,"storage":"postgres"}
curl -s http://localhost:3000/api/v1/ready    # {"status":"ready"}   (503 si se está apagando)
docker ps                                     # STATUS debe poner (healthy)
```

| Sonda | Pregunta | Cuándo falla | Qué hace el orquestador |
|-------|----------|--------------|-------------------------|
| `/health` (liveness) | ¿Está vivo el proceso? | El proceso está colgado | **Reinicia** el contenedor |
| `/ready` (readiness) | ¿Puede recibir tráfico? | Se está apagando (503) | **Deja de enviarle tráfico**, sin reiniciarlo |

Ninguna de las dos se somete al límite de peticiones: un sondeo nunca recibe un 429.

## 4. Logs

Una línea de JSON por evento, en la salida estándar (`info`, `warn`, `debug`) y en la de errores (`error`):

```json
{"time":"2026-12-03T18:49:56.044Z","level":"info","msg":"request","requestId":"ad52d5c4-29b3-435e-b34e-c21c6de540cd","method":"POST","url":"/api/v1/tasks","status":201,"durationMs":6.85}
```

| Nivel de la línea | Cuándo |
|-------------------|--------|
| `info` | Petición con éxito (2xx y 3xx), arranque y apagado |
| `warn` | Error del **cliente** (4xx). Es normal ver algunos |
| `error` | Fallo del **servidor** (5xx) y excepciones inesperadas, con la traza completa |

```bash
docker logs -f taskflow                                   # seguir los logs
docker logs taskflow 2>&1 | grep '"level":"error"'        # solo los errores
docker logs taskflow 2>&1 | grep '<requestId>'            # seguir UNA petición
```

**Los cuerpos de las peticiones nunca se registran** (podrían traer datos personales).

## 5. Qué hacer cuando algo falla

### «El usuario ve *Error interno del servidor*» (500)
1. Pídele (o busca en la cabecera de respuesta) el `X-Request-Id`.
2. `docker logs taskflow 2>&1 | grep '<requestId>'`: la línea `unhandled_error` trae la traza completa (`err.stack`).
3. Si se repite en cada petición, mira si `/health` responde; si no, reinicia el contenedor (`docker restart taskflow`).
4. Cuando se arregle, añade un test que reproduzca el fallo antes de cerrar.

### «No arranca: *El puerto 3000 ya está en uso*»
Otro proceso usa ese puerto. En Windows: `netstat -ano | findstr :3000` (la última columna es el PID) y `taskkill /PID <pid> /F`. En Linux y Mac: `lsof -i :3000`. O cambia `PORT`.

### «No arranca: *El puerto no está definido*»
Falta `PORT`. Copia `server/.env.example` a `server/.env`, o define la variable.

### «Muchos 429 (*Demasiadas peticiones*)»
- ¿Hay un proxy delante? Sin `TRUST_PROXY=true` todos los usuarios comparten la IP del proxy y se limitan entre sí.
- Si el tráfico es legítimo, sube `RATE_LIMIT_MAX`. **Ojo:** el contador es **local a cada proceso**; con varias réplicas, el límite real es mayor.

### «Las tareas han desaparecido»
**Es el comportamiento esperado**: los datos viven en memoria y se pierden al reiniciar el proceso o el contenedor ([ADR 0003](adr/0003-persistencia-en-memoria.md)). La solución definitiva es una base de datos.

### «El navegador dice *blocked by CORS policy*»
Se está consumiendo la API desde otro origen. Añade ese origen **exacto** (esquema, host y puerto, sin barra final) a `CORS_ORIGIN`. Si el frontend está en otro origen también hay que ampliar `connect-src` en la Content-Security-Policy.

### «La página carga pero siempre muestra *No se pudo conectar con el servidor*»
La API no está en el mismo origen que la página. Comprueba `<meta name="api-base-url">` en `index.html`, que el servidor está en marcha y la consola del navegador (`F12`, pestaña Red).

## 6. Apagar y actualizar

El servidor apaga **con orden** al recibir `SIGTERM` (lo que envía `docker stop`):
1. se marca como no listo (`/ready` → 503);
2. deja de aceptar conexiones nuevas;
3. espera a las peticiones en curso (hasta `SHUTDOWN_TIMEOUT_MS`);
4. si tardan demasiado, **fuerza** el cierre y lo registra (`shutdown_forced`);
5. sale con código 0.

`docker stop` espera 10 s por defecto y Compose está configurado a 15 s (`stop_grace_period`), algo más que el tiempo máximo del servidor.

**Actualizar sin pérdida de servicio** exigiría varias réplicas detrás de un balanceador y una base de datos compartida; con persistencia en memoria, **cada actualización reinicia los datos**.

## 7. Seguridad: lista rápida

- La imagen **no corre como root**, y en Compose tiene el sistema de archivos de solo lectura, sin capacidades de Linux y con `no-new-privileges`.
- **No hay secretos en el repositorio**: `server/.env` está ignorado por Git y por Docker (`.dockerignore`); un test escanea el repositorio en busca de claves y rutas personales.
- CORS **cerrado por defecto**; los orígenes se declaran uno a uno.
- Los 500 **nunca** filtran detalles técnicos; los 4xx tampoco incluyen trazas.
- Dependabot propone actualizaciones cada semana (npm, GitHub Actions y la imagen base); CodeQL analiza el código; el CI **bloquea** con vulnerabilidades altas o críticas en dependencias de producción.

## 8. Lo que falta para llamarlo «producción de verdad»

Lista honesta de las carencias conocidas, por orden de importancia:

1. **Persistencia**: base de datos real, con migraciones y copias de seguridad.
2. **Autenticación y autorización**: hoy cualquiera puede leer y modificar las tareas de todos.
3. **Observabilidad**: métricas (latencia, tasa de errores), y un servicio de errores como **Sentry** (ver [`backend-api.md`](backend-api.md)).
4. **Límite de peticiones compartido** entre réplicas (Redis).
5. **TLS**: el servidor habla HTTP; en producción lo termina un proxy o el balanceador.
6. **Protección de la rama `main`** en GitHub (revisión obligatoria y los trabajos de CI como requisito), que es configuración de la plataforma y no del repositorio.

## Base de datos (PostgreSQL en Neon)

**Cuándo se usa.** Si hay `DATABASE_URL` (o, en Vercel, una de `TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL` o `POSTGRES_URL`, que son los nombres que crea la integración de Neon). Sin ninguna, el servidor usa memoria y **avisa** en `GET /health` con `"storage":"memory"`.

**Cómo comprobarlo** (sin entrar en la base de datos):

```bash
curl -s https://<tu-despliegue>/api/v1/health
# {"status":"ok","version":"3.1.0","uptimeSeconds":8,"storage":"postgres"}
```

**Migraciones.** La primera petición que necesita la base de datos crea las tablas (`schema_migrations` y `tasks`). Son idempotentes (`IF NOT EXISTS`) y se serializan con un bloqueo asesor de Postgres (`pg_advisory_xact_lock`), así que varias instancias que arranquen a la vez no se pisan. Para ver qué versión hay aplicada, en el editor SQL de Neon: `SELECT version, name FROM schema_migrations;`.

**Si `/health` dice `memory` y debería decir `postgres`:** la variable no llega al despliegue. Comprueba en Vercel (*Settings → Environment Variables*) que existe para el entorno (Production y/o Preview) y que el nombre es uno de los admitidos; después **vuelve a desplegar** (las variables solo se leen al construir/arrancar).

**Si el servidor no arranca por la cadena de conexión:** el mensaje dice qué falla (por ejemplo, que debe empezar por `postgres://`) **sin mostrar el valor**.

**Copia de seguridad:** `GET /api/v1/tasks/export?format=json` descarga todas las tareas; `POST /api/v1/tasks/import` las restaura (modo `replace`).
