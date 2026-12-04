// Validación en la frontera de red: no se confía jamás en lo que envía el cliente.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PRIORITY,
  MAX_TITLE_LENGTH,
  PRIORITIES,
  validateCreate,
  validatePatch,
  validateReplace,
} from "../../server/src/validators/task.validator.js";

const fields = (/** @type {any} */ result) => result.errors.map((/** @type {any} */ e) => e.field).sort();

// --- POST ------------------------------------------------------------------------------------------------

test("create: título válido, prioridad por defecto medium", () => {
  assert.deepEqual(validateCreate({ title: "Estudiar" }), { ok: true, value: { title: "Estudiar", priority: DEFAULT_PRIORITY } });
});

test("create: normaliza el título (espacios, tabuladores y saltos de línea)", () => {
  const result = /** @type {any} */ (validateCreate({ title: "  Comprar \t  pan \n y  leche " }));
  assert.equal(result.value.title, "Comprar pan y leche");
});

test("create: acepta cada prioridad válida", () => {
  for (const priority of PRIORITIES) assert.equal(/** @type {any} */ (validateCreate({ title: "X", priority })).value.priority, priority);
});

test("create: el título es obligatorio", () => {
  for (const body of [{}, { title: undefined }, { priority: "low" }]) {
    const result = /** @type {any} */ (validateCreate(body));
    assert.equal(result.ok, false);
    assert.deepEqual(fields(result), ["title"]);
  }
});

test("create: el título debe ser un texto (no número, booleano, objeto, array ni null)", () => {
  for (const title of [123, true, {}, [], null, ["a"]]) {
    assert.equal(validateCreate({ title }).ok, false, JSON.stringify(title));
  }
});

test("create: título vacío o solo espacios", () => {
  for (const title of ["", "   ", "\t\n  "]) {
    const result = /** @type {any} */ (validateCreate({ title }));
    assert.equal(result.ok, false);
    assert.match(result.errors[0].message, /vacío/);
  }
});

test("create: límite de 120 caracteres (inclusivo, tras normalizar)", () => {
  assert.equal(validateCreate({ title: "a".repeat(MAX_TITLE_LENGTH) }).ok, true);
  assert.equal(validateCreate({ title: "a".repeat(MAX_TITLE_LENGTH + 1) }).ok, false);
  // 120 letras con espacios sobrantes alrededor siguen siendo 120 tras normalizar
  assert.equal(validateCreate({ title: `  ${"a".repeat(MAX_TITLE_LENGTH)}  ` }).ok, true);
  // Espacios internos que se colapsan cuentan como uno solo
  assert.equal(validateCreate({ title: `${"a".repeat(59)}          ${"b".repeat(60)}` }).ok, true);
});

test("create: la prioridad debe ser exactamente low, medium o high", () => {
  for (const priority of ["extrema", "HIGH", "", 1, null, true, {}, undefined]) {
    const result = /** @type {any} */ (validateCreate({ title: "X", priority }));
    assert.equal(result.ok, false, String(priority));
    assert.deepEqual(fields(result), ["priority"]);
  }
});

test("create: rechaza campos desconocidos (asignación masiva de id, createdAt, completed...)", () => {
  const result = /** @type {any} */ (validateCreate({ title: "X", id: "hack", createdAt: 1, completed: true, __proto__x: 1 }));
  assert.equal(result.ok, false);
  assert.deepEqual(fields(result), ["__proto__x", "completed", "createdAt", "id"]);
});

test("create: un __proto__ enviado como clave JSON no contamina nada y se trata como campo desconocido", () => {
  const body = JSON.parse('{"title":"X","__proto__":{"admin":true}}');
  const result = /** @type {any} */ (validateCreate(body));
  assert.equal(result.ok, false);
  assert.deepEqual(fields(result), ["__proto__"]);
  assert.equal(/** @type {any} */ ({}).admin, undefined);
});

