#!/usr/bin/env bash
# Demostración de la API con salidas REALES: arranca el servidor en un puerto libre, ejecuta peticiones (las del
# flujo feliz y los errores intencionados) y muestra cada petición con su respuesta.
# Uso: bash scripts/api-demo.sh            (las salidas del README se generan con este script)
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

PORT="${DEMO_PORT:-3077}"
BASE="http://127.0.0.1:${PORT}/api/v1"

PORT="$PORT" LOG_LEVEL=silent ENV_FILE=/nonexistent node server/src/index.js &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null' EXIT
for _ in $(seq 1 50); do curl -s -o /dev/null "$BASE/health" && break; sleep 0.1; done

# Quita lo que varía entre ejecuciones (ids, fechas) y el puerto de la demostración
mask() {
  sed -E \
    -e 's#/tasks/[0-9a-f-]{36}#/tasks/<id>#g' \
    -e 's/"id":"[0-9a-f-]{36}"/"id":"<id>"/g' \
    -e 's/"createdAt":[0-9]+/"createdAt":<ms>/g' \
    -e 's/"uptimeSeconds":[0-9]+/"uptimeSeconds":<s>/' \
    -e "s/127\.0\.0\.1:${PORT}/localhost:3000/g"
}

# Muestra: título, la orden (entrecomillada para poder copiarla y pegarla), el estado HTTP y el cuerpo
show() {
  local title="$1"; shift
  echo "# $title"
  {
    printf '$ curl -s -i'
    for arg in "$@"; do
      case "$arg" in
        *[' {"']*) printf " '%s'" "$arg" ;;
        *) printf ' %s' "$arg" ;;
      esac
    done
    echo
  } | mask
  curl -s -i "$@" | tr -d '\r' | sed -E \
    -e '/^(Date|Connection|Keep-Alive|ETag|Content-Length|Vary|Cache-Control|Access-Control-[A-Za-z-]*|Content-Security-Policy|X-Frame-Options|X-Content-Type-Options|Referrer-Policy|Permissions-Policy|RateLimit-[A-Za-z]*|X-Request-Id):.*/d' | mask
  echo; echo
}

JSON='Content-Type: application/json'
show "Salud" "$BASE/health"
show "POST /tasks: crear (201 + Location)" -X POST "$BASE/tasks" -H "$JSON" -d '{"title":"  Aprender   Express ","priority":"high"}'
ID="$(curl -s "$BASE/tasks" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p' | head -1)"
show "GET /tasks: listar" "$BASE/tasks"
show "PATCH /tasks/:id: completar (solo cambia lo enviado)" -X PATCH "$BASE/tasks/$ID" -H "$JSON" -d '{"completed":true}'
show "PUT /tasks/:id: reemplazo total" -X PUT "$BASE/tasks/$ID" -H "$JSON" -d '{"title":"Aprender Express a fondo","priority":"medium","completed":false}'
show "DELETE /tasks/:id (204, sin cuerpo)" -X DELETE "$BASE/tasks/$ID"

echo "################ ERRORES INTENCIONADOS ################"
echo
show "POST sin título -> 400" -X POST "$BASE/tasks" -H "$JSON" -d '{}'
show "POST con campo no permitido -> 400" -X POST "$BASE/tasks" -H "$JSON" -d '{"title":"x","id":"forzado"}'
show "POST con JSON mal formado -> 400" -X POST "$BASE/tasks" -H "$JSON" -d '{"title": '
show "DELETE de una tarea que no existe -> 404" -X DELETE "$BASE/tasks/999"
show "PUT sobre la colección (verbo no permitido) -> 405" -X PUT "$BASE/tasks" -H "$JSON" -d '{}'
show "DELETE de la colección sin ?completed=true -> 400" -X DELETE "$BASE/tasks"
show "Ruta inexistente -> 404 en JSON" "$BASE/nada"
