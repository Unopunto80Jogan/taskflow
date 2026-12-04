// Contrato de los repositorios: el MISMO conjunto de pruebas se ejecuta contra el repositorio en memoria y contra
// Postgres real (PGlite). Si alguna vez se comportan distinto, el servicio dejaría de ser intercambiable.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../../server/src/db/migrate.js";
import { MIGRATIONS } from "../../server/src/db/migrations.js";
import { createMemoryTaskRepository } from "../../server/src/repositories/memory.repository.js";
import { createPostgresTaskRepository } from "../../server/src/repositories/postgres.repository.js";
import { createTaskService } from "../../server/src/services/task.service.js";
import { createTestDb } from "./pglite-db.mjs";

/** @param {Partial<import("../../server/src/services/task.service.js").Task>} [overrides] @returns {import("../../server/src/services/task.service.js").Task} */
function task(overrides = {}) {
  return {
    id: "t1",
    title: "Tarea",
    description: "",
    completed: false,
    status: "todo",
    priority: "medium",
    createdAt: 1_700_000_000_000,
    startDate: null,
    dueDate: null,
    completedAt: null,
    labels: [],
    checklist: [],
    assignee: null,
    timeSpentMs: 0,
    timerStartedAt: null,
    recurrence: null,
    ...overrides,
  };
}

/** @type {Awaited<ReturnType<typeof createTestDb>> | undefined} */
let shared;

/** Cada implementación se construye limpia para cada prueba. @type {Array<[string, () => Promise<{ repository: any, close: () => Promise<void>, pg?: any }>]>} */
const IMPLEMENTATIONS = [
  ["memoria", async () => ({ repository: createMemoryTaskRepository(), close: async () => {} })],
  [
    "postgres",
    async () => {
      // Una sola base para todas las pruebas del contrato (arrancar Postgres cuesta ~1 s): se vacía entre una y otra
      shared ??= await createTestDb().then(async (created) => (await migrate(created.db), created));
      await shared.pg.query("TRUNCATE tasks RESTART IDENTITY");
      return { repository: createPostgresTaskRepository(shared.db), close: async () => {}, pg: shared.pg };
    },
  ],
];

after(() => shared?.close());

