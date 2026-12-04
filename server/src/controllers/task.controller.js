// Capa de controladores: el director de orquesta. Extrae lo que llega de la red (req.params, req.body, req.query),
// valida en la frontera, invoca al servicio con datos limpios y da forma a la respuesta HTTP.
// Un controlador debe ser DELGADO: aquí no hay lógica de negocio.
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
 */
export function createTaskController({ taskService }) {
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
