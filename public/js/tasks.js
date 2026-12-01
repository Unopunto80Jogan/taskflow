// Lógica pura de tareas: no usa el DOM ni LocalStorage, por lo que es fácil de probar.
//
// Estructura de una tarea:
// {
//   id: string,                       // identificador único
//   title: string,                    // texto de la tarea
//   completed: boolean,               // true si está completada
//   priority: "low"|"medium"|"high",  // prioridad
//   createdAt: number                 // marca de tiempo (ms)
// }

export const PRIORITIES = ["low", "medium", "high"];

function generateId() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Crea una tarea nueva. Lanza Error si el título está vacío. */
export function createTask(title, priority = "medium") {
  const clean = String(title).trim();
  if (!clean) throw new Error("La descripción no puede estar vacía.");
  return {
    id: generateId(),
    title: clean,
    completed: false,
    priority: PRIORITIES.includes(priority) ? priority : "medium",
    createdAt: Date.now(),
  };
}

export const toggleTask = (tasks, id) =>
  tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));

export const removeTask = (tasks, id) => tasks.filter((t) => t.id !== id);

export const clearCompleted = (tasks) => tasks.filter((t) => !t.completed);

/** filter: "all" | "pending" | "completed" */
export function filterTasks(tasks, filter) {
  if (filter === "pending") return tasks.filter((t) => !t.completed);
  if (filter === "completed") return tasks.filter((t) => t.completed);
  return tasks;
}

/** Calcula las estadísticas mostradas en el panel lateral. */
export function getStats(tasks) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  return {
    total,
    completed,
    pending: total - completed,
    progress: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}
