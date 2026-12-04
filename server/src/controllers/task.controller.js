// Capa de controladores: el director de orquesta. Extrae lo que llega de la red (req.params, req.body, req.query),
// valida en la frontera, invoca al servicio con datos limpios y da forma a la respuesta HTTP.
// Un controlador debe ser DELGADO: aquí no hay lógica de negocio.
import { isoDateOf } from "../domain/dates.js";
import { buildReport } from "../domain/stats.js";
import { parseImport, toCsv, toJson } from "../services/transfer.js";
import { validateStatsQuery } from "../validators/stats.validator.js";
import { validateCreate, validatePatch, validateReplace } from "../validators/task.validator.js";

/**
 * Respuesta 400 uniforme. El cuerpo de todos los errores de la API sigue la misma forma:
 * `{ "error": { "code": "...", "message": "...", "details": [...] } }`.
 * @param {import("express").Response} res
 * @param {import("../validators/task.validator.js").FieldError[]} details
 */
function badRequest(res, details) {
  return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Los datos enviados no son válidos.", details } });
}

/**
 * @param {object} deps
 * @param {ReturnType<typeof import("../services/task.service.js").createTaskService>} deps.taskService
 * @param {() => number} [deps.now] Reloj inyectable (los tests fijan la fecha).
 */
export function createTaskController({ taskService, now = Date.now }) {
  return {
    /** GET /tasks: lista todas las tareas. @param {import("express").Request} _req @param {import("express").Response} res */
    async list(_req, res) {
      res.status(200).json(await taskService.obtenerTodas());
    },

    /** GET /tasks/:id. @param {import("express").Request<{ id: string }>} req @param {import("express").Response} res */
    async getOne(req, res) {
      res.status(200).json(await taskService.obtenerPorId(req.params.id));
    },

    /** POST /tasks: crea (201 Created + cabecera Location). @param {import("express").Request} req @param {import("express").Response} res */
    async create(req, res) {
      const result = validateCreate(req.body);
      if (!result.ok) return badRequest(res, result.errors);
      const task = await taskService.crearTarea(result.value);
      return res.status(201).location(`${req.baseUrl}/${encodeURIComponent(task.id)}`).json(task);
    },

    /** PUT /tasks/:id: reemplazo total (idempotente). @param {import("express").Request<{ id: string }>} req @param {import("express").Response} res */
    async replace(req, res) {
      const result = validateReplace(req.body);
      if (!result.ok) return badRequest(res, result.errors);
      return res.status(200).json(await taskService.reemplazarTarea(req.params.id, result.value));
    },

    /** PATCH /tasks/:id: modificación parcial. @param {import("express").Request<{ id: string }>} req @param {import("express").Response} res */
    async update(req, res) {
      const result = validatePatch(req.body);
      if (!result.ok) return badRequest(res, result.errors);
      return res.status(200).json(await taskService.actualizarTarea(req.params.id, result.value));
    },

    /** DELETE /tasks/:id: 204 No Content. @param {import("express").Request<{ id: string }>} req @param {import("express").Response} res */
    async remove(req, res) {
      await taskService.eliminarTarea(req.params.id);
      res.status(204).end();
    },

    /** POST /tasks/:id/timer/start: arranca el cronómetro (409 si ya corre o la tarea está completada). @param {import("express").Request<{ id: string }>} req @param {import("express").Response} res */
    async startTimer(req, res) {
      res.status(200).json(await taskService.iniciarCronometro(req.params.id));
    },

    /** POST /tasks/:id/timer/stop: detiene el cronómetro y suma el tiempo (409 si no estaba en marcha). @param {import("express").Request<{ id: string }>} req @param {import("express").Response} res */
    async stopTimer(req, res) {
      res.status(200).json(await taskService.detenerCronometro(req.params.id));
    },

    /**
     * GET /tasks/export?format=json|csv: descarga todas las tareas como archivo.
     * @param {import("express").Request} req @param {import("express").Response} res
     */
    async exportTasks(req, res) {
      const format = req.query.format ?? "json";
      if (format !== "json" && format !== "csv") return badRequest(res, [{ field: "format", message: "El formato debe ser json o csv." }]);
      const tasks = await taskService.obtenerTodas();
      const at = now();
      const filename = `taskflow-${isoDateOf(at)}.${format}`;
      res.set("Content-Disposition", `attachment; filename="${filename}"`);
      return res.status(200).type(format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8").send(format === "csv" ? toCsv(tasks) : toJson(tasks, at));
    },

    /**
     * POST /tasks/import: importa tareas. `mode`: "merge" (por defecto, las añade) o "replace" (sustituye TODAS las
     * existentes: es destructivo y por eso hay que pedirlo de forma explícita).
     * @param {import("express").Request} req @param {import("express").Response} res
     */
    async importTasks(req, res) {
      const mode = req.body?.mode ?? "merge";
      if (mode !== "merge" && mode !== "replace") return badRequest(res, [{ field: "mode", message: "El modo debe ser merge o replace." }]);
      const parsed = parseImport(req.body);
      if (!parsed.ok) return badRequest(res, parsed.errors);
      const imported = await taskService.importarTareas(parsed.tasks, mode);
      return res.status(201).json({ imported, mode });
    },

    /**
     * GET /stats: informe de estadísticas, con filtros opcionales (priority, label, assignee, from, to).
     * @param {import("express").Request} req @param {import("express").Response} res
     */
    async stats(req, res) {
      const filters = validateStatsQuery(/** @type {Record<string, unknown>} */ (req.query));
      if (!filters.ok) return badRequest(res, filters.errors);
      return res.status(200).json(buildReport(await taskService.obtenerTodas(), filters.value, now()));
    },

    /**
     * DELETE /tasks?completed=true: borrado en bloque. Exige el parámetro explícito para que un DELETE
     * sobre la colección nunca vacíe todo por accidente.
     * @param {import("express").Request} req @param {import("express").Response} res
     */
    async removeCompleted(req, res) {
      if (req.query.completed !== "true") {
        return badRequest(res, [{ field: "completed", message: "Para borrar en bloque indica ?completed=true." }]);
      }
      await taskService.eliminarCompletadas();
      return res.status(204).end();
    },
  };
}
