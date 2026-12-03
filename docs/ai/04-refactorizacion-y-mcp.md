# 04. Refactorización y servidores MCP

## 1. Objetivo

Refactorizar las funciones existentes de TaskFlow, mejorar las validaciones, documentar con JSDoc, configurar un servidor MCP y usarlo para consultas contextuales, todo **sin romper el comportamiento** y con pruebas que lo demuestren.

## 2. Método de trabajo con la IA

La IA propone; los tests deciden. En cada cambio se siguió el mismo ciclo:

1. **Fijar el comportamiento** con tests antes de tocar el código.
2. **Refactorizar** en pasos pequeños.
3. **Verificar**: tests, tipos, lint, prueba de mutación y comprobación en un navegador real.
4. **Documentar** los hallazgos, incluidos los errores propios.

> Asistente usado: Claude. Todo cambio propuesto se aceptó solo si pasaba `npm run check`.

## 3. Punto de partida (etiqueta `v1.0.0`)

Cuatro archivos JavaScript con estos problemas, detectados al revisarlos:

| Problema | Consecuencia |
|----------|--------------|
| Validación mínima: solo `trim()`; el límite de 120 caracteres existía únicamente en el `maxlength` del HTML | Se podía saltar desde la consola o con datos importados |
| `createTask` dependía de `Date.now()` y `crypto` directamente | Imposible probarla de forma determinista |
| Los datos leídos de LocalStorage se aceptaban sin validar | Un valor manipulado (`priority` inventada, tarea sin `id`) rompía el renderizado |
| `storage.js` usaba `localStorage` global | No se podía probar sin navegador; acceder al objeto puede lanzar excepción en navegación privada estricta |
| `app.js` mezclaba estado, DOM y eventos | Solo se podía probar con un navegador |
| Sin tipos ni documentación de contratos | Errores de uso solo visibles en ejecución |

## 4. Arquitectura resultante

```text
                 public/js/
  ┌──────────────────────────────────────────────────────────────┐
  │  main.js          punto de entrada del navegador             │
  │      │                                                       │
  │      ▼                                                       │
  │  app.js           composición: conecta estado, vista, eventos│
  │      │                                                       │
  │  ┌───┴──────────┐                                            │
  │  ▼              ▼                                            │
  │ state/store.js  ui/view.js        (sin lógica de negocio)    │
  │  │      │          │                                         │
  │  │      └────┬─────┘                                         │
  │  ▼           ▼                                               │
  │ infra/      domain/tasks.js · domain/validation.js           │
  │ storage.js   (puro: sin DOM, sin LocalStorage, sin mutación) │
  └──────────────────────────────────────────────────────────────┘
  Regla de dependencias: el dominio no importa nada; la infraestructura
  y la vista dependen del dominio, nunca al revés.
```

| Capa | Archivo | Responsabilidad | Cómo se prueba |
|------|---------|-----------------|----------------|
| Dominio | `domain/validation.js` | Reglas de entrada, `ValidationError` | Unitarios |
| Dominio | `domain/tasks.js` | Crear, completar, eliminar, filtrar, estadísticas, sanear datos | Unitarios (con objetos congelados) |
| Infraestructura | `infra/storage.js` | Persistencia con backend **inyectable** | Unitarios con backend falso |
| Estado | `state/store.js` | Única fuente de verdad, suscriptores, persistencia | Unitarios |
| Vista | `ui/view.js` | Leer y escribir el DOM | Integración (jsdom) |
| Composición | `app.js` | Eventos y conexión | Integración (jsdom) |

**Decisiones de diseño**

- **Inyección de dependencias** (`generateId`, `now`, `storage`, `document`): el código es determinista y verificable sin navegador.
- **Estado inmutable**: cada cambio crea un objeto nuevo; el estado anterior nunca se altera.
- **Fallar de forma segura**: datos corruptos, almacenamiento bloqueado o cuota llena no rompen la app; trabaja en memoria.
- **Errores esperados vs inesperados**: `ValidationError` se muestra al usuario; cualquier otro error se propaga en lugar de disfrazarse de error de formulario.

