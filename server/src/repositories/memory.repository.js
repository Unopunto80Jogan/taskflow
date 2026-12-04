// Repositorio de tareas en MEMORIA. Implementa el mismo contrato asíncrono que el repositorio de Postgres
// (`postgres.repository.js`), de modo que el servicio no sabe cuál usa: se elige al arrancar. Es el que usan los
// tests (rápidos, sin red) y el modo de desarrollo sin base de datos.
//
// Contrato (todas las operaciones devuelven una Promise):
//   findAll()          → Task[]            la más reciente primero
//   findById(id)       → Task | null
//   insert(task)       → void
//   update(task)       → boolean           false si no existía
//   delete(id)         → boolean           false si no existía
//   deleteCompleted()  → number            cuántas se borraron
//   replaceAll(tasks)  → void              sustituye todo el contenido (importación en modo «reemplazar»)

/** @typedef {import("../services/task.service.js").Task} Task */

/** Copia profunda: quien llama no puede alterar el almacén guardando una referencia. @template T @param {T} value @returns {T} */
const clone = (value) => structuredClone(value);

export function createMemoryTaskRepository() {
  /** @type {Task[]} */
  let tasks = [];

  return {
    /** @returns {Promise<Task[]>} */
    async findAll() {
      return tasks.map(clone);
    },

    /** @param {string} id @returns {Promise<Task | null>} */
    async findById(id) {
      const task = tasks.find((candidate) => candidate.id === id);
      return task ? clone(task) : null;
    },

    /** @param {Task} task */
    async insert(task) {
      tasks = [clone(task), ...tasks];
    },

    /** @param {Task} task @returns {Promise<boolean>} */
    async update(task) {
      const index = tasks.findIndex((candidate) => candidate.id === task.id);
      if (index === -1) return false;
      tasks = tasks.map((candidate, i) => (i === index ? clone(task) : candidate));
      return true;
    },

    /** @param {string} id @returns {Promise<boolean>} */
    async delete(id) {
      const before = tasks.length;
      tasks = tasks.filter((task) => task.id !== id);
      return tasks.length < before;
    },

    /** @returns {Promise<number>} */
    async deleteCompleted() {
      const before = tasks.length;
      tasks = tasks.filter((task) => !task.completed);
      return before - tasks.length;
    },

    /** @param {Task[]} list */
    async replaceAll(list) {
      tasks = list.map(clone);
    },
  };
}
