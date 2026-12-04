// Repositorio de tareas en POSTGRES. Cumple exactamente el mismo contrato que el de memoria
// (`memory.repository.js`), así que el servicio no sabe cuál usa. Solo habla con la interfaz mínima `Db`
// (`query` y `batch`), no con un driver concreto: en producción es Neon por HTTP y en los tests es PGlite (Postgres
// real compilado a WebAssembly), de modo que el SQL se prueba de verdad y sin red.
//
// Seguridad: TODO valor del usuario viaja como parámetro (`$1`, `$2`...), nunca concatenado en el texto SQL. Es la
// defensa contra la inyección SQL y por eso no hay ningún `${valor}` dentro de las consultas.

/** @typedef {import("../services/task.service.js").Task} Task */
/** @typedef {import("../db/migrate.js").Db} Db */

/** Columnas que se leen. Las fechas se devuelven como texto AAAA-MM-DD para no depender de cómo las convierta cada driver. */
const SELECT_TASK = `SELECT id, title, description, status, priority, created_at,
  to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(due_date, 'YYYY-MM-DD') AS due_date,
  completed_at, labels, checklist, assignee, time_spent_ms, timer_started_at, recurrence
  FROM tasks`;

/** La más reciente primero: `seq` crece con cada inserción y no cambia al editar, igual que el array en memoria. */
const NEWEST_FIRST = "ORDER BY seq DESC";

const INSERT_TASK = `INSERT INTO tasks (id, title, description, status, priority, created_at, start_date, due_date,
  completed_at, labels, checklist, assignee, time_spent_ms, timer_started_at, recurrence)
  VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10::jsonb, $11::jsonb, $12, $13, $14, $15)`;

const UPDATE_TASK = `UPDATE tasks SET title = $2, description = $3, status = $4, priority = $5, created_at = $6,
  start_date = $7::date, due_date = $8::date, completed_at = $9, labels = $10::jsonb, checklist = $11::jsonb,
  assignee = $12, time_spent_ms = $13, timer_started_at = $14, recurrence = $15
  WHERE id = $1 RETURNING id`;

/** @param {Task} task @returns {unknown[]} Los valores, en el orden de los marcadores $1..$15. */
function taskParams(task) {
  return [
    task.id,
    task.title,
    task.description,
    task.status,
    task.priority,
    task.createdAt,
    task.startDate,
    task.dueDate,
    task.completedAt,
    JSON.stringify(task.labels),
    JSON.stringify(task.checklist),
    task.assignee,
    task.timeSpentMs,
    task.timerStartedAt,
    task.recurrence,
  ];
}

/** Los `bigint` llegan como texto en algunos drivers; nuestros instantes (ms) caben de sobra en un número. @param {unknown} value @returns {number | null} */
const toNumber = (value) => (value === null || value === undefined ? null : Number(value));

/** jsonb llega ya convertido en la mayoría de drivers, pero algunos lo entregan como texto. @param {unknown} value */
const toJson = (value) => (typeof value === "string" ? JSON.parse(value) : value);

/** @param {Record<string, any>} row @returns {Task} */
function rowToTask(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    completed: row.status === "done",
    status: row.status,
    priority: row.priority,
    createdAt: /** @type {number} */ (toNumber(row.created_at)),
    startDate: row.start_date ?? null,
    dueDate: row.due_date ?? null,
    completedAt: toNumber(row.completed_at),
    labels: toJson(row.labels),
    checklist: toJson(row.checklist),
    assignee: row.assignee ?? null,
    timeSpentMs: /** @type {number} */ (toNumber(row.time_spent_ms)),
    timerStartedAt: toNumber(row.timer_started_at),
    recurrence: row.recurrence ?? null,
  };
}

/**
 * @param {Db} db
 */
export function createPostgresTaskRepository(db) {
  return {
    /** @returns {Promise<Task[]>} */
    async findAll() {
      return (await db.query(`${SELECT_TASK} ${NEWEST_FIRST}`)).map(rowToTask);
    },

    /** @param {string} id @returns {Promise<Task | null>} */
    async findById(id) {
      const rows = await db.query(`${SELECT_TASK} WHERE id = $1`, [id]);
      return rows.length > 0 ? rowToTask(rows[0]) : null;
    },

    /** @param {Task} task */
    async insert(task) {
      await db.query(INSERT_TASK, taskParams(task));
    },

    /** @param {Task} task @returns {Promise<boolean>} */
    async update(task) {
      return (await db.query(UPDATE_TASK, taskParams(task))).length > 0;
    },

    /** @param {string} id @returns {Promise<boolean>} */
    async delete(id) {
      return (await db.query("DELETE FROM tasks WHERE id = $1 RETURNING id", [id])).length > 0;
    },

    /** @returns {Promise<number>} */
    async deleteCompleted() {
      return (await db.query("DELETE FROM tasks WHERE status = 'done' RETURNING id")).length;
    },

    /**
     * Sustituye todo el contenido en UNA transacción: o se cambia todo o no se cambia nada (una importación a medias
     * dejaría al usuario sin sus tareas). Se inserta en orden inverso para que la primera de la lista quede la primera.
     * @param {Task[]} tasks
     */
    async replaceAll(tasks) {
      await db.batch([{ text: "DELETE FROM tasks" }, ...[...tasks].reverse().map((task) => ({ text: INSERT_TASK, params: taskParams(task) }))]);
    },
  };
}