## 5. Cambios por función

| Función | Antes | Después | Motivo |
|---------|-------|---------|--------|
| `createTask` | `trim()`, `Error` genérico, `Date.now()` fijo | Valida con `validateTitle`, lanza `ValidationError`, acepta `{ generateId, now }` | Determinismo y errores tipados |
| `filterTasks` | Devolvía la misma referencia con `all` | Devuelve siempre una copia | Evitar mutaciones accidentales |
| `getStats` | Igual | Igual (ya protegía la división entre cero) | Ahora con test de regresión |
| `sanitizeTasks` (nueva) | — | Descarta formas inválidas e ids repetidos | LocalStorage es entrada no fiable |
| `isTask`, `isStatusFilter`, `isPriority` (nuevas) | — | Guardas de tipo | Validación y tipado |
| `loadTasks` / `saveTasks` | Funciones sueltas sobre `localStorage` | `createStorage(backend)` con backend inyectable | Probabilidad y robustez |
| `update` / `render` en `app.js` | Funciones en un módulo con efectos | `createStore` + `createView` | Separación de responsabilidades |

## 6. Validaciones

| Regla | Dónde se aplica | Mensaje |
|-------|-----------------|---------|
| Título no vacío tras normalizar | `validateTitle` | La descripción no puede estar vacía. |
| Título de 120 caracteres como máximo (inclusivo, **después** de normalizar) | `validateTitle` | La descripción no puede superar 120 caracteres. |
| Espacios, tabuladores y saltos de línea colapsados | `normalizeTitle` | — |
| Prioridad válida (`low`, `medium`, `high`) o `medium` por defecto | `normalizePriority` | — |
| Filtro de estado válido; los desconocidos se ignoran | `store.setStatus` | — |
| Tareas leídas de LocalStorage con forma correcta e ids únicos | `sanitizeTasks` | — |

## 7. JSDoc y comprobación de tipos

Todas las funciones públicas llevan JSDoc (`@param`, `@returns`, `@throws`) y los tipos `Task`, `State`, `Stats`, `Deps` y `StorageBackend` están definidos con `@typedef`. Esos comentarios **se comprueban**: `tsc` (TypeScript, modo `strict` y `checkJs`) los lee y falla si el código no los cumple.

```bash
npm run typecheck
```

Comprobación de que la herramienta detecta errores reales (se introdujo un fallo a propósito):

```text
public/js/domain/tasks.js(125,5): error TS2322: Type 'string | number' is not assignable to type 'number'.
```

## 8. Puertas de calidad y resultados medidos

