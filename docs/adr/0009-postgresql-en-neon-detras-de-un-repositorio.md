# 0009. PostgreSQL (Neon) detrás de una interfaz de repositorio

**Estado:** Aceptada. Completa al [0003](0003-persistencia-en-memoria.md): la memoria sigue siendo el modo por defecto cuando no hay base de datos.

## Contexto

El [0003](0003-persistencia-en-memoria.md) dejó escrito el camino de salida: sustituir el array por una base de datos tocando solo la capa de servicio. En la demostración en Vercel el problema era real: cada instancia *serverless* tiene su propia memoria y se destruye cuando está inactiva, así que las tareas «desaparecían». Hacía falta persistencia de verdad sin renunciar a ejecutar el proyecto sin ninguna base de datos (desarrollo, tests, contenedor suelto).

## Decisión

1. **Un contrato de repositorio asíncrono** (`findAll`, `findById`, `insert`, `update`, `delete`, `deleteCompleted`, `replaceAll`) con dos implementaciones: **en memoria** (`memory.repository.js`) y **PostgreSQL** (`postgres.repository.js`). El servicio recibe el repositorio **inyectado** y no sabe cuál usa.
2. **Se elige por entorno:** si hay `DATABASE_URL` (o, en Vercel, `TASKFLOW_DATABASE_URL`, `TASKFLOW_POSTGRES_URL` o `POSTGRES_URL`, los nombres que crea la integración de Neon), se usa PostgreSQL; si no, memoria. `GET /health` informa de cuál (`"storage":"postgres"` o `"memory"`).
3. **Driver HTTP de Neon** (`@neondatabase/serverless`): cada consulta es una petición, sin conexiones TCP que mantener. Es lo adecuado para funciones *serverless*, donde una conexión por instancia agotaría el límite de la base de datos. El driver se importa de forma **diferida**: quien trabaja en memoria no lo carga.
4. **Migraciones versionadas en código** (`db/migrations.js`), **idempotentes** (`IF NOT EXISTS`) y serializadas con `pg_advisory_xact_lock`, de modo que varias instancias que arranquen a la vez no se pisan. Se registran en la tabla `schema_migrations`.
5. **Solo consultas parametrizadas** (`$1`, `$2`…): ningún valor del usuario se concatena en el texto SQL (defensa contra la inyección). Además, restricciones `CHECK` en la tabla como defensa en profundidad.
6. **La cadena de conexión es una contraseña:** se valida al arrancar, pero los errores **nunca** repiten su valor y tampoco aparece en los logs.
7. **Los tests ejecutan el SQL real** con **PGlite** (PostgreSQL compilado a WebAssembly), sin red ni instalación, y **los mismos tests de contrato corren contra los dos repositorios**.
8. Repositorio **perezoso** en el adaptador de Vercel: si la conexión falla al arrancar, la siguiente petición vuelve a intentarlo en lugar de dejar la función rota hasta que se recicle.

## Alternativas descartadas

- **SQLite en un archivo:** no sirve en *serverless* (el disco es efímero) y obligaría a otro camino para producción.
- **Un ORM (Prisma, Drizzle):** añade peso, un paso de generación y una dependencia grande para una sola tabla; el SQL son cuatro sentencias.
- **MongoDB / un servicio de documentos:** el modelo es relacional y fijo; no aportaba nada sobre PostgreSQL.
- **`pg` con *pool* de conexiones:** cada instancia *serverless* abriría su propio *pool*; el driver HTTP lo evita.
- **Mocks de la base de datos en los tests:** probarían una imitación. PGlite prueba restricciones, tipos y transacciones reales.

## Consecuencias asumidas

- **Dos modos de ejecución** que probar: por eso los tests de contrato del repositorio son compartidos.
- **Sin `DATABASE_URL` en Vercel el modo memoria pierde datos:** es fácil no darse cuenta (ya ocurrió: la integración de Neon crea variables con prefijo y el código buscaba solo `DATABASE_URL`). Por eso `/health` declara el almacenamiento y el adaptador acepta los nombres de la integración.
- **Una sola lista compartida:** no hay usuarios; la base de datos no cambia eso.
- `replaceAll` (importar en modo «reemplazar») usa **una transacción**: o se cambia todo o nada.
- Cambiar el esquema exige **añadir** una migración nueva; las ya aplicadas no se editan.