test("create: el cuerpo debe ser un objeto", () => {
  for (const body of [null, [], "texto", 42, true]) {
    const result = /** @type {any} */ (validateCreate(body));
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.deepEqual(fields(result), ["body"]);
  }
});

test("create: sin cuerpo (undefined) se informa de que falta el título", () => {
  const result = /** @type {any} */ (validateCreate(undefined));
  assert.equal(result.ok, false);
  assert.deepEqual(fields(result), ["title"]);
});

test("create: acumula todos los errores a la vez (el cliente los corrige de una vez)", () => {
  const result = /** @type {any} */ (validateCreate({ title: "", priority: "x", extra: 1 }));
  assert.deepEqual(fields(result), ["extra", "priority", "title"]);
});

test("create: no muta el cuerpo recibido", () => {
  const body = Object.freeze({ title: "  X  ", priority: "low" });
  assert.equal(validateCreate(body).ok, true);
  assert.equal(body.title, "  X  ");
});

// --- PUT -------------------------------------------------------------------------------------------------

test("replace: exige TODOS los campos editables", () => {
  assert.equal(validateReplace({ title: "A", priority: "low", completed: false }).ok, true);
  for (const missing of ["title", "priority", "completed"]) {
    const body = /** @type {Record<string, unknown>} */ ({ title: "A", priority: "low", completed: false });
    delete body[missing];
    const result = /** @type {any} */ (validateReplace(body));
    assert.equal(result.ok, false, `falta ${missing}`);
    assert.deepEqual(fields(result), [missing]);
  }
});

test("replace: tipos estrictos (completed es booleano, no texto ni número)", () => {
  for (const completed of ["true", 1, 0, null, undefined, {}]) {
    assert.equal(validateReplace({ title: "A", priority: "low", completed }).ok, false, String(completed));
  }
});

test("replace: normaliza el título y rechaza campos desconocidos y cuerpos que no son objetos", () => {
  assert.equal(/** @type {any} */ (validateReplace({ title: "  A  b ", priority: "low", completed: true })).value.title, "A b");
  assert.deepEqual(fields(validateReplace({ title: "A", priority: "low", completed: true, id: "x" })), ["id"]);
  assert.deepEqual(fields(validateReplace(null)), ["body"]);
  assert.deepEqual(fields(validateReplace([])), ["body"]);
  assert.deepEqual(fields(validateReplace(undefined)), ["body"]);
});

test("replace: acumula errores de varios campos", () => {
  assert.deepEqual(fields(validateReplace({ title: 5, priority: "z", completed: "x" })), ["completed", "priority", "title"]);
});

// --- PATCH -----------------------------------------------------------------------------------------------

test("patch: acepta cualquier subconjunto de campos", () => {
  assert.deepEqual(validatePatch({ completed: true }), { ok: true, value: { completed: true } });
  assert.deepEqual(validatePatch({ title: " Nuevo " }), { ok: true, value: { title: "Nuevo" } });
  assert.deepEqual(validatePatch({ priority: "high" }), { ok: true, value: { priority: "high" } });
  assert.deepEqual(validatePatch({ title: "A", priority: "low", completed: false }), { ok: true, value: { title: "A", priority: "low", completed: false } });
});

test("patch: completed=false es un cambio válido (no se confunde con 'ausente')", () => {
  assert.deepEqual(validatePatch({ completed: false }), { ok: true, value: { completed: false } });
});

test("patch: un cuerpo vacío no cambia nada y se rechaza", () => {
  const result = /** @type {any} */ (validatePatch({}));
  assert.equal(result.ok, false);
  assert.match(result.errors[0].message, /al menos un campo/);
});

test("patch: valida cada campo recibido", () => {
  assert.deepEqual(fields(validatePatch({ title: "" })), ["title"]);
  assert.deepEqual(fields(validatePatch({ priority: "x" })), ["priority"]);
  assert.deepEqual(fields(validatePatch({ completed: "si" })), ["completed"]);
  assert.deepEqual(fields(validatePatch({ title: 1, priority: 2, completed: 3 })), ["completed", "priority", "title"]);
});

