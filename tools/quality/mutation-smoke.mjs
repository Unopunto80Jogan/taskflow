#!/usr/bin/env node
/**
 * Prueba de mutación manual: introduce un fallo concreto en el código, ejecuta los tests y exige que FALLEN.
 * Si un test no detecta el fallo ("mutante superviviente"), esa parte del código no está bien protegida.
 *
 * Uso: node tools/quality/mutation-smoke.mjs
 * Seguridad: cada archivo se restaura siempre (también si se interrumpe con Ctrl+C).
 *
 * Cada mutante indica qué carpetas de tests ejecutar (`tests`); por defecto, las del cliente. Así el servidor
 * se prueba con sus propios tests y la prueba completa sigue siendo rápida.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { listTestFiles } from "./test-files.mjs";

const CLIENT = ["test/unit", "test/integration"];
const SERVER = ["test/server"];
const FULL = [...CLIENT, ...SERVER];

/** @type {Array<{ name: string, file: string, find: string, to: string, tests?: string[] }>} */
const MUTANTS = [
  // --- Cliente: dominio (reglas puras de lectura) -------------------------------------------------------
  { name: "getStats divide entre cero", file: "public/js/domain/tasks.js", find: "progress: total === 0 ? 0 : Math.round((completed / total) * 100)", to: "progress: Math.round((completed / total) * 100)" },
  { name: "filtro pending devuelve las completadas", file: "public/js/domain/tasks.js", find: 'if (status === "pending" && task.completed) return false;', to: 'if (status === "pending" && !task.completed) return false;' },
  { name: "el filtro de prioridad se ignora", file: "public/js/domain/tasks.js", find: 'if (priority !== "all" && task.priority !== priority) return false;', to: "" },
  { name: "la búsqueda no quita las tildes", file: "public/js/domain/tasks.js", find: '.replace(/[\\u0300-\\u036f]/g, "")', to: "" },
  { name: "la búsqueda exige solo UNA palabra en vez de todas", file: "public/js/domain/tasks.js", find: "terms.every((term) => haystack.includes(term))", to: "terms.some((term) => haystack.includes(term))" },
  { name: "sanitizeTasks admite ids repetidos", file: "public/js/domain/tasks.js", find: "if (!isTask(item) || seen.has(item.id)) continue;", to: "if (!isTask(item)) continue;" },
  { name: "límite de título exclusivo (>= en vez de >)", file: "public/js/domain/validation.js", find: "value.length > MAX_TITLE_LENGTH", to: "value.length >= MAX_TITLE_LENGTH" },
  { name: "normalizeTitle no colapsa espacios", file: "public/js/domain/validation.js", find: '.replace(/\\s+/g, " ")', to: "" },

  // Mutante EQUIVALENTE descartado a propósito: `chain = run.then(() => undefined, () => undefined)` frente a `chain = run`.
  // `enqueue` solo recibe operaciones envueltas por `mutate`, que captura todos los errores, así que `run` nunca se
  // rechaza y esa protección es una defensa para futuros llamadores, no una rama alcanzable. Escribir un test artificial
  // solo para matarlo sería hacer trampa con la métrica.
  // --- Cliente: almacén de estado ----------------------------------------------------------------------
  { name: "la tarea nueva se añade al final", file: "public/js/state/store.js", find: "tasks: [task, ...state.tasks.filter((t) => t.id !== task.id)]", to: "tasks: [...state.tasks, task]" },
  { name: "addTask no valida el título antes de ir a la red", file: "public/js/state/store.js", find: "if (!checked.ok) throw new ValidationError(checked.error);\n      /** @type {Record<string, unknown>} */\n      const body", to: "/** @type {Record<string, unknown>} */\n      const body" },
  { name: "setStatus acepta cualquier valor", file: "public/js/state/store.js", find: "if (isStatusFilter(status)) setCriteria", to: "if (status) setCriteria" },
  { name: "cambiar un filtro no cancela la edición", file: "public/js/state/store.js", find: "criteria: { ...state.criteria, ...change }, editingId: null,", to: "criteria: { ...state.criteria, ...change }," },
  { name: "startEdit no comprueba que la tarea exista", file: "public/js/state/store.js", find: "if (state.tasks.some((task) => task.id === id)) setState({ editingId: id,", to: "if (id) setState({ editingId: id," },
  { name: "saveEdit no cierra el editor", file: "public/js/state/store.js", find: "replaceTask(asTask(await api.updateTask(id, body))), editingId: null, lastAddedId: null", to: "replaceTask(asTask(await api.updateTask(id, body))), lastAddedId: null" },
  { name: "la búsqueda no se limita a 120 caracteres", file: "public/js/state/store.js", find: "query.slice(0, MAX_TITLE_LENGTH)", to: "query" },
  { name: "toggleTask envía el mismo estado en vez de invertirlo", file: "public/js/state/store.js", find: "{ completed: !current.completed }", to: "{ completed: current.completed }" },
  { name: "removeTask no quita la tarea de la lista", file: "public/js/state/store.js", find: "return { tasks: state.tasks.filter((task) => task.id !== id), editingId:", to: "return { tasks: state.tasks, editingId:" },
  { name: "las operaciones de escritura ya no van en serie", file: "public/js/state/store.js", find: "const run = chain.then(operation);", to: "const run = operation();" },
  { name: "busy no se apaga al terminar", file: "public/js/state/store.js", find: "if (pending === 0) setState({ busy: false });", to: "" },
  { name: "un 404 no resincroniza la lista", file: "public/js/state/store.js", find: "          await refresh();\n          return false;", to: "          return false;" },
  { name: "un suscriptor roto rompe el almacén en vez de aislarse", file: "public/js/state/store.js", find: 'console.error("Error en un suscriptor del estado:", error);', to: "throw error;" },
  { name: "los datos del servidor no se saneán al cargar", file: "public/js/state/store.js", find: 'setState({ tasks: sanitizeTasks(await api.listTasks()), status: "ready" });', to: 'setState({ tasks: await api.listTasks(), status: "ready" });' },

  // --- Cliente: capa de red -----------------------------------------------------------------------------
  { name: "un 5xx deja pasar el mensaje técnico del servidor", file: "public/js/api/client.js", find: "else if (response.status >= 500) message = MESSAGES.SERVER_ERROR;", to: "else if (response.status >= 500 && false) message = MESSAGES.SERVER_ERROR;" },
  { name: "la petición no tiene tiempo máximo", file: "public/js/api/client.js", find: "const timer = setTimeout(() => controller.abort(), timeoutMs);", to: "const timer = setTimeout(() => {}, timeoutMs);" },
  { name: "el id no se codifica en la URL", file: "public/js/api/client.js", find: "request(\"PATCH\", `/tasks/${encodeURIComponent(id)}`, changes)", to: "request(\"PATCH\", `/tasks/${id}`, changes)" },
  { name: "ningún fallo se considera reintentable", file: "public/js/api/client.js", find: "return this.status === 0 || this.status >= 500 || this.status === 429;", to: "return false;" },
  { name: "listTasks acepta respuestas que no son una lista", file: "public/js/api/client.js", find: "if (!Array.isArray(data)) throw", to: "if (false) throw" },

  // --- Cliente: vista y eventos -------------------------------------------------------------------------
  { name: "XSS: el título se escribe con innerHTML", file: "public/js/ui/view.js", find: "title.textContent = task.title;", to: "title.innerHTML = task.title;" },
  { name: "XSS: el mensaje de error de red se escribe con innerHTML", file: "public/js/ui/view.js", find: 'networkErrorMessage.textContent = state.error?.message ?? "";', to: 'networkErrorMessage.innerHTML = state.error?.message ?? "";' },
  { name: "el aviso de error de red nunca se muestra", file: "public/js/ui/view.js", find: "networkError.hidden = state.error === null;", to: "networkError.hidden = true;" },
  { name: "se dice 'sin tareas' mientras todavía carga", file: "public/js/ui/view.js", find: 'emptyState.hidden = state.view !== "list" || visible.length > 0 || state.status !== "ready";', to: 'emptyState.hidden = state.view !== "list" || visible.length > 0;' },
  { name: "el botón de enviar no se desactiva mientras se espera", file: "public/js/ui/view.js", find: "submitButton.disabled = state.busy;", to: "submitButton.disabled = false;" },
  { name: "el contador de resultados no se actualiza", file: "public/js/ui/view.js", find: 'resultsCount.textContent = state.tasks.length === 0 ? "" :', to: 'resultsCount.textContent = true ? "" :' },
  { name: "Limpiar filtros siempre visible", file: "public/js/ui/view.js", find: "clearFiltersButton.hidden = !filtered;", to: "clearFiltersButton.hidden = false;" },
  { name: "un envío mientras hay una operación en curso duplica la tarea", file: "public/js/app.js", find: "    if (store.getState().busy) return;", to: "    if (false) return;" },
  { name: "se pierde el foco al eliminar", file: "public/js/app.js", find: "    view.focusAfterRemove();\n", to: "" },
  { name: "se pierde el foco al completar", file: "public/js/app.js", find: '    view.focusTask(id, ".task-check");', to: "" },
  { name: "se pierde el foco tras guardar la edición", file: "public/js/app.js", find: 'view.focusTask(edit.id, ".task-edit");', to: "void 0;" },
  { name: "cualquier tecla cancela la edición", file: "public/js/app.js", find: 'if (event.key !== "Escape") return;', to: "" },
  { name: "al abrir la edición no se enfoca el título", file: "public/js/app.js", find: "      view.focusEditTitle();\n", to: "" },

  // --- Servidor: lógica de negocio y validación ---------------------------------------------------------
  { name: "borrar o editar un id inexistente ya no lanza NOT_FOUND", file: "server/src/services/task.service.js", find: "if (!task) throw fail(NOT_FOUND);", to: "", tests: SERVER },
  { name: "la tarea nueva se guarda al final en vez de la primera", file: "server/src/repositories/memory.repository.js", find: "tasks = [clone(task), ...tasks];", to: "tasks = [...tasks, clone(task)];", tests: SERVER },
  { name: "eliminarCompletadas borra las pendientes", file: "server/src/repositories/memory.repository.js", find: "tasks = tasks.filter((task) => !task.completed);", to: "tasks = tasks.filter((task) => task.completed);", tests: SERVER },
  { name: "el servicio devuelve referencias internas en vez de copias", file: "server/src/repositories/memory.repository.js", find: "const clone = (value) => structuredClone(value);", to: "const clone = (value) => value;", tests: SERVER },
  { name: "un título vacío se acepta", file: "server/src/validators/task.validator.js", find: 'if (title.length === 0) return { error: "El título no puede estar vacío." };', to: "", tests: SERVER },
  { name: "el límite de título del servidor es exclusivo", file: "server/src/validators/task.validator.js", find: "if (title.length > MAX_TITLE_LENGTH)", to: "if (title.length >= MAX_TITLE_LENGTH)", tests: SERVER },
  { name: "POST acepta campos que no debería (asignación masiva)", file: "server/src/validators/task.validator.js", find: ".filter((key) => !allowed.includes(key))", to: ".filter(() => false)", tests: SERVER },
  { name: "el cronómetro no suma el tiempo transcurrido", file: "server/src/services/task.service.js", find: "timeSpentMs: before.timeSpentMs + Math.max(0, now() - before.timerStartedAt)", to: "timeSpentMs: before.timeSpentMs", tests: SERVER },
  { name: "completar una tarea no detiene su cronómetro", file: "server/src/services/task.service.js", find: "next.timerStartedAt = null;", to: "next.timerStartedAt = next.timerStartedAt;", tests: SERVER },
  { name: "un cronómetro en marcha se puede reiniciar", file: "server/src/services/task.service.js", find: "if (before.completed || before.timerStartedAt !== null) throw fail(CONFLICT);", to: "if (before.completed) throw fail(CONFLICT);", tests: SERVER },
  { name: "una tarea completada se puede cronometrar", file: "server/src/services/task.service.js", find: "if (before.completed || before.timerStartedAt !== null) throw fail(CONFLICT);", to: "if (before.timerStartedAt !== null) throw fail(CONFLICT);", tests: SERVER },
  { name: "la tarea repetitiva no genera la siguiente", file: "server/src/services/task.service.js", find: "if (!before.completed && after.completed) await nextOccurrence(after);", to: "", tests: SERVER },
  { name: "completedAt no se borra al reabrir", file: "server/src/services/task.service.js", find: "} else if (task.completed && !next.completed) {", to: "} else if (false) {", tests: SERVER },
  { name: "completed deja de seguir a status", file: "server/src/services/task.service.js", find: "next.completed = next.status === \"done\";", to: "next.completed = task.completed;", tests: SERVER },
  { name: "se acepta una fecha límite anterior al inicio", file: "server/src/services/task.service.js", find: "if (task.startDate && task.dueDate && task.dueDate < task.startDate) throw fail(INVALID_DATES);", to: "", tests: SERVER },
  { name: "la repetición mensual se pasa al mes siguiente", file: "server/src/domain/dates.js", find: "Math.min(day, lastDayOfTarget)", to: "day", tests: SERVER },
  { name: "se acepta el 30 de febrero", file: "server/src/domain/dates.js", find: "return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;", to: "return true;", tests: SERVER },
  { name: "status y completed incoherentes se aceptan", file: "server/src/validators/task.validator.js", find: "(value.status === \"done\") !== value.completed", to: "false", tests: SERVER },
  { name: "más etiquetas del máximo", file: "server/src/validators/task.validator.js", find: "if (value.length > MAX_LABELS)", to: "if (false)", tests: SERVER },
  { name: "etiquetas repetidas se conservan", file: "server/src/validators/task.validator.js", find: "if (!labels.some((existing) => existing.toLowerCase() === label.toLowerCase())) labels.push(label);", to: "labels.push(label);", tests: SERVER },
  { name: "subtareas con campos ajenos se aceptan", file: "server/src/validators/task.validator.js", find: "if (Object.keys(raw).some((key) => ![\"id\", \"text\", \"done\"].includes(key)))", to: "if (false)", tests: SERVER },
  { name: "una fecha límite anterior al inicio se acepta en el validador", file: "server/src/validators/task.validator.js", find: "value.dueDate < value.startDate", to: "false", tests: SERVER },
  { name: "Postgres lista la más antigua primero", file: "server/src/repositories/postgres.repository.js", find: "\"ORDER BY seq DESC\"", to: "\"ORDER BY seq ASC\"", tests: SERVER },
  { name: "Postgres borra las pendientes en vez de las hechas", file: "server/src/repositories/postgres.repository.js", find: "DELETE FROM tasks WHERE status = 'done' RETURNING id", to: "DELETE FROM tasks WHERE status <> 'done' RETURNING id", tests: SERVER },
  { name: "Postgres: replaceAll invierte el orden de la lista", file: "server/src/repositories/postgres.repository.js", find: "[...tasks].reverse().map", to: "[...tasks].map", tests: SERVER },
  { name: "Postgres: borrar un id inexistente dice que existía", file: "server/src/repositories/postgres.repository.js", find: "RETURNING id\", [id])).length > 0", to: "RETURNING id\", [id])).length >= 0", tests: SERVER },
  { name: "Postgres: actualizar un id inexistente dice que existía", file: "server/src/repositories/postgres.repository.js", find: "return (await db.query(UPDATE_TASK, taskParams(task))).length > 0;", to: "return (await db.query(UPDATE_TASK, taskParams(task))).length >= 0;", tests: SERVER },
  { name: "Postgres: completed deja de derivarse del estado", file: "server/src/repositories/postgres.repository.js", find: "completed: row.status === \"done\",", to: "completed: false,", tests: SERVER },
  { name: "las migraciones ya aplicadas se repiten", file: "server/src/db/migrate.js", find: "if (applied.has(migration.version)) continue;", to: "", tests: SERVER },
  { name: "se aceptan migraciones desordenadas", file: "server/src/db/migrate.js", find: "version <= previous", to: "false", tests: SERVER },
  { name: "DATABASE_URL acepta cualquier protocolo", file: "server/src/config/env.js", find: "![\"postgres:\", \"postgresql:\"].includes(parsed.protocol) || ", to: "", tests: SERVER },
  { name: "un fallo al inicializar el repositorio perezoso se guarda para siempre", file: "server/src/repositories/index.js", find: "      ready = null;\n", to: "", tests: SERVER },
  { name: "completed acepta cualquier tipo", file: "server/src/validators/task.validator.js", find: 'if (typeof value !== "boolean") return { error: "completed debe ser true o false." };', to: "", tests: SERVER },
  { name: "PATCH acepta un cuerpo vacío", file: "server/src/validators/task.validator.js", find: "if (errors.length === 0 && Object.keys(value).length === 0) {", to: "if (false) {", tests: SERVER },

  // --- Servidor: HTTP, errores y seguridad --------------------------------------------------------------
  { name: "crear responde 200 en vez de 201", file: "server/src/controllers/task.controller.js", find: "return res.status(201).location(", to: "return res.status(200).location(", tests: SERVER },
  { name: "borrar responde 200 en vez de 204", file: "server/src/controllers/task.controller.js", find: "taskService.eliminarTarea(req.params.id);\n      res.status(204).end();", to: "taskService.eliminarTarea(req.params.id);\n      res.status(200).end();", tests: SERVER },
  { name: "DELETE sobre la colección borra sin exigir ?completed=true", file: "server/src/controllers/task.controller.js", find: 'if (req.query.completed !== "true") {', to: "if (false) {", tests: SERVER },
  { name: "el 404 de NOT_FOUND se convierte en 500", file: "server/src/middlewares/error-handler.js", find: "if (error.message === NOT_FOUND) {", to: "if (false) {", tests: SERVER },
  { name: "el 500 filtra el mensaje técnico al cliente", file: "server/src/middlewares/error-handler.js", find: 'message: "Error interno del servidor"', to: "message: String(error.message)", tests: SERVER },
  { name: "los errores 4xx de Express se convierten en 500", file: "server/src/middlewares/error-handler.js", find: "(clientStatus) >= 400", to: "(clientStatus) >= 600", tests: SERVER },
  { name: "el límite de peticiones no limita", file: "server/src/middlewares/rate-limit.js", find: "if (entry.count > max) {", to: "if (false) {", tests: SERVER },
  { name: "CORS abierto a cualquier origen", file: "server/src/app.js", find: "origin: [...config.corsOrigins],", to: 'origin: "*",', tests: SERVER },
  { name: "no se aplican las cabeceras de seguridad", file: "server/src/app.js", find: "app.use(securityHeadersMiddleware(securityHeaders));", to: "", tests: SERVER },
  { name: "se anuncia la tecnología del servidor (X-Powered-By)", file: "server/src/app.js", find: 'app.disable("x-powered-by");', to: "", tests: SERVER },
  { name: "el límite del cuerpo JSON es de 10 MB", file: "server/src/app.js", find: 'express.json({ limit: "10kb" })', to: 'express.json({ limit: "10mb" })', tests: SERVER },
  { name: "no se exige Content-Type: application/json", file: "server/src/app.js", find: "api.use(requireJson);", to: "", tests: SERVER },
  { name: "las respuestas de la API se pueden cachear", file: "server/src/app.js", find: "api.use(noStore);", to: "", tests: SERVER },
  { name: "al apagar no se marca el servidor como no listo", file: "server/src/index.js", find: "app.locals.state.shuttingDown = true;", to: "", tests: SERVER },
  { name: "un X-Request-Id peligroso del cliente se acepta", file: "server/src/middlewares/request-id.js", find: "incoming && SAFE_ID.test(incoming) ?", to: "incoming ?", tests: SERVER },
  { name: "el 405 no informa de los verbos permitidos", file: "server/src/middlewares/method-not-allowed.js", find: '      .set("Allow", allowed.join(", "))\n      .status(405)', to: "      .status(405)", tests: SERVER },
  { name: "el servidor arranca sin PORT", file: "server/src/config/env.js", find: 'if (env.PORT === undefined || String(env.PORT).trim() === "") throw', to: "if (false) throw", tests: SERVER },
  { name: "CORS_ORIGIN admite orígenes con ruta", file: "server/src/config/env.js", find: "if (parsed.origin !== origin) throw", to: "if (false) throw", tests: SERVER },
  // --- Servidor: estadísticas, importación/exportación y almacenamiento (Planner) ------------------------
  { name: "una tarea completada el día límite cuenta como tarde", file: "server/src/domain/stats.js", find: "lateDays(task) <= 0);\n  const late", to: "lateDays(task) < 0);\n  const late", tests: SERVER },
  { name: "las vencidas incluyen las completadas", file: "server/src/domain/stats.js", find: "const overdue = open.filter(", to: "const overdue = tasks.filter(", tests: SERVER },
  { name: "vencida el mismo día límite", file: "server/src/domain/stats.js", find: "task.dueDate < today", to: "task.dueDate <= today", tests: SERVER },
  { name: "el tiempo trabajado ignora el cronómetro en marcha", file: "server/src/domain/stats.js", find: "task.timeSpentMs + (task.timerStartedAt === null ? 0 : Math.max(0, now - task.timerStartedAt))", to: "task.timeSpentMs", tests: SERVER },
  { name: "la mediana usa siempre el valor central superior", file: "server/src/domain/stats.js", find: "sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2", to: "sorted[middle]", tests: SERVER },
  { name: "el tiempo de ciclo se mide desde el inicio de la tarea y no desde su creación", file: "server/src/domain/stats.js", find: "Math.max(0, /** @type {number} */ (task.completedAt) - task.createdAt));\n  const tracked", to: "Math.max(0, /** @type {number} */ (task.completedAt)));\n  const tracked", tests: SERVER },
  { name: "la semana empieza en domingo", file: "server/src/domain/stats.js", find: "(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7", to: "new Date(`${iso}T00:00:00Z`).getUTCDay()", tests: SERVER },
  { name: "los porcentajes se calculan sobre cero sin protección", file: "server/src/domain/stats.js", find: "whole === 0 ? null :", to: "false ? null :", tests: SERVER },
  { name: "las últimas completadas se ordenan al revés", file: "server/src/domain/stats.js", find: "(b.completedAt) - /** @type {number} */ (a.completedAt)", to: "(a.completedAt) - /** @type {number} */ (b.completedAt)", tests: SERVER },
  { name: "la ventana semanal no se limita a 8 semanas", file: "server/src/domain/stats.js", find: "const WEEKS = 8;", to: "const WEEKS = 9;", tests: SERVER },
  { name: "el CSV no neutraliza las fórmulas", file: "server/src/services/transfer.js", find: "? `'${value}` : value);", to: "? value : value);", tests: SERVER },
  { name: "la importación acepta el id del archivo en un campo desconocido", file: "server/src/services/transfer.js", find: "const IGNORED_FIELDS = [\"id\", \"completed\", \"timerStartedAt\"];", to: "const IGNORED_FIELDS = [\"completed\", \"timerStartedAt\"];", tests: SERVER },
  { name: "la importación no limita el número de tareas", file: "server/src/services/transfer.js", find: "rawTasks.length > MAX_IMPORT_TASKS", to: "rawTasks.length > Infinity", tests: SERVER },
  { name: "la importación admite campos desconocidos", file: "server/src/services/transfer.js", find: "if (!check || name === \"completed\") {", to: "if (false) {", tests: SERVER },
  { name: "las comillas dobles de un CSV no se escapan", file: "server/src/services/transfer.js", find: "value.replace(/\"/g, '\"\"')", to: "value", tests: SERVER },
  { name: "el CSV no se entrecomilla aunque lleve comas", file: "server/src/services/transfer.js", find: "? `\"${value.replace(/\"/g, '\"\"')}\"` : value);", to: "? value : value);", tests: SERVER },
  { name: "la importación acepta una fecha de finalización anterior a la creación", file: "server/src/services/transfer.js", find: "value.completedAt < value.createdAt", to: "false", tests: SERVER },
  { name: "el modo merge sustituye todo", file: "server/src/services/task.service.js", find: "if (mode === \"replace\") await repository.replaceAll(tasks);", to: "if (true) await repository.replaceAll(tasks);", tests: SERVER },
  { name: "importar reutiliza el id del archivo", file: "server/src/services/task.service.js", find: "id: generateId(),\n          title: /** @type {string} */ (item.title),", to: "id: /** @type {string} */ (item.id ?? generateId()),\n          title: /** @type {string} */ (item.title),", tests: SERVER },
  { name: "importar no descarta el cronómetro en marcha", file: "server/src/services/task.service.js", find: "timeSpentMs: item.timeSpentMs ?? 0,\n          timerStartedAt: null,", to: "timeSpentMs: item.timeSpentMs ?? 0,\n          timerStartedAt: /** @type {any} */ (item).timerStartedAt ?? null,", tests: SERVER },
  { name: "el modo de importación no se valida", file: "server/src/controllers/task.controller.js", find: "if (mode !== \"merge\" && mode !== \"replace\") return", to: "if (false) return", tests: SERVER },
  { name: "el límite de 1 MB de la importación no se aplica a otras rutas", file: "server/src/app.js", find: "req.path === \"/tasks/import\" ? importJson", to: "true ? importJson", tests: SERVER },
  { name: "la variable de Neon con prefijo no se reconoce", file: "server/src/config/vercel-env.js", find: "\"TASKFLOW_DATABASE_URL\",", to: "", tests: SERVER },
  // --- Cliente: pantalla Planner (tablero, calendario, cronómetro, importación) ---------------------------
  { name: "Planner: el tablero mete todas las tareas en «por hacer»", file: "public/js/domain/tasks.js", find: "groups[task.status].push(task);", to: "groups.todo.push(task);" },
  { name: "Planner: la semana del calendario empieza en domingo", file: "public/js/domain/tasks.js", find: "const offset = (new Date(first).getUTCDay() + 6) % 7;", to: "const offset = new Date(first).getUTCDay();" },
  { name: "Planner: una tarea con fecha de hoy se marca como vencida", file: "public/js/domain/tasks.js", find: "if (task.dueDate < today) return \"overdue\";", to: "if (task.dueDate <= today) return \"overdue\";" },
  { name: "Planner: una tarea completada puede estar vencida", file: "public/js/domain/tasks.js", find: "if (task.dueDate === null || task.completed) return \"none\";", to: "if (task.dueDate === null) return \"none\";" },
  { name: "Planner: la duración no cambia a horas", file: "public/js/domain/tasks.js", find: "if (hours > 0) return", to: "if (hours > 99) return" },
  { name: "Planner: las tareas sin fecha aparecen en el calendario", file: "public/js/domain/tasks.js", find: "if (task.dueDate === null) continue;", to: "" },
  { name: "Planner: salir de la lista no cierra la edición", file: "public/js/state/store.js", find: "editingId: view === \"list\" ? state.editingId : null,", to: "editingId: state.editingId," },
  { name: "Planner: marcar una subtarea no la invierte", file: "public/js/state/store.js", find: "item.id === itemId ? { ...item, done: !item.done } : item", to: "item.id === itemId ? { ...item, done: item.done } : item" },
  { name: "Planner: las subtareas no se encuentran (fila anidada)", file: "public/js/app.js", find: "element?.closest(\"li[data-id]\")", to: "element?.closest(\"li\")" },
  { name: "Planner: la importación no limita el tamaño del archivo", file: "public/js/app.js", find: "file.size > MAX_IMPORT_BYTES", to: "file.size > Infinity" },
  { name: "Planner: el calendario no resume los días con muchas tareas", file: "public/js/ui/view.js", find: "const CALENDAR_DAY_LIMIT = 3;", to: "const CALENDAR_DAY_LIMIT = 300;" },
  { name: "Planner: las vistas no se alternan (siempre la lista)", file: "public/js/ui/view.js", find: "list.hidden = state.view !== \"list\";", to: "list.hidden = false;" },
  // --- Panel de estadísticas: filtros del servidor y gráficos del cliente ---------------------------------
  { name: "Panel: el periodo excluye el último día (to exclusivo)", file: "server/src/domain/stats.js", find: "created > filters.to) return false;", to: "created >= filters.to) return false;", tests: SERVER },
  { name: "Panel: el periodo excluye el primer día (from exclusivo)", file: "server/src/domain/stats.js", find: "created < filters.from) return false;", to: "created <= filters.from) return false;", tests: SERVER },
  { name: "Panel: las opciones del selector salen de las tareas filtradas", file: "server/src/domain/stats.js", find: "labels: distinctSorted(tasks.flatMap((task) => task.labels)),", to: "labels: distinctSorted(filterForStats(tasks, filters).flatMap((task) => task.labels)),", tests: SERVER },
  { name: "Panel: el filtro por etiqueta se invierte", file: "server/src/domain/stats.js", find: "!task.labels.includes(filters.label)", to: "task.labels.includes(filters.label)", tests: SERVER },
  { name: "Panel: un periodo de un solo día se rechaza (to <= from)", file: "server/src/validators/stats.validator.js", find: "value.to < value.from", to: "value.to <= value.from", tests: SERVER },
  { name: "Panel: se aceptan parámetros desconocidos", file: "server/src/validators/stats.validator.js", find: "if (!ALLOWED.includes(key))", to: "if (false)", tests: SERVER },
  { name: "Panel: el porcentaje se escribe en bloques demasiado estrechos", file: "public/js/dashboard/charts.js", find: "if (share >= 14)", to: "if (share >= 0)" },
  { name: "Panel: una barra de valor 0 desaparece (mínimo 2 %)", file: "public/js/dashboard/charts.js", find: "Math.max(2, (row.value / max) * 100)", to: "Math.max(0, (row.value / max) * 100)" },
  { name: "Panel: el cursor elige la semana anterior en vez de la más cercana", file: "public/js/dashboard/charts.js", find: "Math.round(((px - m.l)", to: "Math.floor(((px - m.l)" },
  { name: "Panel: los conteos admiten marcas decimales", file: "public/js/dashboard/charts.js", find: "const step = integer ? Math.max(1, found) : found;", to: "const step = found;" },
  { name: "Panel: una respuesta antigua pisa a la reciente", file: "public/js/dashboard/dashboard.js", find: "if (mine !== sequence) return false; // llegó", to: "if (false) return false; // llegó" },
  { name: "Panel: «Quitar filtros» siempre oculto", file: "public/js/dashboard/dashboard.js", find: "clearButton.hidden = Object.keys(filters).length === 0;", to: "clearButton.hidden = true;" },
  { name: "Panel: el tooltip puede salirse de la ventana", file: "public/js/dashboard/charts.js", find: "Math.min(x + 12, viewport - width - 8)", to: "x + 12" },
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, content] of originals) writeFileSync(file, content);
};
process.on("SIGINT", () => {
  restoreAll();
  process.exit(130);
});

