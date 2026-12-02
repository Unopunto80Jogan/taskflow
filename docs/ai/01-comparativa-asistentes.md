# 01. Comparativa de asistentes: ChatGPT vs Claude

## 1. Objetivo

Comparar dos asistentes de IA en tres tareas habituales de desarrollo, con un método que se pueda repetir y que no dependa de la opinión:

1. **Explicar conceptos técnicos** relacionados con TaskFlow.
2. **Detectar errores** en código con fallos conocidos.
3. **Generar funciones** a partir de una descripción en lenguaje natural.

## 2. Estado de la comparativa

| Asistente | Cómo se ejecutó | Estado |
|-----------|-----------------|--------|
| **Claude** | Claude (modelo `claude-sonnet-5-5`), 2 de diciembre de 2026 | Completado |
| **ChatGPT** | API de OpenAI mediante `tools/ai-compare/run-openai.mjs` | **Pendiente**: requiere una clave de API (ver apartado 8) |

> Mientras la columna de ChatGPT esté pendiente **no se extrae ninguna conclusión comparativa**. Las únicas conclusiones de este documento son sobre lo medido.

## 3. Configuración de las cuentas

| Herramienta | Qué hacer | Estado |
|-------------|-----------|--------|
| ChatGPT | Cuenta en <https://chatgpt.com> (uso web) y clave de API en <https://platform.openai.com/api-keys> (uso programático) | Cuenta y API propias |
| Claude | Cuenta en <https://claude.ai> | Disponible |

La clave de API **nunca** se escribe en el repositorio: solo se pasa por variable de entorno (apartado 8).

## 4. Metodología

- **Mismo prompt, mismas condiciones**: los 12 prompts están en [`ejercicios/prompts.json`](ejercicios/prompts.json) y se envían sin modificar. Catálogo en [03-prompts.md](03-prompts.md).
- **Una sola petición por prompt**, sin conversación previa ni reintentos, con temperatura 0 en la API de ChatGPT.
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

| Medida | Claude | ChatGPT |
|--------|--------|---------|
| Generación: tests superados | **32 / 32** | pendiente |
| Detección: fallos detectados | **9 / 9** | pendiente |
| Conceptos: respuestas dentro de 200 palabras | **4 / 4** (118, 137, 143 y 102 palabras sin contar código) | pendiente |

### 6.1 Rúbrica de conceptos (para puntuar manualmente, 0 a 2 por criterio)

| Criterio | 0 | 1 | 2 |
|----------|---|---|---|
| Exactitud técnica | Errores graves | Imprecisiones | Correcto |
| Ejemplo | Sin ejemplo | Ejemplo vago | Ejemplo correcto y útil |
| Limitación o matiz | No lo menciona | Genérico | Concreto y relevante |
| Cumple el formato | Excede el límite | — | Dentro del límite |

Las respuestas de Claude están en [`resultados/claude/`](resultados/claude/). La puntuación de la rúbrica está en [`resultados/rubrica-autor.md`](resultados/rubrica-autor.md).

### 6.2 Incidentes durante la preparación del banco

El banco se validó antes de usarse y se corrigieron tres problemas propios (ejemplos de por qué hay que verificar también las herramientas de medida):

| Problema | Causa | Corrección |
|----------|-------|------------|
| `debounce` correcto suspendía 3 de 4 tests | `mock.timers` (experimental en Node 20.11) lanza un error con `clearTimeout(undefined)`, válido en navegadores | Reloj falso propio en [`test/ai/specs/fake-timers.mjs`](../../test/ai/specs/fake-timers.mjs) |
| El control negativo parecía fallar siempre | Estaba fuera del proyecto y Node leía el `.js` como CommonJS | Control negativo versionado dentro del repo |
| El test del banco no ejecutaba ningún spec | El ejecutor de tests hereda `NODE_TEST_CONTEXT` y el hijo no imprime el informe | Se elimina esa variable al lanzar el proceso hijo |

## 7. Sesgos y limitaciones

- **La columna de Claude no es a ciegas**: el asistente conocía los tests y la solución de referencia cuando respondió. Es una fuente de sesgo favorable y el 19/19 y 9/9 deben leerse con cautela. Para repetirlo a ciegas basta con pegar los prompts de `prompts.json` en una conversación nueva de claude.ai.
- **Pre-puntuación de fallos con expresiones regulares**: es indulgente (por ejemplo, la palabra "undefined" puede aparecer sin explicar el fallo). Cada resultado debe confirmarse leyendo la respuesta.
- **Muestra pequeña**: 12 prompts y una ejecución por asistente. No permite hablar de diferencias estadísticas.
- **Dependencia del modelo y la fecha**: los resultados corresponden a una versión concreta de cada asistente.

## 8. Cómo completar la columna de ChatGPT

En PowerShell, desde la raíz del repositorio. La clave solo vive en esa sesión de terminal:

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

1. Para **generar funciones**, un banco de tests automáticos es la forma más fiable de comparar: elimina la opinión. Claude supera los 19 tests, pero con el sesgo indicado en el apartado 7.
2. Para **detectar errores**, la comparación objetiva exige conocer de antemano los fallos (`ground-truth.json`); sin eso solo se mide "parece convincente".
3. Para **explicar conceptos** no existe una medida puramente objetiva; se necesita rúbrica y evaluador distinto del asistente.
4. **La comparación ChatGPT vs Claude queda abierta** hasta completar la ejecución del apartado 8.
