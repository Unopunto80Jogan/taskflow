// Punto de entrada del panel de estadísticas.
import { DEFAULT_BASE_URL, createApiClient } from "../api/client.js";
import { initDashboard } from "./dashboard.js";

// El prefijo de la API se lee del HTML (<meta name="api-base-url">), igual que en la página de tareas.
const baseUrl = document.querySelector('meta[name="api-base-url"]')?.getAttribute("content") || DEFAULT_BASE_URL;

initDashboard({ api: createApiClient({ baseUrl }) });
