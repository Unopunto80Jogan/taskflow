# 0008. El contenedor como artefacto de despliegue; Vercel como opción

**Estado:** Aceptada

## Contexto

Hasta la Fase 2, TaskFlow era un sitio estático desplegado en Vercel. Con un backend Node.js aparece un proceso que debe estar **siempre en marcha**, y hay que decidir el artefacto que se despliega.

## Decisión

1. **El artefacto principal es una imagen de contenedor** (`Dockerfile` multi-etapa) que contiene el servidor y el frontend ya compilado:
   - etapas `deps` (solo dependencias de producción), `build` (compila Tailwind) y `runtime` (sin compiladores, tests ni herramientas);
   - **no se ejecuta como root** (usuario `node`), con `HEALTHCHECK` sobre `/api/v1/health`, `STOPSIGNAL SIGTERM` y `CMD ["node", ...]` (no `npm start`: npm no reenvía las señales y el apagado ordenado no funcionaría);
   - en `docker-compose.yml`: sistema de archivos de solo lectura, sin capacidades de Linux, `no-new-privileges`, límites de memoria y de procesos.
2. **El pipeline verifica el contenedor de verdad**: el CI lo construye, lo arranca con esas mismas restricciones, espera a que esté `healthy`, usa la API, comprueba cabeceras de seguridad y que no es root, y confirma que `docker stop` termina con código 0 y deja el registro `shutdown_complete` (`scripts/container-smoke-test.sh`).
3. **Publicación** (`release.yml`, al subir una etiqueta `vX.Y.Z`): se vuelve a ejecutar todo, se publica la imagen en **GitHub Container Registry** con procedencia (*attestation*) y lista de materiales (SBOM), y se crea la *release* con las notas del CHANGELOG.
4. **Vercel** sigue siendo una opción para el frontend estático; el servidor **no** se despliega allí por defecto.

## Por qué no el servidor en Vercel (funciones *serverless*)

El servidor es un **demonio con estado en memoria** ([0003](0003-persistencia-en-memoria.md)). En una plataforma *serverless* cada invocación puede ejecutarse en una instancia distinta y las instancias inactivas se destruyen: las tareas aparecerían y desaparecerían de forma impredecible. Funcionaría como demostración, pero **no como un servicio**.

## Consecuencias

- (+) Mismo artefacto en local, en CI y en producción: «funciona en mi máquina» deja de ser un argumento.
- (+) La seguridad del contenedor es una **propiedad probada** en cada commit.
- (−) Desplegar la imagen exige un host de contenedores (Render, Fly.io, Railway, un VPS con Docker, Kubernetes...). Esa elección es una decisión de coste y cuenta que **no se ha tomado** en este proyecto.
- (−) Si se despliega solo el frontend estático en Vercel, **dejará de funcionar** al consumir una API que no está ahí. Hay que desplegar API y frontend **juntos** (el contenedor) o configurar la URL de la API (`<meta name="api-base-url">`, `CORS_ORIGIN` y la CSP).
