# 06. Reflexión final

## 1. Estado

| Apartado | Estado |
|----------|--------|
| Riesgos y beneficios, con evidencias del propio proyecto | Completado |
| Comparación **GitHub Copilot vs Cursor** | Completada con datos reales de L1 a L3 (ficha en el apartado 5.4); L4 incompleto en ambos |

## 2. Beneficios (con evidencia)

| Beneficio | Evidencia en este proyecto |
|-----------|----------------------------|
| **Detección de errores** | En la [comparativa](01-comparativa-asistentes.md), Claude identificó los 9 fallos introducidos a propósito. Esos fallos son ahora tests de regresión permanentes ([documento 04](04-refactorizacion-y-mcp.md#9-los-fallos-de-la-comparativa-convertidos-en-tests-de-regresión)) |
| **Velocidad en tareas acotadas** | Funciones con validación y JSDoc completas en una sola iteración (`debounce`, `sortTasks`, `parseQuickAdd`, `createHistory`: 32/32 tests) |
| **Volumen de pruebas** | De 5 tests en la fase 1 a 243 al cerrar la fase 2 (30/30 mutantes detectados) y a 428 tras la fase 3 (67/67) |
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

### 5.4 Ficha de comparación (datos reales, 3 de diciembre de 2026)

**Condiciones, para leer los datos con cautela.** Cursor (ya renombrado «Grok Build», ver [02](02-flujo-cursor.md#7-registro-de-evidencias)) se usó con el modelo **Grok 4.7**. Copilot se usó con la versión **gratuita**, con un modelo **no identificado**. Por tanto, las diferencias pueden deberse a la herramienta, al modelo o a ambos, y esta muestra **no permite separarlo**. Cada laboratorio se hizo **una sola vez**.

| Criterio | Cursor (Grok 4.7) | GitHub Copilot (gratuito) | Evidencia |
|----------|--------|----------------|-----------|
| L1 Chat contextual: ¿cita las funciones correctas? | **Sí**, cadena completa. 16 s. Archivos adjuntados con `@` | **Sí**, cadena completa, con un matiz extra correcto (el foco no se mueve si el filtro oculta la tarea). Unos segundos (no medido). Archivos nombrados en el prompt | [02](02-flujo-cursor.md), [`copilot-labs/L1-respuesta.md`](resultados/copilot-labs/L1-respuesta.md), capturas L1 de Cursor |
| L2 Edición inline: ¿solo añade JSDoc? (`git diff`) | **Sí**: 6 líneas de comentario, 0 de código. 1 min 15 s | **Sí**: 6 líneas de comentario, 0 de código. 19 s | [`capturas/L2-edicion.png`](capturas/L2-edicion.png), [`copilot-labs/L2-diff.md`](resultados/copilot-labs/L2-diff.md) |
| L3 Cambio en varios archivos: ¿cumple el criterio a la primera? | **Sí**: 5 archivos, 4 tests nuevos, 244 tests, descarga correcta. 4 min | **Sí**: 6 archivos, 3 tests nuevos, 243 tests, descarga correcta. Tiempo no medido (unos 8 min entre el inicio y la primera descarga, incluida la revisión) | [`capturas/L3-resultado.png`](capturas/L3-resultado.png), [`copilot-labs/L3-informe.md`](resultados/copilot-labs/L3-informe.md) |
| L4 Autocompletado: ¿sugerencia correcta sin editar? | **No realizado**: se agotó el límite de uso del plan tras L3 | **Apareció una sugerencia**, pero no se guardó su contenido ni captura, así que **no se puede valorar si era correcta** | — |
| Contexto del proyecto (reglas, archivos adjuntos) | En L3 respetó las reglas del proyecto (sin `innerHTML` ni código en línea) | Ídem | Diffs de L3 revisados |
| Revisión de cambios antes de aceptar | No evaluado de forma sistemática (se revisó con `git diff`) | Ídem | — |
| Soporte de servidores MCP | **No evaluado en la herramienta.** La configuración está en `.cursor/mcp.json` y el servidor se verificó con un cliente propio ([04](04-refactorizacion-y-mcp.md)) | No evaluado | — |
| Velocidad percibida (tiempo por laboratorio) | L1 16 s · L2 75 s · L3 4 min | L1 unos segundos · L2 19 s · L3 no medido | Registros. **No comparables**: modelos distintos |
| Coste / límites del plan usado | Se alcanzó el límite del plan tras tres laboratorios (impidió L4) | No se alcanzó ningún límite en L1 a L3 | Observación directa |
| Privacidad: ¿qué datos envía? | No revisada (ajustes no consultados) | No revisada | — |
| Facilidad de configuración | El cambio de nombre a «Grok Build» provocó confusión al instalar: se llegó a instalar la herramienta de línea de comandos `grok`, que no es el editor | Ya instalado en el IDE: sin configuración | Observación directa |

### 5.5 Conclusión

**En el cumplimiento del criterio de aceptación no hay diferencia**: ambos superan L1, L2 y L3 a la primera, sin retoques manuales declarados, y con `npm run check` en verde. En L1 y L3, cada uno incluyó detalles que el otro no (Copilot, el matiz del foco; Cursor, una descarga más defensiva).

**No se establece preferencia entre Cursor y Copilot.** Los motivos: (1) los modelos son distintos, (2) cada laboratorio se hizo una vez, (3) L4 no se completó en Cursor y en Copilot no se pudo valorar (apareció una sugerencia, pero no se guardó su contenido), (4) no se evaluaron MCP, privacidad ni la revisión de cambios. Los criterios con los que se decidiría, en orden, siguen siendo: (1) cumplimiento del criterio sin retoques, (2) facilidad para revisar el diff antes de aceptar, (3) calidad del contexto multi-archivo, (4) coste y privacidad.

**Dato práctico**: lo que más pesó fue el **plan**, no la herramienta. El límite de uso agotado en Cursor impidió un laboratorio; Copilot, ya integrado en el IDE y sin límite alcanzado, fue más cómodo para una práctica corta.
