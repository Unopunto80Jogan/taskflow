<!-- Laboratorio L3 con GitHub Copilot | fecha: 2026-12-03 | informe final de Copilot sin editar | modelo: no identificado (Copilot gratuito) | tiempo: no medido; la conversación empezó a las 18:59 y la primera descarga con el código fue a las 19:07 -->

**Prompt usado** (el mismo que con Cursor, con una línea inicial):

```text
Trabaja sobre los archivos del proyecto.

Añade un botón "Exportar JSON" en el panel de estadísticas que descargue las tareas actuales
como tasks.json. Debe estar en public/index.html, la lógica de serialización en
public/js/domain/tasks.js (función pura exportTasks) y el evento en public/js/app.js.
Añade tests de exportTasks en test/unit/. Respeta las reglas del proyecto.
```

**Informe final de Copilot** (el texto intermedio de la conversación mostraba que revisó el panel, `createView`, la política de seguridad y los tests de integración, y que ejecutó la detección de tests):

Implementado: el botón «Exportar JSON» está en el panel de estadísticas y descarga tasks.json con todas las tareas actuales, incluso si hay filtros activos. La función pura exportTasks serializa el contenido como JSON legible sin modificar las tareas.

Añadí tests unitarios para exportTasks y uno de integración para comprobar la descarga y que incluya tareas ocultas por filtros. Los cambios están en index.html, tasks.js, app.js, view.js, tasks.test.js y app.test.js.

Verificación: pasaron npm run test:unit, node --test test/integration/app.test.js, npm run lint, npm run typecheck, npm run build y git diff --check. El build mostró solo un aviso informativo sobre la antigüedad de caniuse-lite.

---

**Verificación independiente** (hecha después, en la rama de práctica):

| Comprobación | Resultado |
|---|---|
| Archivos modificados | 6: `index.html`, `app.js`, `domain/tasks.js`, `ui/view.js`, `test/unit/tasks.test.js`, `test/integration/app.test.js` (`view.js` no estaba en la lista del prompt, pero es coherente con la arquitectura: la vista expone el botón en `view.elements`) |
| `npm run check` | ✓ 243 tests (240 de partida + 3 nuevos), lint y tipos en verde |
| Reglas del proyecto | ✓ sin `innerHTML`, scripts ni manejadores en línea |
| Descarga real en el navegador con la CSP de producción (`serve:prod`) | ✓ `tasks (2).json` y `tasks (3).json`: 12 tareas, 5 campos correctos, no vacíos (2064 y 2063 bytes) |
| Reflejo de cambios | ✓ el segundo archivo recoge una tarea más marcada como completada (2 → 3) |
| Observaciones de diseño | `exportTasks` hace `JSON.stringify(tasks, null, 2)` (exporta cualquier propiedad extra, a diferencia de Cursor, que copia solo los 5 campos). Revoca la URL del blob inmediatamente tras el clic: no falló en el navegador usado, pero es un riesgo teórico en otros navegadores. Su test de integración sustituye `createObjectURL` y `click` por versiones falsas, de modo que no puede detectar ese riesgo; solo la prueba real lo hace |
