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

| Documento | Estado |
|-----------|--------|
| Estructura inicial | Completada (paso 1) |
| Resto de documentos | Se completan en los pasos 2 a 5 |

## Cómo reproducir las comprobaciones

```bash
npm install
npm run check     # lint + tipos + tests + build
```
