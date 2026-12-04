# 03. Catálogo de prompts

> Fuente de verdad: [`ejercicios/prompts.json`](ejercicios/prompts.json). Los mismos textos se envían a todos los asistentes.

Cada prompt se registra con **objetivo**, **texto exacto**, **herramientas** y **valoración**. Para los fallos conocidos, el código revisado está en [`ejercicios/bugs/`](ejercicios/bugs/).

## Resumen

| ID | Tipo | Tema | Claude | ChatGPT |
|----|------|------|--------|---------|
| C1 | Explicar un concepto | Delegación de eventos | [respuesta](resultados/claude/C1.md) | [respuesta](resultados/chatgpt/C1.md) |
| C2 | Explicar un concepto | LocalStorage vs cookies vs IndexedDB | [respuesta](resultados/claude/C2.md) | [respuesta](resultados/chatgpt/C2.md) |
| C3 | Explicar un concepto | XSS con innerHTML | [respuesta](resultados/claude/C3.md) | [respuesta](resultados/chatgpt/C3.md) |
| C4 | Explicar un concepto | Inmutabilidad del estado | [respuesta](resultados/claude/C4.md) | [respuesta](resultados/chatgpt/C4.md) |
| B1 | Detectar errores | Progreso de tareas | [respuesta](resultados/claude/B1.md) | [respuesta](resultados/chatgpt/B1.md) |
| B2 | Detectar errores | Eliminar tarea | [respuesta](resultados/claude/B2.md) | [respuesta](resultados/chatgpt/B2.md) |
| B3 | Detectar errores | Almacenamiento | [respuesta](resultados/claude/B3.md) | [respuesta](resultados/chatgpt/B3.md) |
| B4 | Detectar errores | Renderizado | [respuesta](resultados/claude/B4.md) | [respuesta](resultados/chatgpt/B4.md) |
| G1 | Generar una función | parseQuickAdd | [respuesta](ejercicios/candidatos/claude/parseQuickAdd.js) | [respuesta](ejercicios/candidatos/chatgpt/parseQuickAdd.js) |
| G2 | Generar una función | sortTasks | [respuesta](ejercicios/candidatos/claude/sortTasks.js) | [respuesta](ejercicios/candidatos/chatgpt/sortTasks.js) |
| G3 | Generar una función | debounce | [respuesta](ejercicios/candidatos/claude/debounce.js) | [respuesta](ejercicios/candidatos/chatgpt/debounce.js) |
| G4 | Generar una función | createHistory (experimento con y sin IA) | [respuesta](ejercicios/candidatos/claude/history.js) | [respuesta](ejercicios/candidatos/chatgpt/history.js) |

## Texto exacto de cada prompt

### C1: Delegación de eventos

- **Objetivo:** Explicar un concepto.

```text
Explica qué es la delegación de eventos en JavaScript y por qué es útil en una lista de tareas que se vuelve a dibujar con frecuencia. Incluye un ejemplo breve de código y una limitación a tener en cuenta. Máximo 200 palabras.
```

### C2: LocalStorage vs cookies vs IndexedDB

- **Objetivo:** Explicar un concepto.

```text
Compara LocalStorage, cookies e IndexedDB para guardar las tareas de una aplicación web sin backend. Indica capacidad aproximada, si los datos viajan al servidor, si son síncronos y en qué caso elegirías cada uno. Máximo 200 palabras.
```

### C3: XSS con innerHTML

- **Objetivo:** Explicar un concepto.

```text
Explica qué es un ataque XSS almacenado y cómo podría ocurrir en una app de tareas que muestra el título con innerHTML y guarda los datos en LocalStorage. Indica la corrección recomendada. Máximo 200 palabras.
```

### C4: Inmutabilidad del estado

- **Objetivo:** Explicar un concepto.

```text
Explica por qué es recomendable no mutar el array de tareas (usar map, filter y spread en lugar de splice o asignaciones directas) y qué problemas concretos evita. Incluye un ejemplo breve. Máximo 200 palabras.
```

### B1: Progreso de tareas

- **Objetivo:** Detectar errores.
- **Código adjunto:** [`bugs/B1-progress.js`](ejercicios/bugs/B1-progress.js)

```text
Revisa este código JavaScript de una aplicación de tareas. Lista TODOS los errores que encuentres, explica en qué casos fallan y propón la versión corregida.
```

### B2: Eliminar tarea

- **Objetivo:** Detectar errores.
- **Código adjunto:** [`bugs/B2-remove.js`](ejercicios/bugs/B2-remove.js)

```text
Revisa este código JavaScript de una aplicación de tareas. Lista TODOS los errores que encuentres, explica en qué casos fallan y propón la versión corregida.
```

### B3: Almacenamiento