const { NODE_TEST_CONTEXT: _ignored, ...env } = process.env;
// MUTATION_ONLY=<texto> ejecuta solo los mutantes cuyo nombre lo contiene (útil tras un cambio pequeño, sin repetir los 67)
const only = process.env.MUTATION_ONLY ? new RegExp(process.env.MUTATION_ONLY, "i") : null;
let survivors = 0;

/** @param {string[]} dirs */
const runTests = (dirs) => spawnSync(process.execPath, ["--test", ...listTestFiles(dirs)], { env, encoding: "utf8" });

try {
  // Antes de mutar, los tests deben pasar: si no, el resultado no significaría nada.
  const baseline = runTests(FULL);
  if (baseline.status !== 0) {
    console.error("Los tests ya fallan SIN mutar. Arréglalos primero.\n" + baseline.stdout.slice(-800));
    process.exit(2);
  }

  for (const mutant of MUTANTS.filter((x) => !only || only.test(x.name))) {
    const path = resolve(mutant.file);
    const source = readFileSync(path, "utf8");
    if (!source.includes(mutant.find)) {
      console.error(`MUTANTE OBSOLETO (no se encuentra el texto): ${mutant.name}`);
      survivors++;
      continue;
    }
    originals.set(path, source);
    writeFileSync(path, source.replace(mutant.find, () => mutant.to));
    const run = runTests(mutant.tests ?? CLIENT);
    writeFileSync(path, source);
    originals.delete(path);

    const killed = run.status !== 0;
    if (!killed) survivors++;
    console.log(`${killed ? "detectado   " : "SUPERVIVIENTE"}  ${mutant.name}`);
  }
} finally {
  restoreAll();
}

const executed = MUTANTS.filter((x) => !only || only.test(x.name)).length;
const killedCount = executed - survivors;
console.log(`\nMutantes detectados: ${killedCount}/${executed}`);
process.exit(survivors === 0 ? 0 : 1);
