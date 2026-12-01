import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createTask, toggleTask, removeTask, clearCompleted, filterTasks, getStats,
} from "../public/js/tasks.js";

test("createTask crea una tarea válida con id único", () => {
  const a = createTask("  Estudiar  ", "high");
  const b = createTask("Otra");
  assert.equal(a.title, "Estudiar");
  assert.equal(a.priority, "high");
  assert.equal(a.completed, false);
  assert.equal(b.priority, "medium");
  assert.notEqual(a.id, b.id);
});

test("createTask rechaza títulos vacíos", () => {
  assert.throws(() => createTask("   "), /vacía/);
});

test("createTask corrige prioridades inválidas", () => {
  assert.equal(createTask("x", "urgente").priority, "medium");
});

test("toggle, remove, clearCompleted y filtros", () => {
  const t1 = createTask("uno");
  const t2 = createTask("dos");
  let tasks = toggleTask([t1, t2], t1.id);
  assert.equal(tasks[0].completed, true);
  assert.equal(filterTasks(tasks, "completed").length, 1);
  assert.equal(filterTasks(tasks, "pending")[0].id, t2.id);
  assert.equal(filterTasks(tasks, "all").length, 2);
  assert.equal(clearCompleted(tasks).length, 1);
  assert.equal(removeTask(tasks, t2.id).length, 1);
});

test("getStats calcula totales y progreso", () => {
  assert.deepEqual(getStats([]), { total: 0, completed: 0, pending: 0, progress: 0 });
  const t = [createTask("a"), createTask("b"), createTask("c"), createTask("d")];
  const s = getStats(toggleTask(t, t[0].id));
  assert.deepEqual(s, { total: 4, completed: 1, pending: 3, progress: 25 });
});
