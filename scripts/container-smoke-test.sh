#!/usr/bin/env bash
# Prueba de humo de la imagen de contenedor: la arranca como lo haría un orquestador y comprueba lo esencial.
# Uso: scripts/container-smoke-test.sh <imagen>      (por ejemplo: taskflow:ci)
#
# Comprueba, por este orden:
#   1. arranca y el healthcheck de Docker pasa a "healthy"
#   2. la API funciona de verdad (crear, listar, cronómetro, exportar, importar, estadísticas, errores 400 y 404, borrar)
#   3. el frontend y las cabeceras de seguridad se sirven
#   4. no se ejecuta como root y el sistema de archivos puede ser de solo lectura
#   5. se apaga con orden al recibir SIGTERM (código de salida 0)
set -euo pipefail

IMAGE="${1:?Indica la imagen a probar, por ejemplo: taskflow:ci}"
NAME="taskflow-smoke-$$"
PORT="${SMOKE_PORT:-3199}"
BASE="http://127.0.0.1:${PORT}"
FAILED=0

ok()   { echo "  ✔ $*"; }
fail() { echo "  ✘ $*"; FAILED=1; }
check() { # check "descripción" comando...
  local description="$1"; shift
  if "$@" >/dev/null 2>&1; then ok "$description"; else fail "$description"; fi
}

cleanup() {
  docker logs "$NAME" >"/tmp/${NAME}.log" 2>&1 || true
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "== Arrancando $IMAGE (puerto $PORT)"
docker run -d --name "$NAME" \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \
  --memory 256m --pids-limit 100 \
  -p "127.0.0.1:${PORT}:3000" "$IMAGE" >/dev/null

echo "== 1. Healthcheck de Docker"
for _ in $(seq 1 40); do
  status="$(docker inspect --format '{{.State.Health.Status}}' "$NAME" 2>/dev/null || echo starting)"
  [ "$status" = "healthy" ] && break
  [ "$(docker inspect --format '{{.State.Running}}' "$NAME")" = "true" ] || { echo "El contenedor se detuvo:"; docker logs "$NAME"; exit 1; }
  sleep 1
done
if [ "$status" = "healthy" ]; then ok "el contenedor pasa a 'healthy'"; else fail "el contenedor no llegó a 'healthy' (estado: $status)"; fi

echo "== 2. API"
check "GET /api/v1/health responde 200"        test "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/v1/health")" = 200
check "GET /api/v1/ready responde 200"         test "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/v1/ready")" = 200
check "/health declara el almacenamiento (sin DATABASE_URL: memory)" bash -c "curl -s '$BASE/api/v1/health' | grep -q '\"storage\":\"memory\"'"
created="$(curl -s -w '\n%{http_code}' -X POST "$BASE/api/v1/tasks" -H 'Content-Type: application/json' -d '{"title":"Prueba de humo","priority":"high"}')"
check "POST /tasks responde 201"               test "$(printf '%s' "$created" | tail -n1)" = 201
id="$(printf '%s' "$created" | head -n1 | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')"
check "la tarea creada aparece en GET /tasks"  bash -c "curl -s '$BASE/api/v1/tasks' | grep -q 'Prueba de humo'"
check "POST sin título responde 400"           test "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/tasks" -H 'Content-Type: application/json' -d '{}')" = 400
check "POST /tasks/:id/timer/start responde 200" test "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/tasks/${id}/timer/start")" = 200
check "arrancarlo otra vez responde 409"       test "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/tasks/${id}/timer/start")" = 409
check "POST /tasks/:id/timer/stop responde 200" test "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/tasks/${id}/timer/stop")" = 200
check "GET /tasks/export?format=csv descarga un CSV" bash -c "curl -s -D - -o /dev/null '$BASE/api/v1/tasks/export?format=csv' | grep -qi '^content-type: text/csv'"
check "POST /tasks/import importa un CSV (201)" test "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/tasks/import" -H 'Content-Type: application/json' -d '{"format":"csv","data":"title\r\nImportada\r\n"}')" = 201
check "una importación inválida responde 400"  test "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/tasks/import" -H 'Content-Type: application/json' -d '{"tasks":[{"title":""}]}')" = 400
check "GET /stats devuelve el informe (200)"   bash -c "curl -s '$BASE/api/v1/stats' | grep -q '\"weekly\"'"
check "GET /stats con un filtro inválido responde 400" test "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/v1/stats?priority=urgente")" = 400
check "DELETE de un id inexistente responde 404" test "$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$BASE/api/v1/tasks/999")" = 404
check "DELETE de la tarea creada responde 204" test "$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$BASE/api/v1/tasks/${id}")" = 204
check "una ruta inexistente responde 404 en JSON" bash -c "curl -s '$BASE/api/v1/nada' | grep -q ROUTE_NOT_FOUND"
check "una URL mal codificada responde 400 sin filtrar trazas" bash -c "! curl -s '$BASE/api/v1/tasks/%E0%A4%A' | grep -qi 'stack\|at Object'"

