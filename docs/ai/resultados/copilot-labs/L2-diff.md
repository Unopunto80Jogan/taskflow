<!-- Laboratorio L2 con GitHub Copilot | fecha: 2026-12-03 | salida de `git --no-pager diff -- public/` sin editar | modelo: no identificado (Copilot gratuito) | tiempo: 19 s -->

**Prompt usado** (igual que con Cursor): seleccionar la función `getStats` de `public/js/domain/tasks.js` y pedir

```text
Añade un bloque @example al JSDoc existente con una llamada y su resultado, sin cambiar el comportamiento ni el código.
```

**Diff resultante:**

```diff
diff --git a/public/js/domain/tasks.js b/public/js/domain/tasks.js
index 086f579..56d9e5e 100644
--- a/public/js/domain/tasks.js
+++ b/public/js/domain/tasks.js
@@ -191,6 +191,12 @@ export function updateTask(tasks, id, changes) {
  * Calcula las estadísticas del panel lateral.
  * @param {readonly Task[]} tasks
  * @returns {Stats}
+ * @example
+ * getStats([
+ *   { id: "1", title: "Preparar informe", completed: true, priority: "high", createdAt: 0 },
+ *   { id: "2", title: "Enviar informe", completed: false, priority: "medium", createdAt: 1 },
+ * ]);
+ * // { total: 2, completed: 1, pending: 1, progress: 50 }
  */
 export function getStats(tasks) {
   const total = tasks.length;
```

**Verificación posterior:** 0 líneas de código modificadas (solo 6 de comentario); el ejemplo se ejecutó y devuelve exactamente `{"total":2,"completed":1,"pending":1,"progress":50}`; `npm run check` en verde.
