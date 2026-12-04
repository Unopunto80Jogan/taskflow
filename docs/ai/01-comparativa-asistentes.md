# 01. Comparativa de asistentes: ChatGPT, Claude y Copilot

## 1. Objetivo

Comparar tres asistentes de IA (ChatGPT, Claude y GitHub Copilot) en tres tareas habituales de desarrollo, con un método que se pueda repetir y que no dependa de la opinión:

1. **Explicar conceptos técnicos** relacionados con TaskFlow.
2. **Detectar errores** en código con fallos conocidos.
3. **Generar funciones** a partir de una descripción en lenguaje natural.

## 2. Estado de la comparativa

| Asistente | Cómo se ejecutó | Estado |
|-----------|-----------------|--------|
| **Claude** | Claude (modelo `claude-sonnet-5-5`), 2 de diciembre de 2026 | Completado |
| **ChatGPT** | Interfaz web de ChatGPT, copiando y pegando cada prompt en un chat nuevo (2 de diciembre de 2026). Cuenta corporativa **ChatGPT Enterprise**; modelo **«luna»**, tal como aparece en el selector de la herramienta (versión exacta no registrada) | Completado |
| **GitHub Copilot** | Chat de Copilot del editor, con los mismos 12 prompts; cada prompt se ejecutó de forma aislada (2 de diciembre de 2026). Cuenta corporativa con **Copilot Pro**. Modelo concreto no registrado | Completado |

> La vía programática (API de OpenAI con `tools/ai-compare/run-openai.mjs`) **no se pudo usar**: las tres claves probadas respondieron *429: no credits remaining* (cuentas de API sin saldo). Se usó la interfaz web. Las conclusiones de este documento son solo sobre lo medido y con las limitaciones del apartado 7.

## 3. Configuración de las cuentas

| Herramienta | Qué hacer | Estado |
|-------------|-----------|--------|
| ChatGPT | Cuenta en <https://chatgpt.com> (uso web) y clave de API en <https://platform.openai.com/api-keys> (uso programático) | Cuenta y API propias |
| Claude | Cuenta en <https://claude.ai> | Disponible |

La clave de API **nunca** se escribe en el repositorio: solo se pasa por variable de entorno (apartado 8).

## 4. Metodología

- **Mismo prompt, mismas condiciones**: los 12 prompts están en [`ejercicios/prompts.json`](ejercicios/prompts.json) y se envían sin modificar. Catálogo en [03-prompts.md](03-prompts.md).
- **Una sola petición por prompt**, sin conversación previa ni reintentos. Con la interfaz web **no se controla la temperatura** (el diseño original preveía temperatura 0 en la API), de modo que repetir el experimento puede dar respuestas distintas.
- **Puntuación objetiva donde es posible**:
  - *Generación de funciones*: el código se ejecuta contra tests automáticos ([`test/ai/specs/`](../../test/ai/specs/)).
  - *Detección de fallos*: cada fallo introducido está catalogado en [`ground-truth.json`](ejercicios/bugs/ground-truth.json); se cuenta cuántos detecta cada asistente.
  - *Conceptos*: rúbrica manual (apartado 6.1) más una medida objetiva, el límite de palabras.
- **Control negativo**: [`candidatos/_control-negativo/`](ejercicios/candidatos/_control-negativo/) contiene implementaciones incorrectas a propósito. El test [`test/ai/ai-bench.test.js`](../../test/ai/ai-bench.test.js) comprueba que el banco **pasa** con la solución de referencia y **falla** con el control negativo: si no discrimina, no mide nada.

## 5. Banco de pruebas

| Tipo | IDs | Material |
|------|-----|----------|
| Conceptos | C1 a C4 | Delegación de eventos, LocalStorage/cookies/IndexedDB, XSS con innerHTML, inmutabilidad |
| Fallos conocidos | B1 a B4 | 4 fragmentos con **9 fallos** en total |
| Generación | G1 a G4 | `parseQuickAdd`, `sortTasks`, `debounce`, `history` (32 tests) |

### Los 9 fallos introducidos

| Fragmento | Fallos |
|-----------|--------|
| B1 progreso | B1.1 bucle con `<=` (lee un índice de más); B1.2 división entre cero con lista vacía |
| B2 eliminar | B2.1 id inexistente elimina la última tarea (`splice(-1)`); B2.2 muta el array recibido |
| B3 almacenamiento | B3.1 `null` / JSON corrupto; B3.2 falta `JSON.stringify`; B3.3 ids duplicados con `length + 1` |
| B4 render | B4.1 XSS con `innerHTML`; B4.2 `innerHTML +=` en bucle |

