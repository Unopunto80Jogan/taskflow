// Capa de servicios: la lógica de negocio. No sabe nada de Express, HTTP, `req` ni `res`; solo recibe datos y
// devuelve datos (o lanza errores con un código conocido). Por eso se prueba con tests unitarios sin levantar red.
//
// La PERSISTENCIA es un repositorio inyectado (`deps.repository`): en memoria para tests y desarrollo, Postgres en
// producción. El servicio es asíncrono porque una base de datos lo es; con el repositorio en memoria las promesas se
// resuelven al instante.
import { randomUUID } from "node:crypto";
import { addPeriod } from "../domain/dates.js";
import { createMemoryTaskRepository } from "../repositories/memory.repository.js";

/** Códigos de error de negocio. El middleware de errores los traduce a HTTP (404, 409 y 400). */
export const NOT_FOUND = "NOT_FOUND";
export const CONFLICT = "CONFLICT";
export const INVALID_DATES = "INVALID_DATES";

/**
 * @typedef {"low" | "medium" | "high"} Priority
 * @typedef {"todo" | "in_progress" | "done"} Status
 * @typedef {"daily" | "weekly" | "monthly"} Recurrence
 * @typedef {{ id: string, text: string, done: boolean }} ChecklistItem
 * @typedef {object} Task
 * @property {string} id
 * @property {string} title
 * @property {string} description Notas en texto plano (nunca HTML).
 * @property {boolean} completed Derivado de `status === "done"`; se mantiene por compatibilidad con la API v1 original.
 * @property {Status} status
 * @property {Priority} priority
 * @property {number} createdAt Milisegundos desde 1970.
 * @property {string | null} startDate `AAAA-MM-DD`.
 * @property {string | null} dueDate `AAAA-MM-DD`: fecha límite.
 * @property {number | null} completedAt Instante en que se completó.
 * @property {string[]} labels
 * @property {ChecklistItem[]} checklist
 * @property {string | null} assignee
 * @property {number} timeSpentMs Tiempo registrado con el cronómetro.
 * @property {number | null} timerStartedAt Instante en que se arrancó el cronómetro, o null si está parado.
 * @property {Recurrence | null} recurrence
 */

/**
 * @typedef {object} TaskInput Campos que puede enviar un cliente (ya validados en la frontera de red).
 * @property {string} [title]
 * @property {string} [description]
 * @property {Priority} [priority]
 * @property {Status} [status]
 * @property {boolean} [completed]
 * @property {string | null} [startDate]
 * @property {string | null} [dueDate]
 * @property {string[]} [labels]
 * @property {Array<{ id?: string, text: string, done: boolean }>} [checklist]
 * @property {string | null} [assignee]
 * @property {Recurrence | null} [recurrence]
 */

/** @param {string} code */
const fail = (code) => new Error(code);

/**
 * Crea un servicio de tareas. Las dependencias con efectos (repositorio, ids y reloj) se inyectan para que los tests
 * sean deterministas.
 * @param {object} [deps]
 * @param {ReturnType<typeof createMemoryTaskRepository>} [deps.repository]
 * @param {() => string} [deps.generateId]
 * @param {() => number} [deps.now]
 */