for (const [name, build] of IMPLEMENTATIONS) {
  /** @param {(ctx: { repository: any, pg?: any }) => Promise<void>} body */
  const withRepo = (body) => async () => {
    const ctx = await build();
    try {
      await body(ctx);
    } finally {
      await ctx.close();
    }
  };

  test(`[${name}] empieza vacío`, withRepo(async ({ repository }) => {
    assert.deepEqual(await repository.findAll(), []);
    assert.equal(await repository.findById("nada"), null);
  }));

  test(`[${name}] guarda y devuelve todos los campos sin perder ni transformar nada`, withRepo(async ({ repository }) => {
    const full = task({
      id: "completa",
      title: "Informe ñandú 🚀",
      description: "línea 1\nlínea 2 — con «comillas» y 'apóstrofos'",
      status: "in_progress",
      priority: "high",
      startDate: "2026-12-01",
      dueDate: "2026-12-31",
      completedAt: null,
      labels: ["trabajo", "Urgente"],
      checklist: [{ id: "c1", text: "Datos", done: true }, { id: "c2", text: "Revisar", done: false }],
      assignee: "Ana",
      timeSpentMs: 123_456,
      timerStartedAt: 1_700_000_100_000,
      recurrence: "weekly",
    });
    await repository.insert(full);
    assert.deepEqual(await repository.findById("completa"), full);
  }));

  test(`[${name}] una tarea completada conserva completed y completedAt`, withRepo(async ({ repository }) => {
    const done = task({ id: "d", status: "done", completed: true, completedAt: 1_700_000_500_000 });
    await repository.insert(done);
    assert.deepEqual(await repository.findById("d"), done);
  }));

  test(`[${name}] la más recientemente insertada aparece primero`, withRepo(async ({ repository }) => {
    for (const id of ["a", "b", "c"]) await repository.insert(task({ id, title: id }));
    assert.deepEqual((await repository.findAll()).map((t) => t.id), ["c", "b", "a"]);
  }));

  test(`[${name}] editar una tarea no cambia su posición`, withRepo(async ({ repository }) => {
    for (const id of ["a", "b", "c"]) await repository.insert(task({ id, title: id }));
    assert.equal(await repository.update(task({ id: "a", title: "A editada" })), true);
    assert.deepEqual((await repository.findAll()).map((t) => t.title), ["c", "b", "A editada"]);
  }));

  test(`[${name}] update devuelve false si la tarea no existe y no crea nada`, withRepo(async ({ repository }) => {
    assert.equal(await repository.update(task({ id: "fantasma" })), false);
    assert.deepEqual(await repository.findAll(), []);
  }));

  test(`[${name}] update puede borrar valores opcionales (volver a null y a vacío)`, withRepo(async ({ repository }) => {
    await repository.insert(task({ id: "x", assignee: "Ana", dueDate: "2026-12-31", labels: ["a"], recurrence: "daily", timerStartedAt: 5 }));
    await repository.update(task({ id: "x" }));
    const back = await repository.findById("x");
    assert.deepEqual([back.assignee, back.dueDate, back.labels, back.recurrence, back.timerStartedAt], [null, null, [], null, null]);
  }));

  test(`[${name}] delete informa de si existía`, withRepo(async ({ repository }) => {
    await repository.insert(task({ id: "a" }));
    assert.equal(await repository.delete("a"), true);
    assert.equal(await repository.delete("a"), false);
    assert.equal(await repository.delete("nunca"), false);
  }));

  test(`[${name}] deleteCompleted borra solo las hechas y cuenta cuántas`, withRepo(async ({ repository }) => {
    await repository.insert(task({ id: "a" }));
    await repository.insert(task({ id: "b", status: "done", completed: true, completedAt: 1 }));
    await repository.insert(task({ id: "c", status: "in_progress" }));
    await repository.insert(task({ id: "d", status: "done", completed: true, completedAt: 2 }));
    assert.equal(await repository.deleteCompleted(), 2);
    assert.deepEqual((await repository.findAll()).map((t) => t.id), ["c", "a"]);
    assert.equal(await repository.deleteCompleted(), 0);
  }));

  test(`[${name}] replaceAll sustituye todo y conserva el orden recibido`, withRepo(async ({ repository }) => {
    await repository.insert(task({ id: "vieja" }));
    await repository.replaceAll([task({ id: "p", title: "Primera" }), task({ id: "s", title: "Segunda" }), task({ id: "t", title: "Tercera" })]);
    assert.deepEqual((await repository.findAll()).map((t) => t.title), ["Primera", "Segunda", "Tercera"]);
    await repository.replaceAll([]);
    assert.deepEqual(await repository.findAll(), []);
  }));

  test(`[${name}] los datos devueltos no son una vía para alterar el almacén`, withRepo(async ({ repository }) => {
    await repository.insert(task({ id: "a", labels: ["x"] }));
    const [first] = await repository.findAll();
    first.labels.push("manipulada");
    first.title = "manipulada";
    assert.deepEqual((await repository.findById("a")).labels, ["x"]);
    assert.equal((await repository.findById("a")).title, "Tarea");
  }));

  test(`[${name}] los valores del usuario se guardan literalmente (texto con comillas, SQL, JSON y unicode)`, withRepo(async ({ repository }) => {
    const hostile = `'); DROP TABLE tasks; --`;
    await repository.insert(task({ id: "h", title: hostile, description: `"; DELETE FROM tasks; --\n\\ ' $1 $$`, labels: [`'x'`, `"y"`, "\\"], assignee: "O'Brien" }));
    const back = await repository.findById("h");
    assert.equal(back.title, hostile);
    assert.equal(back.assignee, "O'Brien");
    assert.deepEqual(back.labels, [`'x'`, `"y"`, "\\"]);
    assert.equal((await repository.findAll()).length, 1, "la tabla sigue existiendo y con su fila");
  }));

  test(`[${name}] el servicio funciona igual sobre este repositorio (crear, editar, cronómetro, repetición, importar)`, withRepo(async ({ repository }) => {
    let n = 0;
    const clock = { value: 1000 };
    const service = createTaskService({ repository, generateId: () => `id${++n}`, now: () => clock.value++ });
    const created = await service.crearTarea({ title: "Semanal", priority: "high", startDate: "2026-12-01", dueDate: "2026-12-05", recurrence: "weekly", checklist: [{ text: "Paso", done: true }] });
    clock.value = 10_000;
    await service.iniciarCronometro(created.id);
    clock.value = 25_000;
    const done = await service.actualizarTarea(created.id, { completed: true });
    assert.equal(done.timeSpentMs, 15_000);
    assert.equal(done.completedAt, 25_000);
    const all = await service.obtenerTodas();
    assert.equal(all.length, 2, "nació la siguiente ocurrencia");
    assert.deepEqual([all[0].status, all[0].startDate, all[0].dueDate, all[0].checklist[0].done], ["todo", "2026-12-08", "2026-12-12", false]);
    assert.equal(await service.añadirImportadas([task({ id: "ajeno", title: "Importada" })]), 1);
    assert.equal((await service.obtenerTodas())[0].title, "Importada");
    assert.equal(await service.eliminarCompletadas(), 1);
  }));
}

// ---------------------------------------------------------------- Solo Postgres: restricciones y transacciones

