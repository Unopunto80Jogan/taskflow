# 05. Ingeniería de prompts y experimentos

## 1. Objetivo

Definir roles y usar *few-shot prompting*, resolver un problema complejo comparando el enfoque con y sin IA, y ampliar TaskFlow con nuevos filtros, búsqueda y edición asistida.

## 2. Estado

| Apartado | Estado |
|----------|--------|
| Técnicas, plantillas y ejecutor del experimento de prompts (testeado) | Completado |
| Resultados del experimento de prompts con ChatGPT (3 variantes × 4 tareas) | Completado por la interfaz web (la API no estaba disponible): **empate 32/32** en las tres variantes |
| Problema complejo con IA (`createHistory`) | Completado: 13/13 tests con los tres asistentes |
| Problema complejo **sin IA** | **12/13** en 25 minutos |
| Ampliación de TaskFlow (filtro por prioridad, búsqueda, edición) | Completado y verificado |

## 3. Experimento con IA vs sin IA

### 3.1 Problema

**`createHistory`**: un historial con deshacer y rehacer (*undo/redo*) con límite de pasos, validación y ramas de rehacer descartadas al registrar un estado nuevo. Es un problema típico de estado en aplicaciones reales y tiene casos límite suficientes (límite, valores idénticos, instancias independientes) para que los tests distingan una solución buena de una aparente. Especificación: prompt `G4` de [`prompts.json`](ejercicios/prompts.json). Tests: [`test/ai/specs/history.spec.mjs`](../../test/ai/specs/history.spec.mjs) (13 casos).

### 3.2 Protocolo

| Regla | Enfoque con IA | Enfoque sin IA |
|-------|----------------|----------------|
| Especificación | La misma (prompt G4) | La misma |
| Herramientas | Asistente de IA | Solo documentación (MDN) y los tests; **sin autocompletado de IA** |
| Medidas | Tests superados en el primer intento, nº de intentos, tiempo | Ídem |
| Criterio de calidad | Los mismos tests + la rúbrica del apartado 3.4 | Ídem |
| Dónde se entrega | `candidatos/claude/history.js` (y `chatgpt/` si se ejecuta la API) | `candidatos/manual/history.js` |

Instrucciones detalladas para la parte manual: [`candidatos/manual/README.md`](ejercicios/candidatos/manual/README.md).

### 3.3 Resultados

| Medida | Con IA (Claude) | Con IA (ChatGPT web) | Con IA (Copilot) | Sin IA |
|--------|-----------------|------------------|------------------|----------------|
| Tests superados | **13 / 13** | **13 / 13** | **13 / 13** | **12 / 13** |
| ¿A la primera? | Sí (una sola ejecución de los tests) | Sí (una sola respuesta, sin iterar) | Sí (una sola respuesta, sin iterar) | No se anotó el resultado de la primera ejecución; no llegó a 13/13 |
| Ejecuciones de los tests | 1 | 1 | 1 | Al menos 30 (cifra aproximada) |
| Tiempo | **No medido** | **No medido** | **No medido** | **25 minutos** |
| Control negativo (referencia) | 7 / 13 con una implementación incorrecta a propósito | | | |

**El test que falla en la solución manual**: `createHistory("a", { limit: 0 })` debe lanzar `RangeError`. El código manual usa `options.limit || 50`, y como `0` es un valor «falsy» se sustituye por `50` en silencio. El operador `??` (que solo sustituye `null` y `undefined`) lo habría evitado. Los tres asistentes evitaron el problema (`??`, comparación con `undefined` o valor por defecto del parámetro, que solo actúa con `undefined`). El resto de la lógica (índice, descarte de la rama de rehacer, límite de pasos) es correcta y pasa los 12 casos restantes.

**Cómo se resolvió**: la lógica se resolvió paso a paso, buscando las equivalencias de sintaxis de JavaScript que faltaban. Hubo dudas en todos los pasos y los tests se ejecutaron unas 30 veces.

