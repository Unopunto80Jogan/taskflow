# Solución manual (sin IA)

Implementación de `createHistory` escrita **sin ayuda de ninguna IA**, para el experimento de [`05-prompt-engineering.md`](../../../05-prompt-engineering.md#3-experimento-con-ia-vs-sin-ia).

## Condiciones

1. Especificación: el prompt `G4` de [`prompts.json`](../../prompts.json) (también en [`03-prompts.md`](../../../03-prompts.md)).
2. Con cronómetro. Reglas: sin asistentes de IA, sin autocompletado de IA (Copilot y Cursor Tab desactivados) y sin copiar de otras soluciones. Se pudo consultar documentación (MDN) y ejecutar los tests.
3. El código está en `docs/ai/ejercicios/candidatos/manual/history.js`, con `export function createHistory(initial, options) { ... }`.
4. Los tests de la especificación se ejecutaron tantas veces como hizo falta, anotando cuántas:

```bash
node tools/ai-compare/score.mjs
```

## Registro

| Dato | Valor |
|------|-------|
| Fecha | 2026-12-02 |
| Tiempo total | 25 minutos. **No llegó a pasar todos los tests:** se detuvo con 12/13 |
| Número de ejecuciones de los tests | Al menos 30 (cifra aproximada) |
| Tests superados en la primera ejecución | No se anotó |
| Resultado final (`npm run ai:score`) | 12/13. Falla `limit: 0`, porque `options.limit \|\| 50` convierte 0 en 50 en vez de lanzar `RangeError` (`??` lo habría evitado) |
| Dificultades | La lógica se resolvió paso a paso, buscando las equivalencias de sintaxis de JavaScript que faltaban. Hubo dudas en todos los pasos |

> Esta carpeta solo contiene la solución escrita a mano: no se incluye ninguna solución de ejemplo para no falsear el experimento.
