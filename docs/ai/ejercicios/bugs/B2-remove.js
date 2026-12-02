// Elimina la tarea con el id indicado y devuelve la lista resultante.
function removeTask(tasks, id) {
  const index = tasks.findIndex((t) => t.id == id);
  tasks.splice(index, 1);
  return tasks;
}
