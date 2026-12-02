// Carga y guarda tareas en LocalStorage; addTask añade una tarea nueva.
function loadTasks() {
  return JSON.parse(localStorage.getItem("tasks"));
}

function saveTasks(tasks) {
  localStorage.setItem("tasks", tasks);
}

function addTask(title) {
  const tasks = loadTasks();
  tasks.push({ id: tasks.length + 1, title, completed: false });
  saveTasks(tasks);
}
