# 0007. Contrato uniforme de errores y 500 genérico

**Estado:** Aceptada

## Contexto

Un servidor no solo se juzga por lo que hace cuando todo va bien, sino por **cómo falla**. El enunciado pide mapear errores a códigos HTTP semánticos y no filtrar detalles técnicos en los 500.

## Decisión

1. **Una sola forma de error** en toda la API: `{ "error": { "code", "message", "details"? } }`. `code` es **estable y pensado para programas** (`VALIDATION_ERROR`, `NOT_FOUND`, `INVALID_JSON`...); `message` es **para personas**.
2. **Mapa semántico** en el middleware final de errores (4 parámetros: `err, req, res, next`):
   - el mensaje `NOT_FOUND` del servicio → **404**;
   - `entity.parse.failed` (JSON mal formado) → **400**; `entity.too.large` → **413**;
   - cualquier error que ya traiga un estado **4xx** propio (por ejemplo, una URL mal codificada que detecta Express) → ese 4xx;
   - **todo lo demás → 500 con el mensaje fijo «Error interno del servidor»**.
3. En un 500, la **traza completa va solo al log** (en `stderr`, con el identificador de la petición y su ruta), **nunca a la respuesta**: no se filtran rutas, versiones, cadenas de conexión ni consultas.
4. Un error 5xx que traiga su propio estado **no se respeta**: siempre sale como 500 genérico.
5. Los errores del **cliente** (4xx) **no se registran como errores del servidor**: no ensucian las alertas.
6. Cada respuesta lleva `X-Request-Id`; el cliente puede citarlo al reportar un problema y el operador encuentra su traza.
7. **Verbos no permitidos** responden **405** con la cabecera `Allow`; **rutas inexistentes**, **404 en JSON**.

## Alternativas descartadas

- **Devolver `err.message` al cliente**: cómodo para depurar, pero filtra detalles internos (un error de base de datos podría incluir credenciales o nombres de tablas).
- **Un 400 para todo error del cliente**: pierde información (`404` ≠ `415` ≠ `413`).
- **Códigos de error numéricos propios**: menos legibles que `NOT_FOUND`.

## Consecuencias

- (+) El frontend puede decidir qué hacer por `status` y `code` (por ejemplo, ofrecer «Reintentar» solo si es temporal).
- (+) Los tests comprueban que **ningún** secreto aparece en una respuesta 500 (`api.test.js`, `middlewares.test.js`).
- (−) Detectar `NOT_FOUND` por el **mensaje** del error es frágil (lo exige el enunciado); lo protegen las constantes compartidas (`NOT_FOUND` exportada por el servicio) y un test de mutación.
