<!-- Laboratorio L1 con GitHub Copilot | fecha: 2026-12-03 | respuesta sin editar | modelo: no identificado (Copilot gratuito, selección del propio chat) | tiempo: unos segundos (no medido) -->

**Prompt usado** (las dos últimas líneas son idénticas a las del laboratorio con Cursor; la primera indica los archivos porque Copilot los veía en el IDE):

```text
Usa los archivos del proyecto: public/js/app.js, public/js/state/store.js, public/js/domain/tasks.js, public/js/infra/storage.js y public/js/ui/view.js.

¿Qué ocurre, paso a paso, desde que el usuario marca el checkbox de una tarea
hasta que se actualiza la pantalla? Indica los nombres de las funciones y el archivo de cada una.
```

**Respuesta de Copilot:**

initApp en app.js registra un listener para el evento change de la lista. Cuando cambia el checkbox, comprueba que el elemento tenga la clase .task-check y obtiene el identificador de su tarea con rowId, que busca la fila `<li>` más cercana.

Con ese identificador, llama a store.toggleTask(id), método del almacén definido en store.js.

toggleTask en el almacén delega el cambio a toggleTask(tasks, id), función de tasks.js. Esta crea un array nuevo y cambia completed de la tarea indicada, sin modificar el original.

El almacén pasa el nuevo array a setState. Esta actualiza el estado; como cambió la referencia de tasks, llama a storage.save(state.tasks) para persistirlo. save, definido en storage.js, serializa las tareas como JSON y las guarda en LocalStorage cuando está disponible.

Luego, setState notifica a sus suscriptores. En initApp, view.render se registró como suscriptor, así que se ejecuta con el estado actualizado.

render(state) en view.js vuelve a dibujar la lista según los filtros activos y actualiza los contadores y estadísticas. Para cada tarea visible, buildTaskElement(task, animate) establece el checkbox con task.completed y aplica al título el estilo de tarea completada si corresponde.

Al terminar el redibujado, el listener de change llama a view.focusTask(id, ".task-check") para devolver el foco al checkbox. Si el filtro activo hace que la tarea deje de estar visible, esa función no encuentra la fila y no mueve el foco.

---

**Contraste con el código real** (revisado después, línea a línea): todas las afirmaciones coinciden con `app.js:24, 40-45`, `tasks.js:78`, `store.js:58`, `storage.js:52-55`, `view.js:50` y `view.js:193`. El matiz final sobre el foco es correcto: `focusTask` usa `row?.querySelector(...)?.focus()`, que no falla si la fila no existe. No nombra `filterTasks`, `getStats` ni la clave `taskflow.tasks.v1`, que el criterio no exigía.
