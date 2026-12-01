// Punto de entrada: conecta el estado, el DOM y LocalStorage.
import { loadTasks, saveTasks } from "./storage.js";
import {
  createTask,
  toggleTask,
  removeTask,
  clearCompleted,
  filterTasks,
  getStats,
} from "./tasks.js";

// --- Estado ---------------------------------------------------------
let tasks = loadTasks();
let currentFilter = "all";

// --- Referencias al DOM --------------------------------------------
const $ = (selector) => document.querySelector(selector);
const form = $("#task-form");
const input = $("#task-input");
const prioritySelect = $("#task-priority");
const formError = $("#form-error");
const list = $("#task-list");
const emptyState = $("#empty-state");
const template = $("#task-template");
const filterButtons = document.querySelectorAll("[data-filter]");

const PRIORITY_LABEL = { low: "Baja", medium: "Media", high: "Alta" };
const PRIORITY_CLASS = {
  low: "text-green-600",
  medium: "text-amber-600",
  high: "text-red-600",
};

// --- Renderizado ----------------------------------------------------
function render() {
  const visible = filterTasks(tasks, currentFilter);

  list.replaceChildren(...visible.map(buildTaskElement));
  emptyState.hidden = visible.length > 0;

  filterButtons.forEach((btn) => {
    const active = btn.dataset.filter === currentFilter;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  const stats = getStats(tasks);
  $("#stat-total").textContent = stats.total;
  $("#stat-pending").textContent = stats.pending;
  $("#stat-completed").textContent = stats.completed;
  $("#stat-progress").textContent = `${stats.progress}%`;
}

function buildTaskElement(task) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.id = task.id;
  node.dataset.priority = task.priority;

  const checkbox = node.querySelector(".task-check");
  checkbox.checked = task.completed;
  checkbox.setAttribute("aria-label", `Completar: ${task.title}`);

  const title = node.querySelector(".task-title");
  title.textContent = task.title; // textContent evita inyección de HTML (XSS)
  if (task.completed) title.classList.add("line-through", "text-slate-400");

  const priority = node.querySelector(".task-priority");
  priority.textContent = PRIORITY_LABEL[task.priority];
  priority.classList.add(PRIORITY_CLASS[task.priority]);

  node.querySelector(".task-delete").setAttribute("aria-label", `Eliminar: ${task.title}`);
  return node;
}

function update(newTasks) {
  tasks = newTasks;
  saveTasks(tasks);
  render();
}

// --- Eventos --------------------------------------------------------
form.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const task = createTask(input.value, prioritySelect.value);
    formError.hidden = true;
    input.removeAttribute("aria-invalid");
    update([task, ...tasks]);
    form.reset();
    input.focus();
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
  }
});

// Delegación de eventos: un solo listener para todas las tareas
list.addEventListener("change", (event) => {
  if (!event.target.matches(".task-check")) return;
  update(toggleTask(tasks, event.target.closest(".task").dataset.id));
});

list.addEventListener("click", (event) => {
  const button = event.target.closest(".task-delete");
  if (!button) return;
  update(removeTask(tasks, button.closest(".task").dataset.id));
});

filterButtons.forEach((btn) =>
  btn.addEventListener("click", () => {
    currentFilter = btn.dataset.filter;
    render();
  })
);

$("#clear-completed").addEventListener("click", () => update(clearCompleted(tasks)));

// --- Inicio ---------------------------------------------------------
render();