> **Limitaciones**: (1) una sola persona y un solo problema: **no permite generalizar**. (2) La comparación no es entre iguales: la solución manual se resuelve sin ayuda y con la sintaxis de JavaScript aún en aprendizaje, así que el 12/13 y los 25 minutos miden también ese contexto y no solo el problema. (3) El tiempo de los asistentes no se midió, aunque la respuesta tarda segundos. (4) La solución de Claude se obtuvo conociendo los tests, así que no es a ciegas. (5) El número de ejecuciones de la solución manual es aproximado.
>
> **Lectura honesta**: con IA se obtuvo 13/13 sin iteraciones y en segundos; sin IA, 12/13 tras 25 minutos y unas 30 ejecuciones. La diferencia de velocidad es muy grande, pero el valor del ejercicio manual está en lo que enseña: el fallo de `|| 50` es típico de quien no tiene presentes las particularidades de JavaScript (los valores «falsy»), y detectarlo exige **conocer el lenguaje**. En este experimento los asistentes no lo cometieron, pero con una sola ejecución cada uno no se puede afirmar que nunca lo hagan. La IA acelera, pero quien revisa debe poder reconocer esa clase de errores.

### 3.4 Rúbrica de calidad (más allá de los tests)

Se puntúa de 0 a 2 leyendo ambas soluciones:

| Criterio | Qué se mira |
|----------|-------------|
| Legibilidad | Nombres, estructura, tamaño de las funciones |
| Robustez | Validación de parámetros y casos límite no cubiertos por los tests |
| Mutación | ¿Muta estructuras compartidas por error? ¿Hay estado compartido entre instancias? |
| Documentación | JSDoc o comentarios útiles |

**Resultado** (detalle y justificación en [`rubrica-autor.md`](resultados/rubrica-autor.md)):

| Solución | Legibilidad | Robustez | Mutación | Documentación | Total /8 |
|----------|:-----------:|:--------:|:--------:|:-------------:|:--------:|
| Claude | 2 | 2 | 2 | 2 | 8 |
| ChatGPT | 2 | 2 | 2 | 1 | 7 |
| Copilot | 2 | 2 | 2 | 0 | 6 |
| Manual | 2 | 1 | 2 | 1 | 6 |

La diferencia entre las soluciones está en la documentación y, en la manual, en la robustez (`|| 50` convierte `limit: 0` en 50). La mutación empata a 2: ninguna comparte estado entre instancias.

### 3.5 Observaciones del enfoque con IA

