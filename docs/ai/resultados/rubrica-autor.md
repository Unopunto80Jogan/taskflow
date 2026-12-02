# Hoja de puntuación (rúbricas)

Hoja de puntuación de las rúbricas, rellenada al leer las respuestas. El límite de palabras se midió con un script.

**Cómo puntuar:** 0, 1 o 2 en cada criterio, según las tablas de [01 (apartado 6.1)](../01-comparativa-asistentes.md#61-rúbrica-de-conceptos-para-puntuar-manualmente-0-a-2-por-criterio) y [05 (apartado 3.4)](../05-prompt-engineering.md#34-rúbrica-de-calidad-más-allá-de-los-tests). Consejo: lee las tres respuestas a la misma pregunta seguidas, sin mirar de qué asistente es cada una si puedes (están en [`claude/`](claude/), [`chatgpt/`](chatgpt/) y [`copilot/`](copilot/)).

## A. Conceptos (C1 a C4)

Criterios: **Exac.** exactitud técnica · **Ejem.** ejemplo correcto y útil · **Limit.** limitación o matiz concreto · **Form.** formato (≤ 200 palabras; ya medido: 2 en todos).

| Prompt | Asistente | Palabras | Exac. | Ejem. | Limit. | Form. | Total /8 |
|--------|-----------|---------:|:-----:|:-----:|:------:|:-----:|:--------:|
| C1 | Claude | 118 | | | | 2 | |
| C1 | ChatGPT | 126 | | | | 2 | |
| C1 | Copilot | 92 | | | | 2 | |
| C2 | Claude | 137 | | | | 2 | |
| C2 | ChatGPT | 173 | | | | 2 | |
| C2 | Copilot | 143 | | | | 2 | |
| C3 | Claude | 143 | | | | 2 | |
| C3 | ChatGPT | 127 | | | | 2 | |
| C3 | Copilot | 74 | | | | 2 | |
| C4 | Claude | 102 | | | | 2 | |
| C4 | ChatGPT | 141 | | | | 2 | |
| C4 | Copilot | 123 | | | | 2 | |

> Notas para puntuar (sin dar la nota): en **C2**, ¿la respuesta indica de verdad capacidad, si viaja al servidor, si es síncrono y cuándo elegir cada una? En **C1** y **C3/C4**, ¿el ejemplo de código funcionaría tal cual? En **C4** (XSS), ¿el matiz va más allá de «usa textContent»?

## B. Calidad de `createHistory` (más allá de los tests)

Código en [`candidatos/`](../ejercicios/candidatos/): `claude/`, `chatgpt/`, `copilot/` y `manual/` (la manual). Los cuatro pasan los tests (la manual, 12/13), así que aquí se puntúa lo que los tests no miden. Puntúa 0 a 2.

| Solución | Legibilidad | Robustez | Mutación | Documentación | Total /8 |
|----------|:-----------:|:--------:|:--------:|:-------------:|:--------:|
| Claude | | | | | |
| ChatGPT | | | | | |
| Copilot | | | | | |
| Manual | | | | | |

> Notas para puntuar: **Robustez** = validación de parámetros y casos límite que los tests no cubren (por ejemplo, qué pasa con `limit: 0`, `NaN` o `null`). **Mutación** = ¿se modifica algún array compartido o hay estado común entre instancias? **Documentación** = comentarios o JSDoc útiles. Compara también qué devuelve `push` en cada una (el enunciado no lo especifica).

## C. Cómo pasar los resultados a los documentos

Las puntuaciones se trasladan a los apartados 6.1 de `01` y 3.4 de `05`, y las conclusiones se ajustan **solo a lo que dicen estos números**. Si algún total sale empatado, se indica así.