> Las cifras de esta tabla son las **del cierre del paso 4**. Tras ampliar la aplicación en el paso 5 y añadir las cabeceras de seguridad, las cifras finales son otras (186 tests antes de las cabeceras, 30 mutantes): se recogen en [05](05-prompt-engineering.md#54-verificación) y en el README del proyecto.

| Comando | Qué comprueba | Resultado |
|---------|---------------|-----------|
| `npm run lint` | ESLint (`eqeqeq`, `prefer-const`, `no-unused-vars`...) | 0 problemas |
| `npm run typecheck` | Tipos a partir de JSDoc (`strict`) | 0 errores |
| `npm test` | 131 tests: unitarios, integración, banco de IA, documentación, MCP y herramientas | **131 / 131** |
| `npm run test:coverage` | Cobertura de `public/js` | **100 % líneas, 97,76 % ramas, 98,90 % funciones** |
| `npm run quality:mutation` | Se rompe el código de 16 formas distintas y se exige que los tests fallen | **16 / 16 detectados** |
| `npm run test:canary` | Comprobaciones sobre la web desplegada | **8 / 8** en producción (latencia ~40 ms) |
| `npm run build` | Compilación de Tailwind | Correcto |

### 8.1 Tests unitarios y de integración

- **Unitarios** (`test/unit`): dominio, validación, almacenamiento y estado. Incluyen objetos congelados con `Object.freeze` para que cualquier mutación lance un error.
- **Integración** (`test/integration`): el `index.html` **real** más la aplicación completa sobre jsdom, manejados como un usuario: añadir, validar, completar, eliminar, filtrar, persistir, foco con teclado, accesibilidad y XSS.

### 8.2 Prueba de mutación

Cobertura del 100 % no demuestra que los tests detecten errores. Por eso `tools/quality/mutation-smoke.mjs` rompe el código a propósito (por ejemplo: `removeTask` elimina las que no coinciden, el título se escribe con `innerHTML`, se pierde el foco al eliminar) y exige que los tests fallen cada vez. Resultado: **16 de 16**, y cada archivo se restaura siempre al terminar.

### 8.3 Tests canary

Un *canary* es una comprobación ligera contra el **despliegue**, no contra el código. Se ejecuta tras cada despliegue de producción y cada 6 horas ([`.github/workflows/canary.yml`](../../.github/workflows/canary.yml)).

| # | Qué comprueba |
|---|---------------|
| 1 | La página responde 200 con HTML |
| 2 | El HTML contiene la estructura esencial (ids, `lang`, `viewport`) |
| 3 | El CSS se sirve, es CSS de Tailwind y contiene las clases usadas |
| 4 | **Todo el grafo de módulos JavaScript** se sirve (ningún `import` roto, tipo MIME correcto) |
| 5 | Latencia: mediana de 3 peticiones por debajo de 3 s |
| 6 | Una ruta inexistente devuelve 404 |
| 7 | No se exponen `.env`, `.git`, `package.json`, `vercel.json`... |
| 8 | HTTPS |

Se comprobó que **detectan fallos**: contra un despliegue roto a propósito (módulo borrado, CSS vacío, `.env` expuesto) fallaron exactamente los tres tests esperados, con mensajes que indican qué se rompió y dónde.

### 8.4 Integración continua

[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) ejecuta en cada push y pull request, con Node 20 y 22: lint, tipos, tests y compilación, con permisos mínimos (`contents: read`).

### 8.5 Cabeceras de seguridad (endurecimiento añadido tras el paso 4)

Al revisar la seguridad se comprobó que el despliegue **no enviaba ninguna cabecera de seguridad**. Como la aplicación no usa scripts, estilos ni manejadores en línea, se pudo aplicar una política **estricta** desde [`vercel.json`](../../vercel.json):

| Cabecera | Valor | Protege de |
|----------|-------|-----------|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; ...; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` | XSS: aunque se colara código, el navegador no lo ejecutaría. Es defensa en profundidad sobre el uso de `textContent` |
| `X-Content-Type-Options` | `nosniff` | Que el navegador adivine un tipo MIME distinto |
| `X-Frame-Options` | `DENY` | *Clickjacking* (incrustar la web en un iframe) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Filtrar rutas completas a otros sitios |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | Acceso a funciones del dispositivo que la app no usa |

**Cómo se verificó** (la política solo sirve si no rompe la aplicación):

1. En esta fase, `npm run serve:prod` (`tools/quality/serve-with-headers.mjs`, retirado en la v3.0.0 y sustituido por `npm start`, que aplica las mismas cabeceras desde el servidor Express) servía `public/` con **las mismas cabeceras que producción**, leídas de `vercel.json`. Está probado, incluido el intento de *path traversal* (6 tests).
2. En Chrome real con esas cabeceras: la aplicación funciona completa (estilos, alta, edición, búsqueda, persistencia) y el navegador **bloquea** lo que debe. Eventos `securitypolicyviolation` reales, todos con `disposition: "enforce"`:

```text
script-src-elem  inline                         <- un <script> en línea fue bloqueado
style-src-attr   inline                         <- un atributo style en línea fue bloqueado
img-src          https://example.com/x.png      <- una imagen de otro origen fue bloqueada
```

3. [`test/integration/csp.test.js`](../../test/integration/csp.test.js) (9 tests) impide que la política se debilite (`unsafe-inline`, comodines) y que el HTML la incumpla (scripts, estilos o manejadores en línea; `eval`; `innerHTML =`).
4. El **canary** comprueba las cabeceras en producción en cada despliegue.

> Limitación: no se midió el efecto de la política sobre extensiones del navegador de terceros. HSTS (HTTPS estricto) lo gestiona la plataforma de despliegue y no se configura aquí.

## 9. Los fallos de la comparativa, convertidos en tests de regresión

Los errores que la comparativa ([01](01-comparativa-asistentes.md)) pedía detectar a los asistentes no se quedan en un ejercicio: quedan protegidos para siempre.

| Fallo del ejercicio | Test de regresión |
|---------------------|-------------------|
| B1.1 bucle con `<=` | El código actual no usa índice manual (`filter`); lo cubre `getStats calcula totales y porcentaje redondeado` |
| B1.2 división entre cero | `getStats con lista vacía no divide entre cero` |
| B2.1 id inexistente elimina la última | `removeTask con un id inexistente NO elimina nada` |
| B2.2 muta el array | `... NO mutan el array de entrada` (objetos congelados) |
| B3.1 `null` / JSON corrupto | `load devuelve [] si no hay nada guardado` y `...con JSON corrupto` |
| B3.2 falta `JSON.stringify` | `save serializa a JSON` |
| B3.3 ids duplicados | `createTask genera ids únicos por defecto` (200 ids) |
| B4.1 XSS | `SEGURIDAD: el título se trata como texto, nunca como HTML` |
| B4.2 `innerHTML +=` | Se evita por diseño con `replaceChildren`; **no hay test de rendimiento** |

## 10. Servidor MCP

### 10.1 Qué es

El *Model Context Protocol* (MCP) es un estándar para que un asistente de IA use **herramientas externas** (leer archivos, consultar GitHub...) a través de un servidor con una interfaz común. El cliente (Cursor, Claude...) descubre las herramientas y las invoca por JSON-RPC.

### 10.2 Servidor elegido y por qué esta versión

| Elemento | Valor |
|----------|-------|
| Servidor | `@modelcontextprotocol/server-filesystem` (acceso al sistema de archivos) |
| Versión fijada | **2025.8.21** |
| Instalación | Dependencia de desarrollo (no `npx`) |

- **La versión más reciente exige Node 24**; el entorno del proyecto usa Node 20.11, por eso se fijó una versión compatible.
- Se instala como dependencia local en lugar de usar `npx`: en este equipo `npx` falla con `ENOENT ... AppData\Roaming\npm`, y una dependencia fijada es además reproducible.

### 10.3 Configuración

[`.cursor/mcp.json`](../../.cursor/mcp.json):

```json
{
  "mcpServers": {
    "taskflow-filesystem": {
      "command": "node",
      "args": ["node_modules/@modelcontextprotocol/server-filesystem/dist/index.js", "."]
    }
  }
}
```

El servidor solo puede acceder a la carpeta indicada (`.`, el proyecto). Un test ([`test/mcp/config.test.js`](../../test/mcp/config.test.js)) comprueba que el JSON es válido, que el script existe y que no hay secretos escritos.

### 10.4 Verificación real

No basta con escribir la configuración: se verificó el servidor con un cliente MCP mínimo propio ([`tools/mcp/client.mjs`](../../tools/mcp/client.mjs)) que hace lo mismo que Cursor. `npm run mcp:verify` imprime (salida completa en [`resultados/mcp-verificacion.txt`](resultados/mcp-verificacion.txt)):

```text
Servidor: secure-filesystem-server 0.2.0 (protocolo 2024-11-05)
Herramientas (14): read_file, read_text_file, read_media_file, read_multiple_files, write_file,
edit_file, create_directory, list_directory, list_directory_with_sizes, directory_tree, move_file,
search_files, get_file_info, list_allowed_directories
...
Sandbox: leer fuera de la carpeta permitida BLOQUEADO (correcto)
```

Y 8 tests automáticos ([`test/mcp/filesystem.test.js`](../../test/mcp/filesystem.test.js)) forman parte de `npm test`: protocolo, herramientas esperadas, directorios permitidos, estructura de `public/js`, búsqueda, lectura, y **bloqueo de lectura y escritura fuera del proyecto**.

### 10.5 Hallazgos

| Hallazgo | Detalle |
|----------|---------|
| `search_files` busca por **subcadena en el nombre**, no por patrón glob | `*.test.js` y `**/*.test.js` devuelven *No matches found*; `.test.js` funciona. Se descubrió al verificar y se documenta para no perder tiempo |
| `search_files` **no busca dentro del contenido** | Para localizar, por ejemplo, todos los usos de `innerHTML` hace falta otra herramienta (búsqueda de texto del editor, `ripgrep` o el MCP de GitHub) |
| El servidor expone herramientas de **escritura** (`write_file`, `edit_file`, `move_file`) | Dentro del proyecto un asistente podría modificar archivos |

### 10.6 Seguridad

- El sandbox limita al proyecto; está verificado con tests.
- Revisar y **aprobar manualmente las llamadas** a herramientas de escritura en el cliente. No se ha verificado cómo gestiona Cursor esa aprobación: comprobarlo en *Settings → MCP* y no activar ejecución automática de herramientas de escritura.
- Nunca poner tokens en `mcp.json`: se pasan por variable de entorno (el test de secretos lo vigila).
- `.env` está en `.gitignore` y `.cursorignore`.

### 10.7 GitHub MCP (opcional)

Requiere un token personal, que **no debe compartirse ni escribirse en archivos**:

1. En GitHub: *Settings → Developer settings → Fine-grained tokens* con acceso solo al repositorio `taskflow` y permisos de **solo lectura** (*Contents* y *Pull requests*).
2. Guardarlo en una variable de entorno de tu sistema (por ejemplo `GITHUB_PAT`).
3. Añadir el servidor siguiendo la documentación oficial de `github/github-mcp-server` y comprobar en *Cursor Settings → MCP* que aparece en verde.

> No se configuró aquí porque requiere un token personal. Los pasos son orientativos: la documentación oficial no pudo consultarse (ver [02](02-flujo-cursor.md#21-qué-no-se-pudo-verificar)).

### 10.8 Consultas contextuales avanzadas

Consultas para ejecutar en Cursor con el MCP activo. Cada una indica cómo verificar la respuesta:

| # | Consulta | Cómo verificar |
|---|----------|----------------|
| Q1 | «Usando el MCP, muestra la estructura de `public/js` y explica la responsabilidad de cada capa» | Debe listar `domain`, `infra`, `state`, `ui`, `app.js`, `main.js` (coincide con `resultados/mcp-verificacion.txt`) |
| Q2 | «Lista los archivos de test del proyecto agrupados por tipo» | Debe coincidir con `search_files ".test.js"` (ver el archivo de verificación) |
| Q3 | «Lee `public/js/state/store.js` y `public/js/ui/view.js` y dime qué dependencias tiene cada uno» | `store` importa solo del dominio; `view` importa `filterTasks` y `getStats` del dominio. Contrastar con `grep -n "^import"` |
| Q4 | «¿Qué archivos tocaría añadir un filtro por prioridad?» | Dominio (`filterTasks`), estado (`store`), vista y HTML; contrastar con el paso 5 |

**Estado:** las consultas Q1 y Q2 se verificaron mediante el cliente MCP (los resultados están en `resultados/mcp-verificacion.txt`).

## 11. Cómo reproducirlo

```bash
npm install
npm run check          # lint + tipos + 131 tests + build
npm run test:coverage  # cobertura
npm run quality:mutation
npm run mcp:verify
npm run test:canary    # contra producción
```