- **Ventaja clara**: la solución salió completa, con validación y JSDoc, en una sola iteración. Los 13 casos pasaron sin retoques.
- **Riesgo real**: pasar los tests no prueba que sea correcta. Por eso existe el control negativo y la rúbrica: un 13/13 solo vale si los tests son buenos (ver la prueba de mutación en el [documento 04](04-refactorizacion-y-mcp.md#82-prueba-de-mutación)).
- **Lo que la IA no resuelve**: decidir *qué* debe hacer el historial. Esas decisiones (el límite, ignorar valores idénticos, descartar el futuro) estaban ya en la especificación; una especificación ambigua da soluciones plausibles pero distintas.

## 4. Roles y few-shot prompting

### 4.1 Técnicas

| Técnica | Qué es | Cuándo ayuda |
|---------|--------|--------------|
| **Rol** (mensaje de sistema) | Fijar quién es el asistente y qué criterios aplica | Tareas con criterios de calidad implícitos (seguridad, estilo) |
| **Contexto y restricciones** | Decir qué se puede y qué no (sin dependencias, sin mutar) | Evita soluciones que no encajan en el proyecto |
| **Formato de salida** | Pedir "solo código en un bloque `js`" | Permite automatizar: el código se extrae y se prueba solo |
| **Few-shot** | Dar ejemplos entrada→salida | Cuando el comportamiento es difícil de describir y fácil de ilustrar |
| **Contrato primero** | Dar los criterios de aceptación como tests o casos | Reduce la ambigüedad y permite verificar |
| **Iterar con el error** | Pegar el fallo real del test y pedir corrección | Más eficaz que pedir "revísalo" sin datos |

### 4.2 Plantillas

**Rol de revisor de seguridad**

```text
Eres un revisor de seguridad de aplicaciones web. Revisa el siguiente código buscando XSS, inyección
de HTML y fugas de datos. Para cada hallazgo indica: línea, riesgo, cómo se explota en una frase y la corrección.
Si no hay hallazgos, dilo explícitamente en lugar de inventar. Código:
<código>
```

**Few-shot para mensajes de commit** (Conventional Commits)

```text
Escribe el mensaje de commit en español con el formato "tipo(ámbito): descripción", en presente y sin punto final.

Cambio: se añade la validación de longitud máxima del título.
Mensaje: feat(validacion): limita el título a 120 caracteres

Cambio: se corrige que removeTask eliminaba la última tarea si el id no existía.
Mensaje: fix(tasks): no elimina nada si el id no existe

Cambio: <tu diff o descripción>
Mensaje:
```

**Especificación con criterios de aceptación** (la usada para las funciones nuevas)

```text
Rol: ingeniero senior de JavaScript. Respeta la arquitectura por capas del proyecto (dominio puro, sin DOM).
Historia: como usuario quiero buscar tareas por texto para encontrarlas rápido.
Criterios de aceptación:
1. La búsqueda ignora mayúsculas y tildes ("arbol" encuentra "Árbol").
2. Con varias palabras deben aparecer TODAS en el título, en cualquier orden.
3. Una búsqueda vacía o solo con espacios no filtra nada.
4. Se combina con el filtro de estado y el de prioridad (se cumplen todos a la vez).
5. No modifica el array recibido.
Entrega: la función pura y los tests que demuestren cada criterio.
```

### 4.3 Experimento de variantes (ejecutable)

Se compara la misma tarea con tres variantes, puntuadas con los mismos tests:

| Variante | Contenido |
|----------|-----------|
| `zero-shot` | Solo la tarea |
| `rol` | Mensaje de sistema de ingeniero senior + la tarea |
| `few-shot` | Rol + 2 o 3 ejemplos entrada→salida |

Configuración en [`variants.json`](ejercicios/variants.json). Garantías de validez, comprobadas por tests ([`test/ai/variants.test.js`](../../test/ai/variants.test.js)):

- Los ejemplos *few-shot* **no coinciden literalmente con ningún caso de los tests de evaluación**: si coincidieran, regalarían la respuesta y falsearían el experimento.
- Cada tarea tiene ejemplos, y la construcción de los prompts es determinista.

```powershell
npm run ai:experiment:dry                                  # muestra los prompts de cada variante, sin llamar a la API (gratis)
$env:OPENAI_API_KEY = "sk-..."                             # tu clave, solo en esta terminal
node tools/ai-compare/run-experiment.mjs --only=G1,G4     # 3 variantes x 2 tareas = 6 llamadas
npm run ai:score                                           # puntúa chatgpt-zero-shot, chatgpt-rol y chatgpt-few-shot
```

**Resultados** (ChatGPT por la interfaz web, un chat nuevo por prompt; los prompts de las variantes `rol` y `few-shot` se generaron con `npm run ai:experiment:dry`, y la variante `zero-shot` es la misma que la del banco principal):

| Variante | parseQuickAdd | sortTasks | debounce | history | Total |
|----------|---------------|-----------|----------|---------|-------|
| zero-shot | 8/8 | 7/7 | 4/4 | 13/13 | **32/32** |
| rol | 8/8 | 7/7 | 4/4 | 13/13 | **32/32** |
| few-shot | 8/8 | 7/7 | 4/4 | 13/13 | **32/32** |

**Conclusión: empate. En estas cuatro tareas, ni el rol ni los ejemplos mejoraron la nota.** Era previsible: el enunciado base ya es muy preciso (nombres, tipos de error, casos límite) y deja poco margen de mejora, y la nota máxima ya se alcanzaba sin ayuda (efecto techo). Con una muestra de 4 tareas y una sola ejecución por variante no se puede afirmar que el rol o los ejemplos no sirvan: solo que **aquí no hicieron falta**.

Sí se observaron diferencias en el código, aunque todas pasaron los tests:

- Con **rol**, ChatGPT cambió de estrategia en `parseQuickAdd`: comprobaba los caracteres vecinos con `\p{L}` en lugar de usar una expresión regular con `(?=\s|$)`.
- Con **rol** y con **few-shot**, `push` de `createHistory` devolvió `undefined`, mientras que en `zero-shot` devolvía el estado actual. El enunciado no especifica el valor de retorno de `push`, de ahí que ambas opciones pasen.

Esas diferencias no afectan a la nota porque el banco no comprueba esos detalles. Para que el experimento fuera concluyente harían falta tareas más ambiguas, varias ejecuciones por variante (la interfaz web no permite fijar la temperatura) y un evaluador independiente.

## 5. Ampliación de TaskFlow: filtros, búsqueda y edición

### 5.1 Qué se añadió

| Función | Comportamiento |
|---------|----------------|
| **Filtro por prioridad** | Alta, Media, Baja o Todas; se combina con el filtro de estado |
| **Búsqueda** | Por texto en el título, sin distinguir tildes ni mayúsculas; varias palabras deben aparecer todas |
| **Contador** | «Mostrando X de Y tareas», anunciado a lectores de pantalla (`aria-live`) |
| **Limpiar filtros** | Aparece solo si hay filtros activos; devuelve el foco a la búsqueda |
| **Edición inline** | Título y prioridad; validación con mensaje dentro del editor; **Escape** cancela; el foco se conserva |
| **Mensajes de lista vacía** | Distinguen «aún no tienes tareas» de «ninguna tarea coincide con los filtros» |

### 5.2 Cómo se construyó (método asistido y verificado)

1. **Criterios de aceptación** primero (plantilla del apartado 4.2).
2. **Dominio puro** (`filterTasks` con criterios, `matchesQuery`, `normalizeSearchText`, `updateTask`) con sus tests unitarios.
3. **Estado** (`criteria`, `editingId`, acciones de edición) con tests unitarios.
4. **Vista y eventos**, con tests de integración sobre el `index.html` real.
5. **Verificación**: tests, tipos, lint, prueba de mutación y comprobación en Chrome real.

### 5.3 Decisiones de diseño

| Decisión | Motivo |
|----------|--------|
| Los filtros **no se guardan** en LocalStorage | Son un estado de la vista; al reabrir es más predecible empezar sin filtros |
| Cambiar cualquier filtro **cancela la edición** | La fila editada podría desaparecer o cambiar de sitio |
| Solo un editor abierto a la vez | Evita estados ambiguos y simplifica el foco |
| `updateTask` **rechaza** una prioridad inexistente | Cambiarla en silencio a `medium` ocultaría un error de programación |
| Sin *debounce* en la búsqueda | La lista es pequeña; añadirlo complicaría los tests y la accesibilidad sin beneficio |
| Etiquetas que envuelven al campo en el editor | Evita ids repetidos al clonar la plantilla y es accesible por construcción |

### 5.4 Verificación

| Comprobación | Resultado |
|--------------|-----------|
| Tests unitarios | 70 |
| Tests de integración de la aplicación (`index.html` real + app completa en jsdom) | 41 (más 9 de la política de seguridad, ver [04](04-refactorizacion-y-mcp.md#85-cabeceras-de-seguridad-endurecimiento-añadido-tras-el-paso-4)) |
| Prueba de mutación | **30 / 30** fallos introducidos, detectados |
| Cobertura (`public/js`) | 100 % líneas, 96,7 % ramas, 99,3 % funciones |
| Navegador real (Chrome) | Búsqueda, prioridad, limpiar filtros, editor, error de validación, foco y persistencia correctos |

### 5.5 Incidentes durante el trabajo

Quedan registrados porque ilustran riesgos reales de trabajar con herramientas automáticas:

| Incidente | Qué ocurrió | Cómo se detectó | Lección |
|-----------|-------------|-----------------|---------|
| Escape Unicode convertido | Una herramienta de edición reescribió `̀-ͯ` como los caracteres reales: funcionaba pero era ilegible | Un mutante de la prueba de mutación quedó «obsoleto» (no encontraba su texto) | La prueba de mutación valida también las propias pruebas |
| Expresión regular corrompida | Un `sed` interpretó `\u` como una orden y dejó `[0300-036f]`, que además borraba dígitos | Se revisó la línea resultante tras la sustitución y se corrigió antes de ejecutar nada más | Verificar siempre la salida de una sustitución automática |
| Comando con comillas | Un bloque con apóstrofos dentro de un script de shell falló sin ejecutar nada | El error era explícito | Escribir contenido largo con herramientas de archivo, no con *heredocs* |

## 6. Prompts usados en este paso

| ID | Prompt | Dónde |
|----|--------|-------|
| G4 | Especificación de `createHistory` | [`prompts.json`](ejercicios/prompts.json), [03](03-prompts.md) |
| Variantes | Rol y few-shot para G1 a G4 | [`variants.json`](ejercicios/variants.json) |
| Plantillas | Revisor de seguridad, few-shot de commits, historia con criterios | Apartado 4.2 |
