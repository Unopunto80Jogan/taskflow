# 02. Flujo de trabajo con Cursor

## 1. Objetivo

Instalar y explorar Cursor, usar su chat contextual, la edición inline y el modo de cambios en varios archivos (Composer), y documentar atajos y mejoras de productividad sobre TaskFlow.

## 2. Estado y honestidad sobre las fuentes

| Elemento | Estado |
|----------|--------|
| Configuración del proyecto para Cursor (`.cursor/rules/taskflow.mdc`, `.cursorignore`) | Preparada y versionada |
| Guía y laboratorios con criterios de aceptación verificables | Preparados (apartado 6) |
| **Uso real de Cursor y registro de evidencias** | Completado para L1 a L3 con capturas; L4 no realizado por límite de uso (apartado 7) |
| Atajos de teclado | **No verificados** contra la documentación oficial (apartado 2.1) |

### 2.1 Qué no se pudo verificar

La documentación oficial de Cursor no pudo consultarse: las páginas redirigían de forma permanente a un dominio distinto del de Cursor, que no se siguió. Por ello:

- Los atajos del apartado 8 son **los habituales en versiones anteriores** y deben confirmarse en la propia aplicación.
- El formato de `.cursor/rules/*.mdc` es el conocido por versiones anteriores; si la versión instalada lo cambia, hay que ajustarlo en **Settings → Rules**.
- Los nombres de los modos pueden haber cambiado (Composer puede aparecer como *Agent*).

Cada vez que algo se confirme, se anota en las tablas de evidencias.

## 3. Instalación

