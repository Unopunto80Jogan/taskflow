// Adaptador para las funciones de Vercel (opcional, pensado para una DEMOSTRACIÓN).
//
// Vercel ejecuta este archivo como una función: exporta la aplicación Express (que es una función (req, res)) y
// Vercel la invoca por cada petición. El resto de la aplicación es EXACTAMENTE la misma que en el contenedor.
//
// LIMITACIÓN IMPORTANTE (ADR 0003 y 0008): los datos viven en la memoria de la instancia. En una plataforma
// serverless cada instancia tiene su propia memoria y se destruye cuando está inactiva, así que las tareas pueden
// aparecer y desaparecer. Sirve para ver la aplicación funcionando, NO como servicio real.
//
// Por qué la configuración se arma aquí y no con `loadConfig()`:
//   - no hay `.env` en el despliegue (la configuración viene de las variables de entorno de Vercel);
//   - las funciones no escuchan en un puerto: PORT no existe y no hace falta;
//   - el frontend lo sirve Vercel como archivos estáticos (SERVE_FRONTEND=false) y las cabeceras de seguridad las
//     aplica Vercel desde vercel.json.
import { createApp } from "../server/src/app.js";
import { parseEnv } from "../server/src/config/env.js";
import { createLogger } from "../server/src/utils/logger.js";

const config = parseEnv({
  ...process.env,
  PORT: process.env.PORT ?? "0",
  SERVE_FRONTEND: "false",
  TRUST_PROXY: process.env.TRUST_PROXY ?? "true", // Vercel está detrás de un proxy: así el límite de peticiones ve la IP real
});

export default createApp({ config, logger: createLogger({ level: config.logLevel }) });
