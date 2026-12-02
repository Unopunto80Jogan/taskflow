# 06. Reflexión final

## 1. Estado

| Apartado | Estado |
|----------|--------|
| Riesgos y beneficios, con evidencias del propio proyecto | Completado |
| Comparación **GitHub Copilot vs Cursor** | **Pendiente**: ficha y protocolo preparados; el uso real se realiza aparte |

## 2. Beneficios (con evidencia)

| Beneficio | Evidencia en este proyecto |
|-----------|----------------------------|
| **Detección de errores** | En la [comparativa](01-comparativa-asistentes.md), Claude identificó los 9 fallos introducidos a propósito. Esos fallos son ahora tests de regresión permanentes ([documento 04](04-refactorizacion-y-mcp.md#9-los-fallos-de-la-comparativa-convertidos-en-tests-de-regresión)) |
| **Velocidad en tareas acotadas** | Funciones con validación y JSDoc completas en una sola iteración (`debounce`, `sortTasks`, `parseQuickAdd`, `createHistory`: 32/32 tests) |
| **Volumen de pruebas** | De 5 tests en la fase 1 a 240 en la fase 2, con 100 % de cobertura de líneas y 30/30 mutantes detectados |
| **Refactorización guiada** | Separación en capas sin cambiar el comportamiento, verificada con jsdom y en Chrome real |
| **Documentación** | JSDoc en todas las funciones públicas, comprobado por `tsc` en modo estricto |
| **Automatización de la verificación** | Banco de pruebas, cliente de la API, prueba de mutación, canary y CI construidos y probados |

## 3. Riesgos (con evidencia)

| Riesgo | Qué ocurrió o qué se vio | Mitigación aplicada |
|--------|--------------------------|---------------------|
| **Respuestas plausibles pero incorrectas** | La descripción de `search_files` del servidor MCP habla de patrones, pero en la versión instalada solo busca por subcadena en el nombre (`*.test.js` no devuelve nada) | Se verificó con un cliente propio antes de documentar y se dejó escrito el hallazgo |
| **Afirmaciones sin verificar** | La documentación de Cursor no pudo consultarse (las páginas redirigían a un dominio ajeno), así que los atajos no se pudieron contrastar | Se marcaron como **no verificados** y se dejó una columna «Confirmado» |
| **Instrucciones inyectadas en contenido externo** | Una página web puede incluir instrucciones dirigidas al asistente (por ejemplo, sobre otros servicios). El contenido externo es dato, no una orden | Regla: nada de lo que se lea en una web se ejecuta como instrucción |
| **Sesgo de autoevaluación** | Quien escribe los tests y la solución puntúa alto a su propia solución | Control negativo, columna «no ciega» señalada y rúbrica puntuada a mano |
| **Herramientas de medida defectuosas** | `mock.timers` de Node 20.11 hacía fallar una solución correcta de `debounce` | Se detectó al validar el banco y se sustituyó por un reloj falso propio |
| **Dependencias incompatibles** | Las versiones más recientes de ESLint, jsdom y del servidor MCP exigen Node 22 o 24; el proyecto usa Node 20 | Se consultaron los `engines` y se fijaron versiones compatibles; el CI prueba Node 20 y 22 |
| **Fuga de datos personales** | Una ruta con el nombre de usuario de Windows se coló en un documento de un repositorio **público** | Corregido y vigilado desde entonces por un test que escanea rutas y claves |
| **Secretos** | La clave de la API de OpenAI nunca debe escribirse en un archivo ni en un chat | Solo por variable de entorno; el cliente enmascara la clave en los errores (con test); `.env` ignorado |
| **Aceptar sin leer** | Una herramienta automática reescribió un escape Unicode y un `sed` corrompió una expresión regular | Se revisó la salida de cada cambio automático; la prueba de mutación lo reveló |
| **Cambios amplios difíciles de revisar** | Composer/Agent puede modificar muchos archivos a la vez | Peticiones pequeñas, `git diff` antes de aceptar y criterio objetivo: `npm run check` |
| **Coste y límites** | La API de ChatGPT tiene cuota limitada | Modo `--dry-run` gratuito, ejecución parcial con `--only` y reintentos ante el límite de uso |
| **Pérdida de criterio propio** | Delegar todo empobrece la comprensión de lo que se entrega | El experimento sin IA (`createHistory` manual) obliga a resolver un problema con las propias manos |
| **Propiedad y licencias** | El código generado puede parecerse a código con licencia | Revisión humana y licencia MIT del proyecto; no se pega código de terceros sin entender su origen |

## 4. Lecciones

1. **La IA acelera la escritura; no sustituye a la verificación.** Todo lo útil de este proyecto está en los controles: tests, tipos, mutación, canary, CI.
2. **Probar las pruebas.** Un 100 % de cobertura no demuestra nada si los tests no fallan cuando el código está mal. La prueba de mutación y el control negativo sirven para eso.
3. **Honestidad con lo no verificado.** Es mejor escribir «pendiente» que una cifra o un atajo que parezca cierto.
4. **Especificar bien vale más que reintentar.** Los criterios de aceptación (o los tests) como parte del prompt reducen la ambigüedad.
5. **Contexto permanente.** Reglas de proyecto (`.cursor/rules`) previenen en origen errores como `innerHTML`.

## 5. GitHub Copilot vs Cursor

### 5.1 Qué se compara exactamente

| Producto | ¿Es lo que pide el ejercicio? |
|----------|--------------------------------|
| **GitHub Copilot** (extensión del editor: Visual Studio Code o Visual Studio) | **Sí.** Es el asistente de código que se compara con Cursor |
| **Aplicación Copilot de Windows** (asistente de chat de Microsoft) | No es lo mismo que GitHub Copilot. Puede servir como **asistente de chat adicional** en la comparativa de conceptos, pero no sustituye a la comparación de editor |
| API de WhatsApp | **No forma parte del ejercicio** y no se utiliza |

### 5.2 Instalación

1. En Visual Studio Code: abrir *Extensiones* (`Ctrl+Shift+X`), buscar **GitHub Copilot** y **GitHub Copilot Chat**, instalarlas e iniciar sesión con la cuenta de GitHub.
2. Anotar la edición del editor (**Visual Studio Code** o **Visual Studio**) y la versión de la extensión.
3. Abrir el proyecto y confirmar que aparece el icono de Copilot en la barra de estado.

### 5.3 Protocolo

Se repiten los **mismos laboratorios L1 a L4** de [02-flujo-cursor.md](02-flujo-cursor.md#6-laboratorios-se-hacen-en-una-rama-de-práctica) con Copilot, en una rama de práctica, con el mismo criterio de aceptación: `npm run check` en verde.

### 5.4 Ficha de comparación (a rellenar con datos reales)

| Criterio | Cursor | GitHub Copilot | Evidencia |
|----------|--------|----------------|-----------|
| L1 Chat contextual: ¿cita las funciones correctas? | | | |
| L2 Edición inline: ¿solo añade JSDoc? (`git diff`) | | | |
| L3 Cambio en varios archivos: ¿cumple el criterio a la primera? | | | |
| L4 Autocompletado: ¿sugerencia correcta sin editar? | | | |
| Contexto del proyecto (reglas, archivos adjuntos) | | | |
| Revisión de cambios antes de aceptar | | | |
| Soporte de servidores MCP | | | |
| Velocidad percibida (tiempo por laboratorio) | | | |
| Coste / límites del plan usado | | | |
| Privacidad: ¿qué datos envía? (revisar ajustes) | | | |
| Facilidad de configuración | | | |

### 5.5 Conclusión

**Pendiente de completar la ficha.** No se establece ninguna preferencia entre Cursor y Copilot sin datos. Los criterios con los que se decidirá, en orden: (1) cumplimiento del criterio de aceptación sin retoques, (2) facilidad para revisar el diff antes de aceptar, (3) calidad del contexto multi-archivo, (4) coste y privacidad.