test("[postgres] la base de datos rechaza por sí misma datos inválidos (defensa en profundidad)", async () => {
  const { db, close } = await createTestDb();
  try {
    await migrate(db);
    const repository = createPostgresTaskRepository(db);
    await assert.rejects(repository.insert(task({ id: "e1", status: /** @type {any} */ ("raro") })), /status/i, "estado fuera de la lista");
    await assert.rejects(repository.insert(task({ id: "e2", priority: /** @type {any} */ ("urgente") })), /priority/i);
    await assert.rejects(repository.insert(task({ id: "e3", title: "" })), /title/i, "título vacío");
    await assert.rejects(repository.insert(task({ id: "e4", title: "x".repeat(121) })), /title/i);
    await assert.rejects(repository.insert(task({ id: "e5", timeSpentMs: -1 })), /time_spent/i);
    await assert.rejects(repository.insert(task({ id: "e6", startDate: "2026-12-10", dueDate: "2026-12-01" })), /check/i, "vencimiento anterior al inicio");
    await assert.rejects(repository.insert(task({ id: "e7", recurrence: /** @type {any} */ ("anual") })), /recurrence/i);
    await assert.rejects(repository.insert(task({ id: "e8", startDate: "2026-02-30" })), /date/i, "fecha inexistente");
    await repository.insert(task({ id: "ok" }));
    await assert.rejects(repository.insert(task({ id: "ok" })), /unique|duplicate/i, "id repetido");
    assert.equal((await repository.findAll()).length, 1, "ninguna fila inválida se coló");
  } finally {
    await close();
  }
});

test("[postgres] replaceAll es atómico: si una inserción falla, NO se pierde lo que había", async () => {
  const { db, close } = await createTestDb();
  try {
    await migrate(db);
    const repository = createPostgresTaskRepository(db);
    await repository.insert(task({ id: "original", title: "Debe sobrevivir" }));
    await assert.rejects(repository.replaceAll([task({ id: "n1" }), task({ id: "n1" })]), /unique|duplicate/i);
    assert.deepEqual((await repository.findAll()).map((t) => t.title), ["Debe sobrevivir"]);
  } finally {
    await close();
  }
});

// ---------------------------------------------------------------- Migraciones

test("migrate crea el esquema, es idempotente y registra las versiones aplicadas", async () => {
  const { db, close } = await createTestDb();
  try {
    const first = await migrate(db, { now: () => 42 });
    assert.deepEqual(first, MIGRATIONS.map((m) => m.version));
    assert.deepEqual(await migrate(db), [], "la segunda vez no aplica nada");
    const rows = await db.query("SELECT version, name, applied_at FROM schema_migrations ORDER BY version");
    assert.equal(rows.length, MIGRATIONS.length);
    assert.equal(Number(rows[0].applied_at), 42);
    assert.equal(rows[0].name, MIGRATIONS[0].name);
  } finally {
    await close();
  }
});

test("migrate: si otra instancia aplicó la migración sin registrarla (arranque simultáneo), repetirla no falla", async () => {
  const { db, close } = await createTestDb();
  try {
    await migrate(db);
    await db.query("DELETE FROM schema_migrations");
    assert.deepEqual(await migrate(db), [1], "se vuelve a ejecutar sobre un esquema ya creado");
    await createPostgresTaskRepository(db).insert(task({ id: "sigue" }));
  } finally {
    await close();
  }
});

test("migrate aplica las migraciones nuevas por orden y respeta las ya aplicadas", async () => {
  const { db, close } = await createTestDb();
  try {
    await migrate(db);
    const next = [
      ...MIGRATIONS,
      { version: MIGRATIONS.length + 1, name: "columna de prueba", statements: ["ALTER TABLE tasks ADD COLUMN IF NOT EXISTS prueba text"] },
    ];
    assert.deepEqual(await migrate(db, { migrations: next }), [MIGRATIONS.length + 1]);
    assert.equal((await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'prueba'")).length, 1);
  } finally {
    await close();
  }
});

test("migrate rechaza versiones desordenadas, repetidas o inválidas antes de tocar la base", async () => {
  const { db, close } = await createTestDb();
  try {
    const m = (/** @type {number} */ version) => ({ version, name: "x", statements: ["SELECT 1"] });
    for (const bad of [[m(2), m(1)], [m(1), m(1)], [m(0)], [m(1.5)], [m(-1)]]) {
      await assert.rejects(migrate(db, { migrations: bad }), /versiones enteras y crecientes/);
    }
    assert.deepEqual(await db.query("SELECT to_regclass('schema_migrations') AS t"), [{ t: null }], "no se creó nada");
  } finally {
    await close();
  }
});

test("migrate: si una migración falla, se deshace entera y no queda registrada", async () => {
  const { db, close } = await createTestDb();
  try {
    const broken = [{ version: 1, name: "rota", statements: ["CREATE TABLE a (id int)", "CREATE TABLE b (id int, id int)"] }];
    await assert.rejects(migrate(db, { migrations: broken }));
    assert.deepEqual(await db.query("SELECT to_regclass('a') AS t"), [{ t: null }], "la primera sentencia se revirtió");
    assert.deepEqual(await db.query("SELECT version FROM schema_migrations"), []);
  } finally {
    await close();
  }
});
