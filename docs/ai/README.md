# IA aplicada al desarrollo: TaskFlow

Documentación de la Fase 2: integración de herramientas de inteligencia artificial en el flujo de desarrollo de TaskFlow.

## Índice

| Documento | Contenido | Paso del ejercicio |
|-----------|-----------|--------------------|
| [01-comparativa-asistentes.md](01-comparativa-asistentes.md) | Comparativa ChatGPT vs Claude con prompts, resultados y conclusiones | 2 |
| [02-flujo-cursor.md](02-flujo-cursor.md) | Flujo de trabajo con Cursor: chat, edición inline, Composer y atajos | 3 |
| [03-prompts.md](03-prompts.md) | Catálogo de prompts usados, con entrada, salida y valoración | 2, 3, 5 |
| [04-refactorizacion-y-mcp.md](04-refactorizacion-y-mcp.md) | Refactorización, validaciones, JSDoc y servidores MCP | 4 |
| [05-prompt-engineering.md](05-prompt-engineering.md) | Roles, few-shot, experimento con y sin IA y nuevas funcionalidades | 5 |
| [06-reflexion.md](06-reflexion.md) | Riesgos, beneficios y comparación Copilot vs Cursor | 5 |

## Principios de trabajo

1. **Todo lo que la IA produce se verifica**: ningún cambio sugerido se acepta sin tests que lo respalden.
2. **Los resultados son reales**: cada tabla de resultados procede de una ejecución documentada; lo que aún no se ha probado figura como *pendiente*.
3. **Reproducible**: cada experimento indica el comando o los pasos exactos para repetirlo.
4. **Control de calidad automático**: lint, comprobación de tipos, tests unitarios, tests de integración y tests canary (ver `package.json`).

## Estado de la documentación

| Paso | Documento | Estado |
|------|-----------|--------|
| 1 | Estructura de docs/ai | Completado |
| 2 | 01-comparativa-asistentes y 03-prompts | Banco de pruebas completado y ejecutado con **Claude, ChatGPT (web) y Copilot**: los tres obtienen 32/32 y 9/9. La API de OpenAI no se pudo usar (cuentas sin saldo). **Rúbricas puntuadas a mano** (conceptos: Claude 32, Copilot 31, ChatGPT 25 sobre 32; `createHistory`: 8, 7, 6 y 6 sobre 8) |
| 3 | 02-flujo-cursor | Guía, reglas de proyecto y laboratorios completados: **L1 a L3 hechos y verificados** con capturas; **L4 no realizado** por límite de uso del plan |
| 4 | 04-refactorizacion-y-mcp | Refactorización, validaciones, JSDoc, calidad (tests, mutación, canary, CI) y MCP verificados. **Uso del MCP dentro de Cursor no realizado** (el servidor se verificó con un cliente MCP propio) |
| 5 | 05-prompt-engineering y 06-reflexion | Ampliación de TaskFlow (filtro por prioridad, búsqueda, edición), experimento de prompts (empate 32/32), solución manual sin IA (12/13 en 25 min) y comparación Copilot vs Cursor completados. Rúbricas manuales en `resultados/rubrica-autor.md` |

## Cómo reproducir las comprobaciones

```bash
npm install
npm test          # 428 tests: unitarios, integración, banco de IA, documentación, MCP y herramientas
npm run ai:score  # puntuación objetiva de los asistentes
```
