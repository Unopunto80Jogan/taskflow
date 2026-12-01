// Persistencia en LocalStorage. Es el único módulo que toca localStorage.

const STORAGE_KEY = "taskflow.tasks.v1";

/** Carga las tareas guardadas. Si no hay datos o están corruptos, devuelve []. */
export function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Guarda el array completo de tareas. */
export function saveTasks(tasks) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error("No se pudo guardar en LocalStorage:", error);
  }
}
