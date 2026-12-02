# 02. Flujo de trabajo con Cursor

## 1. Objetivo

Instalar y explorar Cursor, usar su chat contextual, la edición inline y el modo de cambios en varios archivos (Composer), y documentar atajos y mejoras de productividad sobre TaskFlow.

## 2. Estado y honestidad sobre las fuentes

| Elemento | Estado |
|----------|--------|
| Configuración del proyecto para Cursor (`.cursor/rules/taskflow.mdc`, `.cursorignore`) | Preparada y versionada |
| Guía y laboratorios con criterios de aceptación verificables | Preparados (apartado 6) |
| **Uso real de Cursor y registro de evidencias** | **Pendiente: se realiza en el equipo local** (apartado 7) |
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

Tras cada laboratorio, **el criterio de aceptación es siempre el mismo**: `npm test` verde y `npm run build` sin errores. Si no se cumple, el cambio no se acepta.

### L1. Chat contextual (solo lectura)

Abrir el chat y adjuntar `public/js/app.js` y `public/js/tasks.js` como contexto.

```text
¿Qué ocurre, paso a paso, desde que el usuario marca el checkbox de una tarea
hasta que se actualiza la pantalla? Indica los nombres de las funciones y el archivo de cada una.
```

**Criterio:** la respuesta cita `change` → `toggleTask` → `update` → `saveTasks` → `render`. Se contrasta con el código real.

### L2. Edición inline

Seleccionar la función `getStats` en `public/js/tasks.js` y pedir:

```text
Añade comentarios JSDoc completos con @param y @returns, sin cambiar el comportamiento.
```

**Criterio:** el diff solo añade comentarios (`git diff` sin cambios en líneas de código) y `npm test` sigue verde.

### L3. Composer: cambio en varios archivos

```text
Añade un botón "Exportar JSON" en el panel de estadísticas que descargue las tareas actuales
como tasks.json. Debe estar en public/index.html, la lógica de serialización en public/js/tasks.js
(función pura exportTasks) y el evento en public/js/app.js. Añade tests de exportTasks en test/.
Respeta las reglas del proyecto.
```

**Criterio:** cambian los 4 archivos indicados, existen tests nuevos de `exportTasks`, `npm test` verde, el botón funciona en el navegador y no se usa `innerHTML`.

### L4. Autocompletado

Escribir en `tasks.js` el comentario `// Devuelve las tareas de prioridad alta pendientes` y observar la sugerencia.

**Criterio:** se anota si la sugerencia era correcta y si se editó antes de aceptarla.

## 7. Registro de evidencias

Una fila por laboratorio. No se rellena con suposiciones.

| Lab | Fecha | Modelo elegido en Cursor | Tiempo | ¿Cumplió el criterio? | Qué hubo que corregir | Captura (ruta en `docs/ai/capturas/`) |
|-----|-------|--------------------------|--------|----------------------|----------------------|----------------------------------------|
| L1 | | | | | | |
| L2 | | | | | | |
| L3 | | | | | | |
| L4 | | | | | | |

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
