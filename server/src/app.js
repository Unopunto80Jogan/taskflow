// Composición de la aplicación Express. `createApp` NO abre ningún puerto: solo construye la cadena de
// middlewares (patrón "chain of responsibility"). Así los tests la usan sin red y `index.js` / Vercel la envuelven.
//
// El ORDEN importa; cada middleware cede el control con `next()` al siguiente eslabón:
//   id de petición → log → cabeceras de seguridad → [CORS] → health → límite de peticiones → sin caché
//   → guarda de Content-Type → parseo JSON → rutas /api/v1/tasks → 404 de la API → estáticos → 404 → errores
import { createRequire } from "node:module";
import cors from "cors";
import express from "express";
import { createTaskController } from "./controllers/task.controller.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { apiNotFound, noStore, notFound, requireJson } from "./middlewares/http-guards.js";
import { rateLimit } from "./middlewares/rate-limit.js";
import { requestId } from "./middlewares/request-id.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { securityHeaders as securityHeadersMiddleware } from "./middlewares/security-headers.js";
import { createStatsRouter, createTaskRouter } from "./routes/task.routes.js";
import { taskService as defaultTaskService } from "./services/task.service.js";
import { silentLogger } from "./utils/logger.js";

const { version } = createRequire(import.meta.url)("../package.json");

export const API_PREFIX = "/api/v1";
/** Tamaño máximo del cuerpo de una importación (500 tareas con descripciones largas caben de sobra). */
const IMPORT_BODY_LIMIT = "1mb";

/**
 * @param {object} options
 * @param {import("./config/env.js").Config} options.config
 * @param {ReturnType<typeof import("./services/task.service.js").createTaskService>} [options.taskService]
 * @param {import("./utils/logger.js").Logger} [options.logger]
 * @param {() => number} [options.now] Reloj (los tests lo fijan para que las estadísticas sean deterministas).
 * @param {Record<string, string>} [options.securityHeaders] Cabeceras de seguridad que se añaden a TODAS las respuestas.
 * @returns {import("express").Express & { locals: { state: { shuttingDown: boolean } } }}
 */
export function createApp({ config, taskService = defaultTaskService, logger = silentLogger, securityHeaders = {}, now = Date.now }) {
  const app = /** @type {any} */ (express());
  app.locals.state = { shuttingDown: false };

  app.disable("x-powered-by"); // no regalar la tecnología al atacante
  app.set("trust proxy", config.trustProxy);

  // --- Transversales (cross-cutting concerns): se aplican a todo ------------------------------------
  app.use(requestId());
  app.use(requestLogger(logger));
  app.use(securityHeadersMiddleware(securityHeaders));

  // --- API ------------------------------------------------------------------------------------------
  const api = express.Router();

  if (config.corsOrigins.length > 0) {
    // CORS solo con orígenes explícitos. Sin CORS_ORIGIN, la API solo responde a su propio origen.
    api.use(
      cors({
        origin: [...config.corsOrigins],
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "X-Request-Id"],
        exposedHeaders: ["X-Request-Id", "Location", "RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "Retry-After"],
        maxAge: 600,
      }),
    );
  }

  // Salud: antes del límite de peticiones, para que un orquestador nunca reciba un 429 al sondear.
  api.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", version, uptimeSeconds: Math.round(process.uptime()), storage: config.databaseUrl ? "postgres" : "memory" });
  });
  api.get("/ready", (_req, res) => {
    if (app.locals.state.shuttingDown) return res.status(503).json({ status: "shutting_down" });
    return res.status(200).json({ status: "ready" });
  });

  api.use(rateLimit({ max: config.rateLimitMax, windowMs: config.rateLimitWindowMs }));
  api.use(noStore);
  api.use(requireJson);
  // Límite explícito: un cliente no puede agotar la memoria con un cuerpo enorme. Solo la importación admite archivos grandes.
  const smallJson = express.json({ limit: "10kb" });
  const importJson = express.json({ limit: IMPORT_BODY_LIMIT });
  api.use((req, res, next) => (req.path === "/tasks/import" ? importJson(req, res, next) : smallJson(req, res, next)));
  const taskController = createTaskController({ taskService, now });
  api.use("/tasks", createTaskRouter(taskController));
  api.use("/stats", createStatsRouter(taskController));
  api.use(apiNotFound);

  app.use(API_PREFIX, api);
  app.use("/api", apiNotFound); // cualquier otra versión o ruta bajo /api

  // --- Frontend estático (opcional): un solo proceso, un solo origen, sin CORS ----------------------
  if (config.serveFrontend) {
    app.use(express.static(config.publicDir, { index: "index.html", dotfiles: "ignore", fallthrough: true }));
  }
  app.use(notFound);

  // --- Red de seguridad: SIEMPRE el último ---------------------------------------------------------
  app.use(errorHandler(logger));
  return app;
}
