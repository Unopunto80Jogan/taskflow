#!/usr/bin/env node
/**
 * Prueba de mutación manual: introduce un fallo concreto en el código, ejecuta los tests y exige que FALLEN.
 * Si un test no detecta el fallo ("mutante superviviente"), esa parte del código no está bien protegida.
 *
 * Uso: node tools/quality/mutation-smoke.mjs
 * Seguridad: cada archivo se restaura siempre (también si se interrumpe con Ctrl+C).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { listTestFiles } from "./test-files.mjs";

const MUTANTS = [
  { name: "removeTask elimina las que NO coinciden", file: "public/js/domain/tasks.js", find: "tasks.filter((task) => task.id !== id)", to: "tasks.filter((task) => task.id === id)" },
  { name: "toggleTask no invierte el estado", file: "public/js/domain/tasks.js", find: "completed: !task.completed } : task", to: "completed: task.completed } : task" },
  { name: "getStats divide entre cero", file: "public/js/domain/tasks.js", find: "progress: total === 0 ? 0 : Math.round((completed / total) * 100)", to: "progress: Math.round((completed / total) * 100)" },
  { name: "filtro pending devuelve las completadas", file: "public/js/domain/tasks.js", find: 'if (status === "pending" && task.completed) return false;', to: 'if (status === "pending" && !task.completed) return false;' },
  { name: "el filtro de prioridad se ignora", file: "public/js/domain/tasks.js", find: 'if (priority !== "all" && task.priority !== priority) return false;', to: "" },
  { name: "la búsqueda no quita las tildes", file: "public/js/domain/tasks.js", find: '.replace(/[\\u0300-\\u036f]/g, "")', to: "" },
  { name: "la búsqueda exige solo UNA palabra en vez de todas", file: "public/js/domain/tasks.js", find: "terms.every((term) => title.includes(term))", to: "terms.some((term) => title.includes(term))" },
  { name: "updateTask no valida el título", file: "public/js/domain/tasks.js", find: "if (!result.ok) throw new ValidationError(result.error);\n    title = result.value;", to: "title = String(changes.title);" },
  { name: "updateTask acepta prioridades inexistentes", file: "public/js/domain/tasks.js", find: 'if ("priority" in changes && !isPriority(changes.priority)) throw new ValidationError("La prioridad no es válida.");', to: "" },
  { name: "clearCompleted borra las pendientes", file: "public/js/domain/tasks.js", find: "export function clearCompleted(tasks) {\n  return tasks.filter((task) => !task.completed);", to: "export function clearCompleted(tasks) {\n  return tasks.filter((task) => task.completed);" },
  { name: "sanitizeTasks admite ids repetidos", file: "public/js/domain/tasks.js", find: "if (!isTask(item) || seen.has(item.id)) continue;", to: "if (!isTask(item)) continue;" },
  { name: "límite de título exclusivo (>= en vez de >)", file: "public/js/domain/validation.js", find: "value.length > MAX_TITLE_LENGTH", to: "value.length >= MAX_TITLE_LENGTH" },
  { name: "normalizeTitle no colapsa espacios", file: "public/js/domain/validation.js", find: '.replace(/\\s+/g, " ")', to: "" },
  { name: "la tarea nueva se añade al final", file: "public/js/state/store.js", find: "tasks: [task, ...state.tasks]", to: "tasks: [...state.tasks, task]" },
  { name: "se persiste aunque no cambien las tareas", file: "public/js/state/store.js", find: "if (state.tasks !== previous.tasks) storage.save(state.tasks);", to: "storage.save(state.tasks);" },
  { name: "setStatus acepta cualquier valor", file: "public/js/state/store.js", find: "if (isStatusFilter(status)) setCriteria", to: "if (status) setCriteria" },
  { name: "cambiar un filtro no cancela la edición", file: "public/js/state/store.js", find: "criteria: { ...state.criteria, ...change }, editingId: null,", to: "criteria: { ...state.criteria, ...change }," },
  { name: "startEdit no comprueba que la tarea exista", file: "public/js/state/store.js", find: "if (state.tasks.some((task) => task.id === id)) setState", to: "if (id) setState" },
  { name: "saveEdit no cierra el editor", file: "public/js/state/store.js", find: "setState({ tasks: updateTask(state.tasks, id, changes), editingId: null, lastAddedId: null });", to: "setState({ tasks: updateTask(state.tasks, id, changes), lastAddedId: null });" },
  { name: "la búsqueda no se limita a 120 caracteres", file: "public/js/state/store.js", find: "query.slice(0, MAX_TITLE_LENGTH)", to: "query" },
  { name: "save no serializa a JSON", file: "public/js/infra/storage.js", find: "backend.setItem(STORAGE_KEY, JSON.stringify(tasks));", to: "backend.setItem(STORAGE_KEY, String(tasks));" },
  { name: "load no comprueba que sea un array", file: "public/js/infra/storage.js", find: "return Array.isArray(data) ? data : [];", to: "return data;" },
  { name: "XSS: el título se escribe con innerHTML", file: "public/js/ui/view.js", find: "title.textContent = task.title;", to: "title.innerHTML = task.title;" },
  { name: "se pierde el foco al eliminar", file: "public/js/app.js", find: "    view.focusAfterRemove();\n", to: "" },
  { name: "se pierde el foco al completar", file: "public/js/app.js", find: '    view.focusTask(id, ".task-check");', to: "" },
  { name: "se pierde el foco tras guardar la edición", file: "public/js/app.js", find: '      view.focusTask(edit.id, ".task-edit");', to: "" },
  { name: "cualquier tecla cancela la edición", file: "public/js/app.js", find: 'if (event.key !== "Escape") return;', to: "" },
  { name: "al abrir la edición no se enfoca el título", file: "public/js/app.js", find: "      view.focusEditTitle();\n", to: "" },
  { name: "el contador de resultados no se actualiza", file: "public/js/ui/view.js", find: 'resultsCount.textContent = state.tasks.length === 0 ? "" :', to: 'resultsCount.textContent = true ? "" :' },
  { name: "Limpiar filtros siempre visible", file: "public/js/ui/view.js", find: "clearFiltersButton.hidden = !filtered;", to: "clearFiltersButton.hidden = false;" },
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, content] of originals) writeFileSync(file, content);
};
process.on("SIGINT", () => {
  restoreAll();
  process.exit(130);
});

const { NODE_TEST_CONTEXT: _ignored, ...env } = process.env;
let survivors = 0;

try {
  // Antes de mutar, los tests deben pasar: si no, el resultado no significaría nada.
  const baseline = spawnSync(process.execPath, ["--test", ...listTestFiles(["test/unit", "test/integration"])], { env, encoding: "utf8" });
  if (baseline.status !== 0) {
    console.error("Los tests ya fallan SIN mutar. Arréglalos primero.\n" + baseline.stdout.slice(-800));
    process.exit(2);
  }

  for (const mutant of MUTANTS) {
    const path = resolve(mutant.file);
    const source = readFileSync(path, "utf8");
    if (!source.includes(mutant.find)) {
      console.error(`MUTANTE OBSOLETO (no se encuentra el texto): ${mutant.name}`);
      survivors++;
      continue;
    }
    originals.set(path, source);
    writeFileSync(path, source.replace(mutant.find, mutant.to));
    const run = spawnSync(process.execPath, ["--test", ...listTestFiles(["test/unit", "test/integration"])], { env, encoding: "utf8" });
    writeFileSync(path, source);
    originals.delete(path);

    const killed = run.status !== 0;
    if (!killed) survivors++;
    console.log(`${killed ? "detectado   " : "SUPERVIVIENTE"}  ${mutant.name}`);
  }
} finally {
  restoreAll();
}

const killedCount = MUTANTS.length - survivors;
console.log(`\nMutantes detectados: ${killedCount}/${MUTANTS.length}`);
process.exit(survivors === 0 ? 0 : 1);
