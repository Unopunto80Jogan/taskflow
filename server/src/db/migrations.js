// Migraciones de la base de datos: una lista ORDENADA y versionada. Una migración ya aplicada NUNCA se edita; un cambio
// de esquema es una migración nueva con el número siguiente. Cada migración es una lista de sentencias sueltas
// (los drivers HTTP de Postgres ejecutan una sentencia por consulta).
//
// REGLA: toda sentencia debe ser IDEMPOTENTE (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`...). Si dos instancias
// arrancan a la vez, la segunda repite las sentencias de la primera tras esperar el bloqueo y no debe fallar.
//
// Viven en JavaScript y no en archivos .sql a propósito: así van dentro del código que Vercel y Docker empaquetan,
// sin depender de rutas de archivos en tiempo de ejecución.

/** @typedef {{ version: number, name: string, statements: string[] }} Migration */

/** @type {Migration[]} */
export const MIGRATIONS = [
  {
    version: 1,
    name: "tabla de tareas",
    statements: [
      `CREATE TABLE IF NOT EXISTS tasks (
        seq              bigserial PRIMARY KEY,
        id               text NOT NULL UNIQUE,
        title            text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
        description      text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
        status           text NOT NULL CHECK (status IN ('todo', 'in_progress', 'done')),
        priority         text NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
        created_at       bigint NOT NULL,
        start_date       date,
        due_date         date,
        completed_at     bigint,
        labels           jsonb NOT NULL DEFAULT '[]'::jsonb,
        checklist        jsonb NOT NULL DEFAULT '[]'::jsonb,
        assignee         text,
        time_spent_ms    bigint NOT NULL DEFAULT 0 CHECK (time_spent_ms >= 0),
        timer_started_at bigint,
        recurrence       text CHECK (recurrence IN ('daily', 'weekly', 'monthly')),
        CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date)
      )`,
      // El panel de estadísticas filtra por estado y por fechas
      "CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks (status)",
      "CREATE INDEX IF NOT EXISTS tasks_due_date_idx ON tasks (due_date)",
      "CREATE INDEX IF NOT EXISTS tasks_completed_at_idx ON tasks (completed_at)",
    ],
  },
];
