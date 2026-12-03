# 0005. `fetch` en lugar de Axios en el cliente

**Estado:** Aceptada

## Contexto

El frontend debe consumir la API. El enunciado admite «la API nativa `fetch` (o la librería `axios`)». El frontend es JavaScript sin paso de empaquetado y su Content-Security-Policy es estricta (`script-src 'self'`, sin orígenes de terceros).

## Decisión

Se usa **`fetch` nativo**, envuelto en una capa propia (`public/js/api/client.js`) que:

- traduce los errores HTTP (4xx, 5xx) y de red a **un único tipo, `ApiError`**, con `status`, `code`, `details` y `retryable`;
- impone un **tiempo máximo** por petición con `AbortController` (sin él, una caída del servidor dejaría la interfaz cargando para siempre);
- **nunca muestra al usuario el texto de un 5xx** (puede ser técnico) y muestra mensajes en español aptos para personas;
- trata la respuesta como **entrada no fiable** (valida que sea JSON y que la lista sea un array);
- recibe `fetch` por inyección, de modo que se prueba sin red.

## Alternativas descartadas

- **Axios**: aporta interceptores, instancias y errores automáticos, pero obligaría a cargarlo desde un CDN (choca con la CSP) o a introducir un empaquetador, y añade una dependencia de terceros. Lo que aporta aquí ya está en unas 100 líneas cubiertas por 20 tests. Más detalle en [`docs/backend-api.md`](../backend-api.md).
- **`XMLHttpRequest`**: API antigua y más verbosa.

## Consecuencias

- (+) Cero dependencias en el navegador; la CSP se mantiene intacta.
- (+) Un único punto donde cambiar cómo se gestionan los errores de red.
- (−) Si hiciera falta autenticación con renovación de tokens, reintentos con *backoff* o muchos interceptores, habría que implementarlo a mano o reconsiderar Axios / `ky`.
