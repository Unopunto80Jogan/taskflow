# 0006. Una sola imagen sirve la API y el frontend (un solo origen)

**Estado:** Aceptada

## Contexto

El frontend (HTML, CSS y JavaScript) y la API deben comunicarse. Hay dos formas habituales: servirlos desde **orígenes distintos** (por ejemplo, el frontend en un CDN y la API en otro dominio) o desde **el mismo**.

## Decisión

El servidor Express sirve **también** la carpeta `public/` (`SERVE_FRONTEND=true` por defecto). La API vive bajo `/api/v1` en el mismo origen que la página. El prefijo se lee de `<meta name="api-base-url" content="/api/v1">` del HTML.

## Por qué

- **Sin CORS en el camino principal**: las peticiones son de mismo origen; no hace falta abrir la API a otros sitios.
- **La CSP del frontend sigue siendo estricta**: `connect-src 'self'` ya permite `fetch` al mismo origen. Con orígenes distintos habría que abrir `connect-src` a un dominio externo.
- **Un solo artefacto que desplegar**, un solo proceso, un solo registro de logs y una sola URL para el tutor.
- **Las mismas cabeceras de seguridad** que en producción: el servidor las lee de `vercel.json` (fuente única de verdad) y las aplica a todas las respuestas.

## CORS sigue disponible, deshabilitado por defecto

Si otro origen necesita consumir la API (por ejemplo, un frontend en otro dominio), se activa con `CORS_ORIGIN=https://ejemplo.com` (lista de **orígenes explícitos**; el comodín `*` se rechaza a propósito al arrancar). El servidor responde a las peticiones de verificación previa (`OPTIONS`) solo para esos orígenes. **Ojo:** un frontend en otro origen también necesitaría ampliar `connect-src` en la CSP; el servidor no puede hacerlo por él.

## Consecuencias

- (+) Mínima superficie de ataque y mínima configuración.
- (−) El frontend y la API se despliegan y escalan **juntos**; si algún día el frontend necesitara un CDN, habría que separar el despliegue (y entonces sí configurar CORS y la CSP).