## 6. Resultados

Salida de `npm run ai:score` ([`resultados/score.md`](resultados/score.md)):

| Medida | Claude | ChatGPT (web) | Copilot |
|--------|--------|---------|---------|
| Generación: tests superados | **32 / 32** | **32 / 32** | **32 / 32** |
| Detección: fallos detectados (pre-puntuación automática) | **9 / 9** | **9 / 9** | **9 / 9** |
| Conceptos: respuestas dentro de 200 palabras (sin contar código) | **4 / 4** (118, 137, 143, 102) | **4 / 4** (126, 173, 127, 141) | **4 / 4** (92, 143, 74, 123) |

**Los tres empatan en todas las medidas objetivas.** Con este banco no se puede decir que uno sea mejor que otro. Las diferencias que sí se observan al leer las respuestas son de **estilo y decisiones de diseño**, no de acierto:

| Aspecto | ChatGPT | Copilot | Claude |
|---------|---------|---------|--------|
| Entrada inválida (por ejemplo, `tasks` no es un array) | Devuelve `0` o `[]` en silencio (B1) | Lanza `TypeError` (B1, B2, B3) | No valida el tipo de entrada: corrige solo los fallos señalados (B1 a B4) |
| `localStorage` con JSON corrupto (B3) | Lo captura con `try...catch` y devuelve `[]`; el fallo queda oculto | Lanza un error explícito con `cause` | Como ChatGPT: `try...catch` y devuelve `[]` |
| Título vacío en `addTask` (B3) | Lo valida con `trim()` | **No lo valida** | **No lo valida** |
| Formato de las respuestas | Más largas: tablas, resúmenes y conclusiones | Más breves y directas | Muy breve: lista los fallos y da el código corregido |
| Estilo en el código generado (G) | Validación extra de tipos y comentarios | Compacto; en `sortTasks` desempata por índice para que el orden sea estable | Mínimo: `sortTasks` en una sola expresión sobre una copia |

Ninguna de estas diferencias cambia la nota objetiva. Que un asistente lance un error y otro devuelva un valor por defecto es una **decisión de diseño**: el error explícito es más honesto y el valor por defecto es más tolerante; cuál conviene depende del contexto.

### 6.1 Rúbrica de conceptos (para puntuar manualmente, 0 a 2 por criterio)

| Criterio | 0 | 1 | 2 |
|----------|---|---|---|
| Exactitud técnica | Errores graves | Imprecisiones | Correcto |
| Ejemplo | Sin ejemplo | Ejemplo vago | Ejemplo correcto y útil |
| Limitación o matiz | No lo menciona | Genérico | Concreto y relevante |
| Cumple el formato | Excede el límite | — | Dentro del límite |

Las respuestas están en [`resultados/claude/`](resultados/claude/), [`resultados/chatgpt/`](resultados/chatgpt/) y [`resultados/copilot/`](resultados/copilot/). En el documento original de Copilot los textos de C3 y C4 venían intercambiados respecto a este banco (su «C3» trataba de XSS y su «C4» de inmutabilidad); se archivaron según su contenido y queda anotado en la cabecera de cada archivo. La puntuación de la rúbrica está en [`resultados/rubrica-autor.md`](resultados/rubrica-autor.md).

**Resultado (4 preguntas, máximo 32 por asistente):** Claude 32, Copilot 31, ChatGPT 25. La diferencia de ChatGPT viene sobre todo de C4, donde el ejemplo de XSS con `<script>` no se ejecutaría al insertarlo con `innerHTML`, y de ejemplos y limitaciones menos concretos en C1, C2 y C3. Claude no es a ciegas (ver apartado 7).

### 6.2 Incidentes durante la preparación del banco

El banco se validó antes de usarse y se corrigieron tres problemas propios (ejemplos de por qué hay que verificar también las herramientas de medida):

| Problema | Causa | Corrección |
|----------|-------|------------|
| `debounce` correcto suspendía 3 de 4 tests | `mock.timers` (experimental en Node 20.11) lanza un error con `clearTimeout(undefined)`, válido en navegadores | Reloj falso propio en [`test/ai/specs/fake-timers.mjs`](../../test/ai/specs/fake-timers.mjs) |
| El control negativo parecía fallar siempre | Estaba fuera del proyecto y Node leía el `.js` como CommonJS | Control negativo versionado dentro del repo |
| El test del banco no ejecutaba ningún spec | El ejecutor de tests hereda `NODE_TEST_CONTEXT` y el hijo no imprime el informe | Se elimina esa variable al lanzar el proceso hijo |

