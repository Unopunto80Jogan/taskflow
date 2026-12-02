// CONTROL NEGATIVO: implementación incorrecta a propósito. Debe suscitar fallos en los tests.
export function sortTasks(tasks,mode){ return tasks.sort((a,b)=>a.title.localeCompare(b.title)); }
