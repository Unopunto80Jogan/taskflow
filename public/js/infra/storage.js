// Persistencia. Es el ÚNICO módulo que toca LocalStorage, y lo recibe inyectado para poder probarlo.

/** Clave de LocalStorage; el sufijo v1 permite migrar el formato en el futuro. */
export const STORAGE_KEY = "taskflow.tasks.v1";

/**
 * Subconjunto de la API Storage que necesitamos.
 * @typedef {object} StorageBackend
 * @property {(key: string) => string | null} getItem
 * @property {(key: string, value: string) => void} setItem
 */

/**
 * Almacén de tareas.
 * @typedef {object} TaskStorage
 * @property {() => unknown[]} load Lee los datos guardados SIN validarlos (la validación es del dominio).
 * @property {(tasks: readonly unknown[]) => boolean} save Guarda; devuelve `false` si no se pudo.
 */

/**
 * Devuelve `localStorage` o `null` si no está disponible (modo privado estricto, políticas del navegador...).
 * Acceder a la propiedad puede lanzar una excepción, por eso se protege.
 * @returns {StorageBackend | null}
 */
function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Crea un almacén de tareas sobre un backend tipo Storage.
 * @param {StorageBackend | null} [backend] Por defecto, `localStorage`.
 * @returns {TaskStorage}
 */
export function createStorage(backend = browserStorage()) {
  return {
    load() {
      if (!backend) return [];
      try {
        const raw = backend.getItem(STORAGE_KEY);
        if (raw === null) return [];
        const data = JSON.parse(raw);
        return Array.isArray(data) ? data : [];
      } catch {
        // JSON corrupto o acceso denegado: se arranca con la lista vacía en lugar de romper la app.
        return [];
      }
    },
    save(tasks) {
      if (!backend) return false;
      try {
        backend.setItem(STORAGE_KEY, JSON.stringify(tasks));
        return true;
      } catch (error) {
        // Cuota agotada o almacenamiento bloqueado: la app sigue funcionando en memoria.
        console.error("No se pudo guardar en LocalStorage:", error);
        return false;
      }
    },
  };
}