test("patch: rechaza campos desconocidos aunque venga uno válido, y cuerpos que no son objetos", () => {
  assert.deepEqual(fields(validatePatch({ completed: true, id: "x" })), ["id"]);
  assert.deepEqual(fields(validatePatch({ createdAt: 5 })), ["createdAt"]);
  assert.deepEqual(fields(validatePatch(null)), ["body"]);
  assert.deepEqual(fields(validatePatch("x")), ["body"]);
  assert.deepEqual(fields(validatePatch(undefined)), ["body"]);
});

test("las reglas del servidor coinciden con las del frontend (contrato: no se desincronizan)", async () => {
  const frontend = await import("../../public/js/domain/validation.js");
  assert.equal(MAX_TITLE_LENGTH, frontend.MAX_TITLE_LENGTH);
  assert.deepEqual([...PRIORITIES], [...frontend.PRIORITIES]);
  assert.equal(DEFAULT_PRIORITY, frontend.DEFAULT_PRIORITY);
});

// --- Campos de Planner -----------------------------------------------------------------------------------

const ok = (/** @type {any} */ result) => {
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.value;
};

test("create: acepta todos los campos de Planner y normaliza etiquetas, subtareas y responsable", () => {
  const value = ok(
    validateCreate({
      title: "Informe",
      description: "  línea 1\r\nlínea 2  ",
      status: "in_progress",
      startDate: "2026-12-01",
      dueDate: "2026-12-10",
      labels: [" Trabajo ", "trabajo", "Casa"],
      checklist: [{ text: "  Datos   x ", done: false }, { id: "abc", text: "Revisar", done: true }],
      assignee: "  Ana  ",
      recurrence: "monthly",
    }),
  );
  assert.equal(value.description, "línea 1\nlínea 2");
  assert.deepEqual(value.labels, ["Trabajo", "Casa"], "sin repetidos aunque cambien las mayúsculas");
  assert.deepEqual(value.checklist, [{ text: "Datos x", done: false }, { id: "abc", text: "Revisar", done: true }]);
  assert.equal(value.assignee, "Ana");
  assert.equal(value.priority, DEFAULT_PRIORITY);
});

test("create: los campos opcionales aceptan null para quedar vacíos (fechas, responsable, repetición)", () => {
  const value = ok(validateCreate({ title: "A", startDate: null, dueDate: null, assignee: null, recurrence: null }));
  assert.deepEqual([value.startDate, value.dueDate, value.assignee, value.recurrence], [null, null, null, null]);
});

test("create: `completed` no se puede enviar al crear (se usa status)", () => {
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", completed: true }))), ["completed"]);
});

test("fechas: solo AAAA-MM-DD reales (rechaza 30 de febrero, mes 13, otros formatos y tipos)", () => {
  for (const bad of ["2026-02-30", "2026-13-01", "2026-00-10", "2026-12-32", "12/10/2026", "2026-1-5", "2026-12-10T10:00:00Z", "", 20261210, true, {}, []]) {
    assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", dueDate: bad }))), ["dueDate"], JSON.stringify(bad));
  }
  assert.equal(ok(validateCreate({ title: "A", dueDate: "2028-02-29" })).dueDate, "2028-02-29", "29 de febrero de un año bisiesto");
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", dueDate: "2027-02-29" }))), ["dueDate"], "no bisiesto");
});

test("fechas: la fecha límite no puede ser anterior al inicio, pero puede ser el mismo día", () => {
  const bad = /** @type {any} */ (validateCreate({ title: "A", startDate: "2026-12-10", dueDate: "2026-12-09" }));
  assert.deepEqual(fields(bad), ["dueDate"]);
  assert.equal(validateCreate({ title: "A", startDate: "2026-12-10", dueDate: "2026-12-10" }).ok, true);
});