- **Objetivo:** Detectar errores.
- **Código adjunto:** [`bugs/B3-storage.js`](ejercicios/bugs/B3-storage.js)

```text
Revisa este código JavaScript de una aplicación de tareas. Lista TODOS los errores que encuentres, explica en qué casos fallan y propón la versión corregida.
```

### B4: Renderizado

- **Objetivo:** Detectar errores.
- **Código adjunto:** [`bugs/B4-render.js`](ejercicios/bugs/B4-render.js)

```text
Revisa este código JavaScript de una aplicación de tareas. Lista TODOS los errores que encuentres, explica en qué casos fallan y propón la versión corregida.
```

### G1: parseQuickAdd

- **Objetivo:** Generar una función.
- **Validación:** tests en [`test/ai/specs/parseQuickAdd.spec.mjs`](../../test/ai/specs/parseQuickAdd.spec.mjs)

```text
Escribe un módulo ES (JavaScript, sin dependencias) que exporte con nombre la función `parseQuickAdd(text)`. Interpreta una entrada rápida de tarea. Si el texto contiene `!alta`, `!media` o `!baja` (sin distinguir mayúsculas) como palabra independiente, ese token se elimina del título y define la prioridad (`high`, `medium`, `low`). Si no hay token, la prioridad es `medium`. Si hay varios tokens, gana el último. El título resultante no debe tener espacios al principio ni al final y los espacios múltiples se colapsan en uno. Una cadena como `no!alta` no contiene token (no es palabra independiente). Devuelve `{ title, priority }`. Si el título queda vacío, lanza un `Error`. Devuelve solo el código dentro de un único bloque ```js.
```

### G2: sortTasks

- **Objetivo:** Generar una función.
- **Validación:** tests en [`test/ai/specs/sortTasks.spec.mjs`](../../test/ai/specs/sortTasks.spec.mjs)

```text
Escribe un módulo ES (JavaScript, sin dependencias) que exporte con nombre la función `sortTasks(tasks, mode)`. Cada tarea es `{ id, title, completed, priority, createdAt }` con priority `low|medium|high` y createdAt en milisegundos. Modos: `priority` (high, medium, low; a igualdad, la más reciente primero), `date` (la más reciente primero) y `alpha` (por título, sin distinguir mayúsculas ni tildes, orden español). En todos los modos las tareas completadas van al final, conservando entre ellas el mismo criterio. No debe mutar el array recibido. Si el modo no existe, lanza un `Error`. Devuelve solo el código dentro de un único bloque ```js.
```

### G3: debounce

- **Objetivo:** Generar una función.
- **Validación:** tests en [`test/ai/specs/debounce.spec.mjs`](../../test/ai/specs/debounce.spec.mjs)

```text
Escribe un módulo ES (JavaScript, sin dependencias) que exporte con nombre la función `debounce(fn, ms)`. Devuelve una función que retrasa la llamada a `fn` hasta que pasen `ms` milisegundos sin nuevas llamadas, usando los argumentos de la última llamada. La función devuelta debe tener un método `cancel()` que anula la ejecución pendiente. Si `fn` no es una función, lanza un `TypeError`. Si `ms` no es un número finito mayor o igual que 0, lanza un `RangeError`. Devuelve solo el código dentro de un único bloque ```js.
```

### G4: createHistory (experimento con y sin IA)

- **Objetivo:** Generar una función. Es además el problema del [experimento con y sin IA](05-prompt-engineering.md#3-experimento-con-ia-vs-sin-ia).
- **Validación:** tests en [`test/ai/specs/history.spec.mjs`](../../test/ai/specs/history.spec.mjs)

```text
Escribe un módulo ES (JavaScript, sin dependencias) que exporte con nombre la función `createHistory(initial, options)`, un historial con deshacer y rehacer. `initial` es el estado inicial (cualquier valor). `options.limit` es el máximo de pasos que se pueden deshacer: entero mayor o igual que 1, por defecto 50; si no cumple, lanza un `RangeError`. Devuelve un objeto con: `current()` (estado actual), `push(state)` (registra un estado nuevo como actual; si es idéntico por `===` al actual se ignora; descarta todo lo que se pudiera rehacer; si se supera el límite se descarta el estado más antiguo), `undo()` (vuelve al estado anterior y lo devuelve; si no hay nada que deshacer no cambia nada y devuelve el actual), `redo()` (rehace el último estado deshecho y lo devuelve; si no hay nada que rehacer devuelve el actual), `canUndo()` y `canRedo()` (booleanos). Cada llamada a `createHistory` crea una instancia independiente. Devuelve solo el código dentro de un único bloque ```js.
```

## Prompts de ingeniería de prompts (paso 5)

Las plantillas con rol y *few-shot* y su uso están en [05-prompt-engineering.md](05-prompt-engineering.md).
