// Punto de entrada del servidor: lee la configuración, construye la aplicación y escucha en un puerto.
// Es un proceso demonio: debe arrancar rápido, fallar claro si algo falta y APAGARSE con orden
// (dejar de aceptar peticiones, terminar las que están en curso y salir) cuando el sistema se lo pide.
import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";
import { REPO_ROOT, loadConfig } from "./config/env.js";
import { loadSecurityHeaders } from "./middlewares/security-headers.js";
import { createRepository } from "./repositories/index.js";
import { createTaskService } from "./services/task.service.js";
import { createLogger } from "./utils/logger.js";
import { resolve } from "node:path";

/**
 * Arranca el servidor. Devuelve el servidor HTTP y una función para apagarlo con orden.
 * @param {object} options
 * @param {import("./config/env.js").Config} options.config
 * @param {import("./utils/logger.js").Logger} options.logger
 * @param {ReturnType<typeof import("./services/task.service.js").createTaskService>} [options.taskService]
 * @param {Record<string, string>} [options.securityHeaders]
 * @returns {Promise<{ server: import("node:http").Server, app: ReturnType<typeof createApp>, port: number, shutdown: (reason?: string) => Promise<void> }>}
 */
export function startServer({ config, logger, taskService, securityHeaders }) {
  const app = createApp({ config, logger, taskService, securityHeaders });

  return new Promise((resolvePromise, reject) => {
    const server = app.listen(config.port, config.host);

    server.once("error", (/** @type {NodeJS.ErrnoException} */ error) => {
      reject(
        error.code === "EADDRINUSE"
          ? new Error(`El puerto ${config.port} ya está en uso. Cierra el otro proceso o cambia PORT en .env.`)
          : error,
      );
    });

    server.once("listening", () => {
      const address = /** @type {import("node:net").AddressInfo} */ (server.address());
      let closing = /** @type {Promise<void> | null} */ (null);

      /** Apagado ordenado: se marca como "no listo" (los balanceadores dejan de enviar tráfico), se deja de aceptar
       * conexiones nuevas, se esperan las peticiones en curso y, si tardan demasiado, se fuerza el cierre. */
      const shutdown = (reason = "manual") => {
        closing ??= new Promise((done) => {
          logger.info("shutdown_started", { reason });
          app.locals.state.shuttingDown = true;
          const timer = setTimeout(() => {
            logger.warn("shutdown_forced", { timeoutMs: config.shutdownTimeoutMs });
            server.closeAllConnections();
          }, config.shutdownTimeoutMs);
          timer.unref();
          server.close(() => {
            clearTimeout(timer);
            logger.info("shutdown_complete", {});
            done();
          });
          server.closeIdleConnections();
        });
        return closing;
      };

      logger.info("server_started", { port: address.port, host: config.host, nodeEnv: config.nodeEnv, serveFrontend: config.serveFrontend });
      resolvePromise({ server, app, port: address.port, shutdown });
    });
  });
}

/** Solo se ejecuta cuando el archivo se lanza directamente (`node src/index.js`), no cuando se importa. */
async function main() {
  const config = loadConfig(); // lanza si falta PORT u otra variable vital: el servidor se niega a arrancar
  const logger = createLogger({ level: config.logLevel });
  const securityHeaders = loadSecurityHeaders(resolve(REPO_ROOT, "vercel.json"), logger);
  // Con DATABASE_URL se conecta a Postgres y aplica las migraciones; si la base no responde, el proceso se niega a
  // arrancar (mejor que aceptar peticiones que van a fallar) y el orquestador lo reintentará.
  const taskService = createTaskService({ repository: await createRepository(config, logger) });
  const started = startServer({ config, logger, taskService, securityHeaders });

  // Los manejadores de señales se registran ANTES de que el servidor empiece a escuchar (y por tanto antes de que
  // nadie pueda ver que está arrancado). Si se registraran después, un SIGTERM recibido en ese instante (un orquestador
  // que arranca y reinicia deprisa) mataría el proceso sin apagado ordenado. Si la señal llega mientras arranca, se
  // espera a que arranque y se apaga con orden.
  for (const signal of /** @type {const} */ (["SIGTERM", "SIGINT"])) {
    process.once(signal, () => {
      started.then(({ shutdown }) => shutdown(signal)).then(
        () => process.exit(0),
        () => process.exit(1), // si ni siquiera pudo arrancar, main() ya informa del motivo
      );
    });
  }
  await started;
  // Un rechazo de promesa o una excepción sin capturar dejan el proceso en un estado desconocido: se registra y se sale
  // con código distinto de cero para que el orquestador (Docker, systemd, Vercel) lo reinicie limpio.
  process.on("unhandledRejection", (reason) => {
    logger.error("unhandled_rejection", { reason: String(reason) });
    process.exit(1);
  });
  process.on("uncaughtException", (error) => {
    logger.error("uncaught_exception", { message: error.message, stack: error.stack });
    process.exit(1);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    // Configuración inválida o puerto ocupado: mensaje claro y código de salida 1 (sin volcar una traza interminable).
    console.error(`No se pudo iniciar el servidor: ${error.message}`);
    process.exit(1);
  });
}
