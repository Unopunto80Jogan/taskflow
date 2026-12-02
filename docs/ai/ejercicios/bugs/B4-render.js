// Pinta las tareas en la lista de la página.
function renderTasks(tasks) {
  const list = document.querySelector("#task-list");
  list.innerHTML = "";
  tasks.forEach((task) => {
    list.innerHTML += `<li class="task">${task.title}</li>`;
  });
}