test("status: solo todo, in_progress o done; y si llegan status y completed deben coincidir", () => {
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", status: "doing" }))), ["status"]);
  assert.equal(validatePatch({ status: "done", completed: true }).ok, true);
  assert.deepEqual(fields(/** @type {any} */ (validatePatch({ status: "done", completed: false }))), ["completed"]);
  assert.deepEqual(fields(/** @type {any} */ (validatePatch({ status: "todo", completed: true }))), ["completed"]);
  assert.equal(validatePatch({ status: "in_progress", completed: false }).ok, true);
});

test("labels: máximo 10, entre 1 y 30 caracteres, solo textos", () => {
  assert.equal(validateCreate({ title: "A", labels: Array.from({ length: 10 }, (_, i) => `e${i}`) }).ok, true);
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", labels: Array.from({ length: 11 }, (_, i) => `e${i}`) }))), ["labels"]);
  assert.equal(validateCreate({ title: "A", labels: ["x".repeat(30)] }).ok, true);
  for (const bad of [["x".repeat(31)], [""], ["   "], [1], [null], "casa", {}]) {
    assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", labels: bad }))), ["labels"], JSON.stringify(bad));
  }
});

test("checklist: máximo 30 subtareas, cada una { text, done } con campos estrictos", () => {
  assert.equal(validateCreate({ title: "A", checklist: Array.from({ length: 30 }, () => ({ text: "s", done: false })) }).ok, true);
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", checklist: Array.from({ length: 31 }, () => ({ text: "s", done: false })) }))), ["checklist"]);
  for (const bad of [
    [{ text: "", done: false }],
    [{ text: "x".repeat(121), done: false }],
    [{ text: "s" }],
    [{ text: "s", done: "no" }],
    [{ text: 5, done: false }],
    [{ text: "s", done: false, extra: 1 }],
    [{ id: "", text: "s", done: false }],
    [{ id: "x".repeat(65), text: "s", done: false }],
    [{ id: 7, text: "s", done: false }],
    ["texto"],
    [null],
    "lista",
  ]) {
    assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", checklist: bad }))), ["checklist"], JSON.stringify(bad));
  }
});

test("assignee y recurrence: límites y valores permitidos", () => {
  assert.equal(validateCreate({ title: "A", assignee: "x".repeat(60) }).ok, true);
  for (const bad of ["x".repeat(61), "", "  ", 5, true]) assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", assignee: bad }))), ["assignee"], JSON.stringify(bad));
  for (const good of ["daily", "weekly", "monthly", null]) assert.equal(validateCreate({ title: "A", recurrence: good }).ok, true);
  for (const bad of ["yearly", "", 1, false]) assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", recurrence: bad }))), ["recurrence"], JSON.stringify(bad));
});

test("description: texto de hasta 2000 caracteres", () => {
  assert.equal(validateCreate({ title: "A", description: "x".repeat(2000) }).ok, true);
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", description: "x".repeat(2001) }))), ["description"]);
  assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", description: 5 }))), ["description"]);
  assert.equal(ok(validateCreate({ title: "A", description: "" })).description, "");
});

test("replace: acepta status en lugar de completed, pero exige uno de los dos", () => {
  assert.equal(validateReplace({ title: "A", priority: "low", status: "done" }).ok, true);
  assert.deepEqual(fields(/** @type {any} */ (validateReplace({ title: "A", priority: "low" }))), ["completed"]);
});

test("campos internos (id, createdAt, completedAt, timeSpentMs, timerStartedAt) nunca se aceptan del cliente", () => {
  for (const key of ["id", "createdAt", "completedAt", "timeSpentMs", "timerStartedAt"]) {
    assert.deepEqual(fields(/** @type {any} */ (validatePatch({ [key]: 1 }))), [key], key);
    assert.deepEqual(fields(/** @type {any} */ (validateCreate({ title: "A", [key]: 1 }))), [key], key);
  }
});