export function createTaskService({ repository = createMemoryTaskRepository(), generateId = randomUUID, now = Date.now } = {}) {
  /** Subtareas: las que llegan sin id reciben uno. @param {TaskInput["checklist"]} items @returns {ChecklistItem[]} */
  const withIds = (items = []) => items.map((item) => ({ id: item.id ?? generateId(), text: item.text, done: item.done }));

  /** @param {string} id @returns {Promise<Task>} */
  const mustFind = async (id) => {
    const task = await repository.findById(id);
    if (!task) throw fail(NOT_FOUND);
    return task;
  };

  /** Una fecha límite anterior al inicio no tiene sentido (se comprueba aquí porque en un PATCH hace falta el valor guardado). @param {Task} task */
  const assertDates = (task) => {
    if (task.startDate && task.dueDate && task.dueDate < task.startDate) throw fail(INVALID_DATES);
  };

  /**
   * Aplica cambios a una tarea y mantiene sus invariantes: `completed` ⇔ `status === "done"`, `completedAt` solo
   * mientras esté completada, y el cronómetro se detiene (y se suma el tiempo) al completarla.
   * @param {Task} task
   * @param {TaskInput} changes
   * @returns {Task}
   */
  const applyChanges = (task, changes) => {
    const { completed, checklist, ...rest } = changes;
    const next = { ...task, ...rest };
    if (checklist !== undefined) next.checklist = withIds(checklist);
    if (rest.status === undefined && completed !== undefined) {
      next.status = completed ? "done" : task.status === "done" ? "todo" : task.status;
    }
    next.completed = next.status === "done";
    if (!task.completed && next.completed) {
      const at = now();
      next.completedAt = at;
      if (next.timerStartedAt !== null) {
        next.timeSpentMs += Math.max(0, at - next.timerStartedAt);
        next.timerStartedAt = null;
      }
    } else if (task.completed && !next.completed) {
      next.completedAt = null;
    }
    assertDates(next);
    return next;
  };

  /** Tarea repetitiva: al completarla nace la siguiente ocurrencia, con las fechas desplazadas y sin progreso. @param {Task} done */
  const nextOccurrence = async (done) => {
    if (!done.recurrence) return;
    const every = done.recurrence;
    /** @type {Task} */
    const next = {
      ...done,
      id: generateId(),
      status: "todo",
      completed: false,
      createdAt: now(),
      completedAt: null,
      startDate: done.startDate ? addPeriod(done.startDate, every) : null,
      dueDate: done.dueDate ? addPeriod(done.dueDate, every) : null,
      checklist: done.checklist.map((item) => ({ id: generateId(), text: item.text, done: false })),
      timeSpentMs: 0,
      timerStartedAt: null,
    };
    await repository.insert(next);
  };

  /** Guarda el resultado de un cambio y, si acaba de completarse una tarea repetitiva, genera la siguiente. @param {Task} before @param {Task} after */
  const persist = async (before, after) => {
    if (!(await repository.update(after))) throw fail(NOT_FOUND);
    if (!before.completed && after.completed) await nextOccurrence(after);
    return after;
  };

  return {
    /** @returns {Promise<Task[]>} */
    obtenerTodas() {
      return repository.findAll();
    },

    /** @param {string} id @returns {Promise<Task>} */
    obtenerPorId(id) {
      return mustFind(id);
    },

    /**
     * Crea una tarea. Los datos ya vienen validados por la frontera de red.
     * @param {TaskInput & { title: string, priority: Priority }} data
     * @returns {Promise<Task>}
     */
    async crearTarea(data) {
      const at = now();
      const status = data.status ?? "todo";
      /** @type {Task} */
      const task = {
        id: generateId(),
        title: data.title,
        description: data.description ?? "",
        completed: status === "done",
        status,
        priority: data.priority,
        createdAt: at,
        startDate: data.startDate ?? null,
        dueDate: data.dueDate ?? null,
        completedAt: status === "done" ? at : null,
        labels: data.labels ?? [],
        checklist: withIds(data.checklist),
        assignee: data.assignee ?? null,
        timeSpentMs: 0,
        timerStartedAt: null,
        recurrence: data.recurrence ?? null,
      };
      assertDates(task);
      await repository.insert(task);
      return task;
    },

    /**
     * Reemplazo total (PUT): sustituye todos los campos editables; los opcionales que no lleguen vuelven a su valor
     * por defecto. `id`, `createdAt`, el tiempo registrado y el cronómetro no se pueden cambiar por aquí.
     * @param {string} id
     * @param {TaskInput & { title: string, priority: Priority }} data
     * @returns {Promise<Task>}
     */
    async reemplazarTarea(id, data) {
      const before = await mustFind(id);
      const status = data.status ?? (data.completed ? "done" : "todo");
      const after = applyChanges(before, {
        title: data.title,
        priority: data.priority,
        status,
        description: data.description ?? "",
        startDate: data.startDate ?? null,
        dueDate: data.dueDate ?? null,
        labels: data.labels ?? [],
        checklist: data.checklist ?? [],
        assignee: data.assignee ?? null,
        recurrence: data.recurrence ?? null,
      });
      return persist(before, after);
    },

    /**
     * Modificación parcial (PATCH): solo cambia los campos recibidos.
     * @param {string} id
     * @param {TaskInput} changes
     * @returns {Promise<Task>}
     */
    async actualizarTarea(id, changes) {
      const before = await mustFind(id);
      return persist(before, applyChanges(before, changes));
    },

    /** @param {string} id */
    async eliminarTarea(id) {
      if (!(await repository.delete(id))) throw fail(NOT_FOUND);
    },

    /** Elimina todas las completadas. @returns {Promise<number>} Cuántas se eliminaron. */
    eliminarCompletadas() {
      return repository.deleteCompleted();
    },

    /**
     * Arranca el cronómetro. Una tarea completada no se puede cronometrar y un cronómetro ya en marcha no se
     * reinicia (se perdería el instante de inicio): ambos casos son un conflicto (409).
     * @param {string} id
     * @returns {Promise<Task>}
     */
    async iniciarCronometro(id) {
      const before = await mustFind(id);
      if (before.completed || before.timerStartedAt !== null) throw fail(CONFLICT);
      const after = { ...before, timerStartedAt: now(), status: /** @type {Status} */ (before.status === "todo" ? "in_progress" : before.status) };
      await persist(before, after);
      return after;
    },

    /**
     * Detiene el cronómetro y suma el tiempo transcurrido al total de la tarea.
     * @param {string} id
     * @returns {Promise<Task>}
     */
    async detenerCronometro(id) {
      const before = await mustFind(id);
      if (before.timerStartedAt === null) throw fail(CONFLICT);
      const after = { ...before, timeSpentMs: before.timeSpentMs + Math.max(0, now() - before.timerStartedAt), timerStartedAt: null };
      await persist(before, after);
      return after;
    },

    /**
     * Sustituye TODO el contenido (importación en modo «reemplazar»). Las tareas ya vienen validadas y completas.
     * @param {Task[]} tasks
     */
    async reemplazarTodas(tasks) {
      await repository.replaceAll(tasks);
    },

    /**
     * Importa tareas ya validadas. Cada una recibe un id nuevo (nunca se confía en los de un archivo) y conserva, si
     * los traía, su histórico (creación, finalización, tiempo trabajado), que alimenta las estadísticas.
     * @param {Array<TaskInput & { createdAt?: number, completedAt?: number | null, timeSpentMs?: number }>} items
     * @param {"merge" | "replace"} mode «merge» las añade a las existentes; «replace» sustituye todo.
     * @returns {Promise<number>} Cuántas se importaron.
     */
    async importarTareas(items, mode) {
      const at = now();
      const tasks = items.map((item) => {
        const status = item.status ?? "todo";
        const createdAt = item.createdAt ?? at;
        /** @type {Task} */
        const task = {
          id: generateId(),
          title: /** @type {string} */ (item.title),
          description: item.description ?? "",
          completed: status === "done",
          status,
          priority: item.priority ?? "medium",
          createdAt,
          startDate: item.startDate ?? null,
          dueDate: item.dueDate ?? null,
          completedAt: status === "done" ? Math.max(item.completedAt ?? at, createdAt) : null,
          labels: item.labels ?? [],
          checklist: withIds(item.checklist),
          assignee: item.assignee ?? null,
          timeSpentMs: item.timeSpentMs ?? 0,
          timerStartedAt: null,
          recurrence: item.recurrence ?? null,
        };
        assertDates(task);
        return task;
      });
      if (mode === "replace") await repository.replaceAll(tasks);
      else for (const task of [...tasks].reverse()) await repository.insert(task);
      return tasks.length;
    },

    /**
     * Añade tareas importadas (modo «combinar»). Cada una recibe un id nuevo: nunca se confía en los ids de un archivo
     * (podrían colisionar con tareas existentes o con las de otro usuario).
     * @param {Task[]} tasks
     * @returns {Promise<number>} Cuántas se añadieron.
     */
    async añadirImportadas(tasks) {
      for (const task of [...tasks].reverse()) await repository.insert({ ...task, id: generateId() });
      return tasks.length;
    },
  };
}

/** Instancia compartida por la aplicación (con repositorio en memoria) para el arranque sin base de datos. */
export const taskService = createTaskService();
