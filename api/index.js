// Adaptador para las funciones de Vercel (opcional, pensado para una DEMOSTRACIÓN).
//
// Vercel ejecuta este archivo como una función: exporta la aplicación Express (que es una función (req, res)) y
// Vercel la invoca por cada petición. El resto de la aplicación es EXACTAMENTE la misma que en el contenedor.
//
// PERSISTENCIA: con `DATABASE_URL` definida (Neon, vía la integración de Vercel) las tareas se guardan en Postgres y
// sobreviven a los reinicios. SIN esa variable los datos viven en la memoria de la instancia y desaparecen cuando una
// plataforma serverless la destruye (ADR 0003 y 0008): sirve para ver la aplicación, no como servicio real.
//
// Por qué la configuración se arma aquí y no con `loadConfig()`:
//   - no hay `.env` en el despliegue (la configuración viene de las variables de entorno de Vercel);
//   - las funciones no escuchan en un puerto: PORT no existe y no hace falta;
//   - el frontend lo sirve Vercel como archivos estáticos (SERVE_FRONTEND=false) y las cabeceras de seguridad las
//     aplica Vercel desde vercel.json.
import { createApp } from "../server/src/app.js";
import { parseEnv } from "../server/src/config/env.js";
import { createLazyRepository, createRepository } from "../server/src/repositories/index.js";
import { createTaskService } from "../server/src/services/task.service.js";
import { createLogger } from "../server/src/utils/logger.js";

const config = parseEnv({
  ...process.env,
  PORT: process.env.PORT ?? "0",
  SERVE_FRONTEND: "false",
  TRUST_PROXY: process.env.TRUST_PROXY ?? "true", // Vercel está detrás de un proxy: así el límite de peticiones ve la IP real
});

const logger = createLogger({ level: config.logLevel });

// Con DATABASE_URL (la inyecta la integración de Neon en Vercel) los datos son persistentes; sin ella, se guardan en memoria.
// La conexión y las migraciones se hacen en la primera petición de cada instancia, no al cargar el módulo.
const taskService = createTaskService({ repository: createLazyRepository(() => createRepository(config, logger)) });

export default createApp({ config, logger, taskService });
