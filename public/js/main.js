// Punto de entrada del navegador.
import { initApp } from "./app.js";
import { DEFAULT_BASE_URL, createApiClient } from "./api/client.js";

// El prefijo de la API se lee del HTML (<meta name="api-base-url">), así cambiarlo no exige tocar el código.
const baseUrl = document.querySelector('meta[name="api-base-url"]')?.getAttribute("content") || DEFAULT_BASE_URL;

initApp({ api: createApiClient({ baseUrl }) });
