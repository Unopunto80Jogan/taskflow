# 0004. Validación manual y estricta en la frontera de red

**Estado:** Aceptada

## Contexto

«No podéis confiar jamás en los datos que envía el cliente.» Cualquier cliente (el formulario, `curl`, Postman, un atacante) puede saltarse la validación del navegador. El enunciado propone validación defensiva con sentencias `if`.

## Decisión

- La validación es una **capa propia** (`server/src/validators/task.validator.js`), de funciones **puras** que reciben el cuerpo y devuelven `{ ok: true, value }` o `{ ok: false, errors }`. El controlador solo decide qué hacer con el resultado.
- **Estricta**:
  - se **rechazan los campos desconocidos** (impide la *asignación masiva*: que un cliente intente fijar `id`, `createdAt` o `completed` al crear);
  - los tipos se comprueban de forma exacta (`completed` es un booleano, no `"true"` ni `1`);
  - el título se **normaliza** (espacios colapsados y recortados) y se valida **después** de normalizar, con límite de 120 caracteres;
  - el cuerpo debe ser un objeto: `null`, arrays y valores simples se rechazan;
  - **PUT exige todos los campos** (un reemplazo no adivina lo omitido); **PATCH exige al menos uno**.
- Se **acumulan todos los errores** y se devuelven por campo (`details`), para que el cliente los corrija de una vez.
- Las reglas coinciden con las del frontend (`MAX_TITLE_LENGTH`, prioridades), pero **no se importan de él**: el servidor no depende del código del cliente. Un test de contrato (`validators.test.js`) comprueba que no se desincronizan.

## Alternativas descartadas

- **Librería de esquemas (Zod, Joi, Ajv)**: sería razonable en un proyecto mayor y reduciría el código, pero el enunciado pide ver la validación manual y aquí añadiría una dependencia de producción para cuatro campos. Si el número de recursos crece, se reevaluaría.
- **Validar solo en el frontend**: inútil como medida de seguridad.
- **Aceptar y descartar en silencio los campos desconocidos**: oculta errores del cliente y complica el contrato.

## Consecuencias

- (+) Los tests unitarios de validación son baratos y exhaustivos (unicode, límites, tipos, contaminación de prototipo).
- (+) Un campo nuevo de la API obliga a tocar el validador y el contrato OpenAPI (el test de contrato lo detecta).
- (−) Hay que mantener a mano la coherencia con el frontend (cubierta por un test).
- La validación **no sustituye** a la salida segura: el servidor guarda el texto tal cual (un título con HTML se almacena como texto) y es el **cliente** quien lo pinta con `textContent`.
