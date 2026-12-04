# syntax=docker/dockerfile:1
#
# Imagen de producción de TaskFlow (API REST + frontend estático en un solo proceso).
# Tres etapas para que la imagen final lleve SOLO lo necesario:
#   deps    -> dependencias de producción (express, cors, dotenv)
#   build   -> compila el CSS de Tailwind (necesita las herramientas de desarrollo)
#   runtime -> la imagen que se despliega: Alpine pelado + el binario de Node. Sin npm, sin yarn, sin compiladores,
#              sin tests, sin herramientas y sin root.

ARG NODE_VERSION=22

# ---------------------------------------------------------------------------------------------
# 1) Dependencias de producción
# ---------------------------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
# Primero solo los manifiestos: mientras no cambien, Docker reutiliza esta capa (builds mucho más rápidos).
COPY package.json package-lock.json ./
COPY server/package.json server/package.json
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts

# ---------------------------------------------------------------------------------------------
# 2) Compilación del CSS
# ---------------------------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/package.json
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts
COPY tailwind.config.cjs ./
COPY src ./src
COPY public ./public
RUN npm run build

# ---------------------------------------------------------------------------------------------
# 3) Imagen final
# ---------------------------------------------------------------------------------------------
# Se parte de Alpine "pelado" y se copia SOLO el binario de Node. Borrar npm en una capa posterior no serviría: las
# capas de Docker son aditivas y la imagen seguiría pesando lo mismo. Así npm y yarn ni siquiera existen: no hay
# `npm install` posible dentro del contenedor y la superficie de ataque es mínima.
FROM node:${NODE_VERSION}-alpine AS node-binary

FROM alpine:3.24 AS runtime

LABEL org.opencontainers.image.title="TaskFlow" \
      org.opencontainers.image.description="Gestor de tareas: API REST (Node.js + Express) y frontend" \
      org.opencontainers.image.source="https://github.com/Unopunto80Jogan/taskflow" \
      org.opencontainers.image.licenses="MIT"

# Node necesita las bibliotecas de C++ del sistema. `apk upgrade` aplica los parches de seguridad de Alpine.
# El usuario `node` (uid 1000) es el que ejecuta el proceso: nunca root.
# No se fijan las versiones de los paquetes de apk a propósito: Alpine retira las versiones antiguas y el build
# empezaría a fallar sin que nada hubiera cambiado. La reproducibilidad la dan la etiqueta de la imagen base y Dependabot.
# hadolint ignore=DL3018
RUN apk upgrade --no-cache \
 && apk add --no-cache libstdc++ \
 && addgroup -g 1000 node \
 && adduser -u 1000 -G node -s /sbin/nologin -D node
COPY --from=node-binary /usr/local/bin/node /usr/local/bin/node

# Configuración por defecto (12-Factor): todo se puede sobrescribir con variables de entorno al arrancar.
# HOST=0.0.0.0: dentro de un contenedor hay que escuchar en todas las interfaces para que el puerto publicado funcione.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    LOG_LEVEL=info

WORKDIR /app

# node_modules de producción (de la etapa deps) y el código; el usuario `node` es el dueño.
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node server ./server
# Frontend ya compilado (con output.css) y las cabeceras de seguridad que el servidor aplica a todas las respuestas.
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node vercel.json ./

# Nunca como root: si alguien explotara una vulnerabilidad, no tendría privilegios dentro del contenedor.
USER 1000:1000

EXPOSE 3000

# La salud la decide la propia API (/health). `fetch` viene con Node: no hace falta instalar curl ni wget.
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

# SIGTERM es lo que envía `docker stop`: el servidor deja de aceptar conexiones, termina las peticiones en curso y sale.
STOPSIGNAL SIGTERM

# `node` directamente (no `npm start`): npm no reenvía las señales al proceso hijo y el apagado ordenado no funcionaría.
CMD ["node", "server/src/index.js"]
