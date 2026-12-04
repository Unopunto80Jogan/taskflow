# 0003. Persistencia en memoria detrás de una interfaz de servicio

**Estado:** Aceptada para el modo sin base de datos. El modo con PostgreSQL lo recoge el [0009](0009-postgresql-en-neon-detras-de-un-repositorio.md), que cumple el «camino de salida» de este ADR.

## Contexto

El enunciado indica: «como aún no conectaremos una base de datos real, utilizaremos un array global en memoria (`let tasks = []`) como persistencia simulada». La Fase 1 guardaba los datos en LocalStorage del navegador; en la Fase 3 deben pasar al servidor.

## Decisión

- Las tareas viven en un **array en memoria dentro de una instancia de servicio** (`createTaskService()`), con la interfaz que usaría una base de datos: `obtenerTodas`, `obtenerPorId`, `crearTarea`, `reemplazarTarea`, `actualizarTarea`, `eliminarTarea` y `eliminarCompletadas`.
- El servicio **devuelve copias**, nunca referencias internas, y trata el array como inmutable (cada cambio crea uno nuevo).
- Los nombres de los métodos siguen el enunciado (`obtenerTodas`, `crearTarea`, `eliminarTarea`).
- Un servicio inexistente lanza `new Error("NOT_FOUND")`; el middleware de errores lo traduce a HTTP 404.

## Consecuencias asumidas

- **Los datos se pierden al reiniciar el proceso** (o al reiniciar el contenedor). Es una limitación declarada, no un fallo.
- **No se comparten entre réplicas**: con dos instancias, cada una tendría tareas distintas. Por eso, hoy, el servidor debe ejecutarse en **una sola instancia**.
- **En una plataforma *serverless*** (por ejemplo, funciones de Vercel) cada instancia tiene su propia memoria y se destruye cuando está inactiva: los datos parecerían «desaparecer». Por eso el contenedor es el artefacto de despliegue principal (ver [0008](0008-contenedor-y-despliegue.md)).
- El **límite de peticiones** (`rate-limit`) tiene la misma restricción: su contador también es local a cada proceso.

## Camino de salida

Sustituir el array por una base de datos (PostgreSQL, SQLite, MongoDB) cambia **solo** `services/task.service.js`: controladores, rutas, contrato de la API y tests de integración siguen valiendo. Los tests de la capa de servicio se convertirían en tests contra una base de datos de pruebas, y harían falta migraciones y un *healthcheck* de la conexión en `/ready`.
