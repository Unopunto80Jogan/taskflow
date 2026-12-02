const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
const collator = new Intl.Collator("es", { sensitivity: "base" });

const COMPARATORS = {
  priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.createdAt - a.createdAt,
  date: (a, b) => b.createdAt - a.createdAt,
  alpha: (a, b) => collator.compare(a.title, b.title),
};

/**
 * Ordena tareas sin mutar el array original; las completadas van siempre al final.
 * @param {Array<{id:string,title:string,completed:boolean,priority:string,createdAt:number}>} tasks
 * @param {"priority" | "date" | "alpha"} mode
 */
export function sortTasks(tasks, mode) {
  const compare = COMPARATORS[mode];
  if (!compare) throw new Error(`Modo de ordenación desconocido: ${mode}`);
  return [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed) || compare(a, b));
}