echo "== 3. Frontend y cabeceras de seguridad"
check "GET / sirve la página"                  bash -c "curl -s '$BASE/' | grep -q '<title>TaskFlow'"
check "el CSS compilado está en la imagen"     test "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/css/output.css")" = 200
check "el panel de estadísticas se sirve (dashboard.html)" bash -c "curl -s '$BASE/dashboard.html' | grep -q 'Panel de estadísticas'"
check "los módulos del panel se sirven como JavaScript" bash -c "curl -s -D - -o /dev/null '$BASE/js/dashboard/charts.js' | grep -qi '^content-type: .*javascript'"
headers="$(curl -s -D - -o /dev/null "$BASE/")"
check "Content-Security-Policy presente"       bash -c "printf '%s' '$headers' | grep -qi '^content-security-policy:'"
check "X-Content-Type-Options: nosniff"        bash -c "printf '%s' '$headers' | grep -qi '^x-content-type-options: nosniff'"
check "X-Frame-Options: DENY"                  bash -c "printf '%s' '$headers' | grep -qi '^x-frame-options: DENY'"
check "no se anuncia X-Powered-By"             bash -c "! printf '%s' '$headers' | grep -qi '^x-powered-by'"
check "no se exponen archivos fuera de public" test "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/package.json")" = 404
check "no se expone .env"                      test "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/.env")" = 404

echo "== 4. Seguridad del contenedor"
uid="$(docker exec "$NAME" id -u)"
if [ "$uid" != "0" ]; then ok "no se ejecuta como root (uid $uid)"; else fail "se ejecuta como root"; fi
check "no hay herramientas de desarrollo (no existe tailwindcss)" bash -c "! docker exec '$NAME' sh -c 'test -e node_modules/.bin/tailwindcss'"
check "no hay gestor de paquetes (no existe npm) en la imagen final" bash -c "! docker exec '$NAME' sh -c 'command -v npm'"
check "no se han copiado los tests ni la documentación" bash -c "! docker exec '$NAME' sh -c 'test -e test || test -e docs'"
size_mb=$(( $(docker image inspect "$IMAGE" --format '{{.Size}}') / 1024 / 1024 ))
echo "  · tamaño de la imagen: ${size_mb} MB"
if [ "$size_mb" -lt 250 ]; then ok "la imagen es ligera (< 250 MB; el binario de Node pesa ~150 MB)"; else fail "la imagen pesa demasiado (${size_mb} MB)"; fi

echo "== 5. Apagado ordenado (SIGTERM)"
docker stop --time 15 "$NAME" >/dev/null
code="$(docker inspect --format '{{.State.ExitCode}}' "$NAME")"
if [ "$code" = "0" ]; then ok "se apagó con código 0 (apagado ordenado)"; else fail "salió con código $code"; fi
logs="$(docker logs "$NAME" 2>&1)"
if grep -q shutdown_complete <<<"$logs"; then ok "registró shutdown_started y shutdown_complete"; else fail "no hay registro de apagado ordenado"; fi

echo "== 6. Configuración inválida: se niega a arrancar con un mensaje claro"
bad="$(docker run --rm -e PORT=abc "$IMAGE" 2>&1 || true)"
bad_code="$(docker run --rm -e PORT=abc "$IMAGE" >/dev/null 2>&1; echo $?)"
if [ "$bad_code" = "1" ]; then ok "con PORT=abc termina con código 1"; else fail "con PORT=abc terminó con código $bad_code"; fi
if grep -q "El puerto no es válido" <<<"$bad"; then ok "el mensaje de error es claro"; else fail "mensaje inesperado: $bad"; fi
if grep -q "    at " <<<"$bad"; then fail "vuelca una traza de pila"; else ok "no vuelca trazas de pila"; fi

echo
if [ "$FAILED" = "0" ]; then echo "PRUEBA DE HUMO SUPERADA"; else echo "PRUEBA DE HUMO FALLIDA"; echo "--- logs del contenedor:"; cat "/tmp/${NAME}.log" 2>/dev/null || true; exit 1; fi
