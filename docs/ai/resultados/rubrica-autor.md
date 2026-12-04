# Hoja de puntuación (rúbricas)

Puntuación de las rúbricas de la comparativa de asistentes, hecha al leer las respuestas ([`claude/`](claude/), [`chatgpt/`](chatgpt/) y [`copilot/`](copilot/)). El límite de palabras se midió con un script; el resto es valoración propia.

**Escala:** 0, 1 o 2 en cada criterio, según las tablas de [01 (apartado 6.1)](../01-comparativa-asistentes.md#61-rúbrica-de-conceptos-para-puntuar-manualmente-0-a-2-por-criterio) y [05 (apartado 3.4)](../05-prompt-engineering.md#34-rúbrica-de-calidad-más-allá-de-los-tests).

## A. Conceptos (C1 a C4)

Criterios: **Exac.** exactitud técnica · **Ejem.** ejemplo correcto y útil · **Limit.** limitación o matiz concreto · **Form.** formato (≤ 200 palabras; medido: 2 en todos).

| Prompt | Asistente | Palabras | Exac. | Ejem. | Limit. | Form. | Total /8 |
|--------|-----------|---------:|:-----:|:-----:|:------:|:-----:|:--------:|
| C1 | Claude | 118 | 2 | 2 | 2 | 2 | **8** |
| C1 | ChatGPT | 126 | 2 | 1 | 1 | 2 | **6** |
| C1 | Copilot | 92 | 2 | 2 | 1 | 2 | **7** |
| C2 | Claude | 137 | 2 | 2 | 2 | 2 | **8** |
| C2 | ChatGPT | 173 | 2 | 2 | 1 | 2 | **7** |
| C2 | Copilot | 143 | 2 | 2 | 2 | 2 | **8** |
| C3 | Claude | 143 | 2 | 2 | 2 | 2 | **8** |
| C3 | ChatGPT | 127 | 2 | 2 | 1 | 2 | **7** |
| C3 | Copilot | 74 | 2 | 2 | 2 | 2 | **8** |
| C4 | Claude | 102 | 2 | 2 | 2 | 2 | **8** |
| C4 | ChatGPT | 141 | 1 | 1 | 1 | 2 | **5** |
| C4 | Copilot | 123 | 2 | 2 | 2 | 2 | **8** |

| Asistente | Total conceptos (máx. 32) |
|-----------|:-------------------------:|
| Claude | **32** |
| Copilot | **31** |
| ChatGPT | **25** |

**Por qué se puntuó así lo que no es 2** (las respuestas completas están en las carpetas):

- **C1 ChatGPT**: el ejemplo usa `event.target.classList.contains(...)` y `parentElement.remove()`, que falla si el botón contiene un icono u otro elemento interno; la limitación («comprobar qué elemento generó el evento») es genérica. **C1 Copilot**: dice que no todos los eventos burbujean, pero no cita ninguno.
- **C2 ChatGPT**: no da un matiz concreto más allá de que LocalStorage bloquea el hilo.
- **C3 ChatGPT** (inmutabilidad): no menciona que la copia es superficial; las otras dos sí lo señalan o lo acotan.
- **C4 ChatGPT** (XSS): el ejemplo `<script>alert(...)</script>` **no se ejecuta** al insertarlo con `innerHTML` (los navegadores no ejecutan scripts insertados así; sí lo hacen manejadores como `onerror`). Es una imprecisión y deja el ejemplo sin valor demostrativo.

> **Sesgo a tener en cuenta:** la columna de Claude no es a ciegas (conocía los tests y el contexto del proyecto), y quien puntúa vio de qué asistente era cada respuesta. Una diferencia de uno o dos puntos no es concluyente con 4 preguntas y un solo intento.

## B. Calidad de `createHistory` (más allá de los tests)

Código en [`candidatos/`](../ejercicios/candidatos/): `claude/`, `chatgpt/`, `copilot/` y `manual/` (la manual). Los cuatro pasan los tests (la manual, 12/13), así que aquí se puntúa lo que los tests no miden.

| Solución | Legibilidad | Robustez | Mutación | Documentación | Total /8 |
|----------|:-----------:|:--------:|:--------:|:-------------:|:--------:|
| Claude | 2 | 2 | 2 | 2 | **8** |
| ChatGPT | 2 | 2 | 2 | 1 | **7** |
| Copilot | 2 | 2 | 2 | 0 | **6** |
| Manual | 2 | 1 | 2 | 1 | **6** |

**Justificación:**

- **Robustez**: Claude, ChatGPT y Copilot rechazan `limit: 0` y los no enteros. ChatGPT usa `??`, así que `limit: null` se toma como «no indicado» (aceptable); Copilot compara con `undefined`, de modo que `null` lanza error. La solución manual usa `options.limit || 50`: `limit: 0` se sustituye por 50 en silencio (es el test que falla); por eso 1 y no 2, ya que sí valida enteros y valores negativos.
- **Mutación**: ninguna comparte estado entre instancias ni modifica el array que recibe; todas mutan solo sus arrays internos.
- **Documentación**: Claude documenta con JSDoc el parámetro `limit` y su valor por defecto; ChatGPT y la solución manual tienen comentarios en los pasos clave; Copilot no tiene ninguno.
- **Valor devuelto de `push`**: ChatGPT y Copilot devuelven el estado actual; Claude y la solución manual no devuelven nada (el enunciado no lo especifica).

## C. Dónde se usan estas puntuaciones

Las puntuaciones se trasladan a los apartados 6.1 de [`01`](../01-comparativa-asistentes.md) y 3.4 de [`05`](../05-prompt-engineering.md), y las conclusiones se ajustan **solo a lo que dicen estos números**. Con una sola ejecución por asistente y prompt, las diferencias pequeñas (un punto) no permiten afirmar que un asistente sea mejor que otro.
