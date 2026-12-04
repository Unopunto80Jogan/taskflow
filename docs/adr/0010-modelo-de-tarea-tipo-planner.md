# 0010. Modelo de tarea tipo Planner: estado, cronómetro, repetición e importación

**Estado:** Aceptada

## Contexto

La tarea original tenía título, prioridad y un booleano `completed`. El objetivo de la ampliación era acercarse a lo que ofrece un gestor de tareas de equipo (Microsoft Planner): fechas, estado de progreso, etiquetas, responsable, subtareas, control de tiempo, repetición y copia de seguridad. Había que hacerlo **sin romper el contrato v1** (`completed`) y manteniendo las invariantes en un solo sitio.

## Decisión

1. **`status` es la fuente de la verdad** (`todo` · `in_progress` · `done`); `completed` se **deriva** (`status === "done"`) y se mantiene en las respuestas por compatibilidad. Los dos se aceptan en la entrada, pero si llegan juntos deben coincidir.
2. **Fechas como calendario, no como instante:** `startDate` y `dueDate` son `AAAA-MM-DD` (validadas contra el calendario real: `2026-02-30` se rechaza). La fecha límite no puede ser anterior a la de inicio, también en un `PATCH` (el servicio comprueba el valor guardado).
3. **Campos que el cliente nunca fija:** `id`, `createdAt`, `completedAt`, `timeSpentMs` y `timerStartedAt` los gestiona el servidor; cualquier campo desconocido se rechaza (asignación masiva).
4. **Cronómetro en el servidor:** `POST /tasks/:id/timer/start` guarda el instante de inicio y `…/stop` suma el tiempo transcurrido. Arrancar uno en marcha, parar uno parado o cronometrar una tarea hecha es un **409 `CONFLICT`**. **Completar la tarea detiene el cronómetro** y suma el tramo en curso.
5. **Repetición (`daily`, `weekly`, `monthly`):** al completar una tarea repetitiva nace la **siguiente ocurrencia** con las fechas desplazadas, sin progreso y con las subtareas desmarcadas. En «mensual» el día se conserva y, si el mes es más corto, se usa su último día (31 de enero + 1 mes = 28 o 29 de febrero).
6. **Subtareas** (`checklist`, ≤ 30) con id propio: se pueden marcar desde la lista sin abrir el editor. Etiquetas ≤ 10 (sin distinguir mayúsculas al repetir), responsable ≤ 60 caracteres.
7. **Importar y exportar con una única validación:** el importador reutiliza **la misma tabla de reglas por campo** (`FIELD_CHECKS`) que la API, de modo que un archivo no puede colar nada que un `POST` rechazaría. Es **todo o nada** (con un error no se importa ninguna fila), indica fila y campo (`tasks[3].dueDate`), limita a 500 tareas y 1 MB, **ignora** `id`, `completed` y el cronómetro del archivo y asigna ids nuevos. El CSV neutraliza las celdas que empiezan por `=`, `+`, `-` o `@` (inyección de fórmulas) y las restaura al importar; admite coma o punto y coma (Excel en español).
8. **Importar «reemplazar» es explícito:** el modo por defecto es `merge`; `replace` sustituye todo en una transacción y la interfaz pide confirmación.

## Alternativas descartadas

- **Mantener `completed` y añadir `inProgress` como segundo booleano:** admite combinaciones imposibles (`completed` y `inProgress` a la vez).
- **Guardar el tiempo en el cliente:** se perdería al cerrar la pestaña y no podría agregarse en estadísticas.
- **Tareas repetitivas como una regla que se expande bajo demanda:** más potente (excepciones, fin de la serie) pero mucho más compleja; «crear la siguiente al completar» cubre el uso habitual y se entiende de un vistazo.
- **Importar sin transacción, fila a fila:** una importación a medias dejaría al usuario con datos mezclados.

## Consecuencias asumidas

- La repetición **no tiene fin ni excepciones**: se detiene borrando o quitando la repetición de la última ocurrencia.
- El cronómetro usa el **reloj del servidor**; un dispositivo con la hora mal ajustada solo desvía el número que se ve mientras corre.
- Un cambio de estado a mano (no por el cronómetro) no toca el tiempo acumulado.
- `completed` queda como campo heredado: si algún día se retira la v1, se quita sin tocar el modelo.