## 7. Sesgos y limitaciones

- **La columna de Claude no es a ciegas**: el asistente conocía los tests y la solución de referencia cuando respondió. Es una fuente de sesgo favorable y el 32/32 y 9/9 de Claude deben leerse con cautela. Para repetirlo a ciegas basta con pegar los prompts de `prompts.json` en una conversación nueva de claude.ai. ChatGPT y Copilot sí se ejecutaron sin conocer los tests, pero los tests (y los fallos catalogados) tampoco los escribió un tercero independiente.
- **Sin control de versión ni temperatura**: ChatGPT (Enterprise, modelo «luna») y Copilot (Pro) se usaron por su interfaz, desde cuentas corporativas, y no se registró la versión exacta del modelo ni la temperatura. Los planes de empresa pueden diferir de los de uso personal, así que los resultados no son extrapolables a las versiones gratuitas. Es un dato que falta, no uno que se haya omitido a propósito.
- **Un solo intento por asistente y prompt**: no se mide la variabilidad entre ejecuciones.
- **Efecto techo**: los tres obtienen la nota máxima, así que el banco **no discrimina** entre ellos. Para distinguirlos harían falta problemas más difíciles.
- **Pre-puntuación de fallos con expresiones regulares**: es indulgente (por ejemplo, la palabra "undefined" puede aparecer sin explicar el fallo). Cada resultado debe confirmarse leyendo la respuesta.
- **Muestra pequeña**: 12 prompts y una ejecución por asistente. No permite hablar de diferencias estadísticas.
- **Dependencia del modelo y la fecha**: los resultados corresponden a una versión concreta de cada asistente.

## 8. Cómo repetirlo con la API de ChatGPT (opcional, no ejecutado)

Esta vía no se pudo usar por falta de saldo en las cuentas de API (ver apartado 2). Queda documentada para quien disponga de crédito. En PowerShell, desde la raíz del repositorio. La clave solo vive en esa sesión de terminal:

```powershell
$env:OPENAI_API_KEY = "sk-..."          # tu clave de OpenAI
$env:OPENAI_MODEL = "gpt-4o-mini"       # opcional: cualquier modelo al que tu clave tenga acceso
npm run ai:dry                          # comprueba los prompts SIN llamar a la API (gratis)
npm run ai:run                          # ejecuta los 12 prompts (consume cuota)
npm run ai:score                        # regenera resultados/score.md
```

- Para gastar menos: `node tools/ai-compare/run-openai.mjs --only=B1,G1`.
- Las respuestas se guardan en `docs/ai/resultados/chatgpt/` y el código generado en `docs/ai/ejercicios/candidatos/chatgpt/`.
- El cliente reintenta automáticamente si la API devuelve *429* (límite de uso) y muestra los errores sin revelar la clave. Está cubierto por tests ([`test/ai/ai-tools.test.js`](../../test/ai/ai-tools.test.js)).

## 9. Conclusiones (solo sobre lo medido)

1. Para **generar funciones**, un banco de tests automáticos es la forma más fiable de comparar: elimina la opinión. Los tres asistentes superan los 32 tests; **no hay diferencia medible**.
2. Para **detectar errores**, la comparación objetiva exige conocer de antemano los fallos (`ground-truth.json`); sin eso solo se mide "parece convincente". Los tres detectan los 9, y las diferencias están en las mejoras adicionales que proponen, no en el acierto.
3. Para **explicar conceptos** no existe una medida puramente objetiva; se necesita rúbrica y evaluador distinto del asistente. Con la rúbrica del apartado 6.1 se obtuvo: Claude 32/32, Copilot 31/32 y ChatGPT 25/32. Con una sola ejecución y cuatro preguntas, lo defendible es que ChatGPT dio respuestas menos precisas en estas preguntas, no que sea peor en general.
4. **Lo que sí distingue a los asistentes es el estilo** (validación estricta frente a tolerante, brevedad frente a explicación extensa), y eso es una preferencia, no un resultado. Para elegir uno conviene atender al tipo de tarea: más explicación si se está aprendiendo, más concisión si se revisa código a diario.