1. Descargar Cursor desde su web oficial (<https://cursor.com>) e instalarlo.
2. Iniciar sesión (el plan gratuito basta para el ejercicio).
3. Si ofrece importar la configuración de VS Code (extensiones, atajos, tema), aceptar: el proyecto ya se usa con VS Code.
4. Abrir la carpeta del proyecto: `File → Open Folder` y elegir la carpeta donde clonaste `taskflow`.
5. Comprobar que el terminal integrado funciona:

```powershell
node --version
npm install
npm test
```

## 4. Contexto del proyecto para la IA

La IA rinde mucho mejor si conoce las reglas del proyecto sin que se las repitas en cada prompt. Se han preparado dos archivos:

| Archivo | Para qué sirve |
|---------|----------------|
| [`.cursor/rules/taskflow.mdc`](../../.cursor/rules/taskflow.mdc) | Reglas permanentes: arquitectura por capas, `textContent` en vez de `innerHTML`, comandos de verificación, convención de commits |
| [`.cursorignore`](../../.cursorignore) | Excluye de la indexación `node_modules`, el CSS generado, el lockfile y los `.env` |

**Por qué importa:** sin reglas, un asistente puede proponer `innerHTML` (riesgo de XSS) o mutar arrays, justo lo que el proyecto evita. Con la regla, el error se previene en origen en lugar de corregirse en revisión.

## 5. Los cuatro modos de trabajo

| Modo | Para qué | Riesgo principal | Cómo se mitiga |
|------|----------|------------------|----------------|
| **Chat contextual** | Preguntar sobre el código sin modificarlo | Respuestas plausibles pero incorrectas | Comprobar contra el código real |
| **Edición inline** | Cambio acotado en una selección | Cambiar más de lo pedido | Revisar el diff antes de aceptar |
| **Composer / Agent** | Cambios coordinados en varios archivos | Cambios amplios difíciles de revisar | Peticiones pequeñas, tests y `git diff` |
| **Autocompletado (Tab)** | Terminar código evidente | Aceptar sin leer | Leer cada sugerencia aceptada |

## 6. Laboratorios (se hacen en una rama de práctica)

Para no mezclar práctica con la entrega:

```bash
git checkout -b practica/cursor
```

Tras cada laboratorio, **el criterio de aceptación es siempre el mismo**: `npm run check` verde (lint, tipos, tests y build). Si no se cumple, el cambio no se acepta.

### L1. Chat contextual (solo lectura)

Abrir el chat y adjuntar como contexto `public/js/app.js`, `public/js/state/store.js`, `public/js/domain/tasks.js`, `public/js/infra/storage.js` y `public/js/ui/view.js`.

```text
¿Qué ocurre, paso a paso, desde que el usuario marca el checkbox de una tarea
hasta que se actualiza la pantalla? Indica los nombres de las funciones y el archivo de cada una.
```

**Criterio:** la respuesta cita, en este orden: el listener `change` de la lista en `app.js` (delegación de eventos) → `store.toggleTask(id)` en `state/store.js` → `toggleTask` de `domain/tasks.js` (devuelve un array nuevo) → `setState`, que llama a `storage.save` (`infra/storage.js`) si cambiaron las tareas → los suscriptores → `view.render` en `ui/view.js`. Se contrasta con el código real y se anota cualquier paso que invente o se salte.

### L2. Edición inline

Seleccionar la función `getStats` en `public/js/domain/tasks.js` (ya tiene JSDoc) y pedir:

```text
Añade un bloque @example al JSDoc existente con una llamada y su resultado, sin cambiar el comportamiento ni el código.
```

**Criterio:** el diff solo añade líneas de comentario (`git diff` sin cambios en líneas de código) y `npm run check` sigue verde.

### L3. Composer: cambio en varios archivos

```text
Añade un botón "Exportar JSON" en el panel de estadísticas que descargue las tareas actuales
como tasks.json. Debe estar en public/index.html, la lógica de serialización en
public/js/domain/tasks.js (función pura exportTasks) y el evento en public/js/app.js.
Añade tests de exportTasks en test/unit/. Respeta las reglas del proyecto.
```

**Criterio:** cambian los archivos indicados, existen tests nuevos de `exportTasks`, `npm run check` verde, el botón funciona en el navegador (`npm run serve:prod`, para probarlo con la CSP real) y no se usa `innerHTML` ni scripts o manejadores en línea.

### L4. Autocompletado

Escribir en `public/js/domain/tasks.js` el comentario `// Devuelve las tareas de prioridad alta pendientes` y observar la sugerencia.

**Criterio:** se anota si la sugerencia era correcta y si se editó antes de aceptarla.

## 7. Registro de evidencias

Una fila por laboratorio. No se rellena con suposiciones.

| Lab | Fecha | Modelo elegido en Cursor | Tiempo | ¿Cumplió el criterio? | Qué hubo que corregir | Captura (ruta en `docs/ai/capturas/`) |
|-----|-------|--------------------------|--------|----------------------|----------------------|----------------------------------------|
| L1 | 2026-12-03 | Grok 4.7 | 16 s | **Sí.** Cadena completa y correcta: `change` en `initApp` → `store.toggleTask` → `toggleTask` (dominio, array nuevo) → `setState` → `storage.save` → `view.render` | Nada. Todas las funciones, archivos y claves citados (`rowId`, `taskflow.tasks.v1`, `focusTask`, `buildTaskElement`, `getStats`) coinciden con el código. Añadió además el detalle del renderizado y la recuperación del foco, que el criterio no exigía | `capturas/L1-chat-1.png` y `capturas/L1-chat-2.png` (se tapó el bloque de cuenta del usuario) |
| L2 | 2026-12-03 | Grok 4.7 | 1 min 15 s | **Sí.** El diff añade 6 líneas de comentario (`@example`) y ninguna de código; `npm run check` en verde (240 tests); el ejemplo se ejecutó y devuelve exactamente `{ total: 2, completed: 1, pending: 1, progress: 50 }` | Nada | `capturas/L2-edicion.png` (se taparon las rutas del usuario) |
| L3 | 2026-12-03 | Grok 4.7 | 4 min | **Sí.** Modificó `index.html`, `domain/tasks.js`, `app.js` y añadió 4 tests (3 unitarios y 1 de integración): 244 tests, `npm run check` en verde. Probado en el navegador con la CSP real (`serve:prod`): descarga `tasks.json` con las 12 tareas (2 de ellas con `completed: true`) y también con el filtro «Completadas» activo (solo 2 visibles). Sin errores de CSP en la consola (solo un 404 de `favicon.ico`, ajeno) | Nada que corregir detectado al revisar el diff. Tras la tarea se alcanzó el límite de uso del plan | `capturas/L3-resultado.png` |
| L4 | 2026-12-03 | — | — | **No realizado.** El plan alcanzó su límite de uso tras L1 a L3 y ya no permitía escribir en la herramienta | — | — |

**Notas del registro** (2026-12-03):

- **Cambio de nombre**: durante la práctica, la web oficial de Cursor (`cursor.com`) anunciaba «Cursor is now Grok Build» y, en su blog, «Cursor is now a part of SpaceX» (21 de septiembre de 2026). Los menús, atajos y el modelo por defecto (Grok 4.7) pueden diferir de la documentación anterior; por eso los atajos de este documento siguen **sin verificar**.
- **Límite de uso**: el plan se agotó después de L3, así que L4 no pudo hacerse. Es un dato de la comparativa (apartado «Coste / límites del plan» de [06](06-reflexion.md)), no un fallo del experimento.
- **Interfaz**: el chat de la versión usada ya funciona como agente (muestra «Explored … files» y edita archivos); no se localizó un selector de modo separado.
- **Evidencias**: las capturas tienen tapados el nombre de la cuenta y las rutas del usuario.

## 8. Atajos de teclado (Windows)

> **No verificados contra la documentación actual.** Son los habituales en versiones anteriores. Confirmar cada uno en la aplicación (`Ctrl+K Ctrl+S` abre el editor de atajos) y marcar la última columna.

| Acción | Atajo habitual | Confirmado |
|--------|----------------|------------|
| Abrir el chat | `Ctrl+L` | ☐ |
| Edición inline sobre la selección | `Ctrl+K` | ☐ |
| Composer / Agent | `Ctrl+I` | ☐ |
| Aceptar sugerencia de Tab | `Tab` | ☐ |
| Paleta de comandos | `Ctrl+Shift+P` | ☐ |
| Editor de atajos | `Ctrl+K Ctrl+S` | ☐ |
| Ir a una línea | `Ctrl+G` | ☐ |

## 9. Buenas prácticas

1. **Pedir poco y comprobar siempre**: una petición, un diff, un test.
2. **Leer el diff antes de aceptar**, aunque haya sido sugerido con seguridad.
3. **No pegar secretos** en el chat: claves de API, tokens, `.env`.
4. **Commits pequeños** tras cada cambio aceptado, con mensaje propio y sin atribuciones automáticas.
5. **El criterio lo marcan los tests**, no la convicción del asistente.
