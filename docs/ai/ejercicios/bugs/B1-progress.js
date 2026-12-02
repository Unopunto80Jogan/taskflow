// Calcula el porcentaje de tareas completadas (0-100).
function progressPercent(tasks) {
  let done = 0;
  for (let i = 0; i <= tasks.length; i++) {
    if (tasks[i].completed) done++;
  }
  return Math.round((done / tasks.length) * 100);
}
