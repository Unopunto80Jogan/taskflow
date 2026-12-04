# 0011. Panel de estadísticas independiente con gráficos SVG propios y filtros en el servidor

**Estado:** Aceptada

## Contexto

Se pidió un apartado de estadísticas «más profesional», en una página independiente, con el tiempo que se tarda en completar una tarea, si se cumplió la fecha límite y todo lo que aportara valor (al estilo de un panel de análisis). Restricciones del proyecto: Content-Security-Policy estricta (`script-src 'self'`, sin estilos en línea), sin dependencias innecesarias y todo probado.

## Decisión

1. **Una página propia** (`public/dashboard.html`) con su módulo (`public/js/dashboard/`), enlazada desde la aplicación. Comparte el cliente de la API y las reglas de formato, pero no el estado de la lista.
2. **Los indicadores se calculan en el servidor** (`domain/stats.js`, una función **pura**: recibe tareas y el instante actual) y se sirven en `GET /stats`. El cliente solo dibuja. Así hay **una** definición de «a tiempo», «vencida» o «tiempo de ciclo», probada con datos inventados y reloj fijo.
3. **Filtros en el servidor** (`priority`, `label`, `assignee`, `from`, `to`), validados como el resto de la frontera de red (parámetros desconocidos o repetidos se rechazan). El periodo filtra por **fecha de creación**. La respuesta incluye las **opciones** (`facets`) calculadas sobre *todas* las tareas, para que un filtro nunca esconda las opciones que permitirían quitarlo.
4. **Gráficos SVG/HTML construidos con el DOM, sin librería de gráficos.** Una librería exigiría un script de terceros (la CSP lo prohíbe), aumentaría el tamaño y no se podría probar tan a fondo. Se construyen: barra segmentada, barras horizontales ordenadas, línea con cursor, columnas y tabla.
5. **Reglas de visualización** (de la guía de visualización de datos usada): un solo eje (nunca doble eje), color por **entidad** (el mismo estado, siempre el mismo color), rejilla fina y recesiva, leyenda siempre que hay dos o más series, etiquetas directas solo cuando no se pisan, y **cada gráfico tiene vista de tabla** y tooltip accesible con ratón **y** teclado. Una sola cifra principal por vista (el % entregado a tiempo).
6. **El color no va solo:** verde y rojo (a tiempo / con retraso) se separan poco para daltonismo (ΔE 6 en deuteranopía, medido con el validador de paletas), así que siempre llevan **icono y texto** (✓ A tiempo, ▲ Con retraso). Los pasos de azul de la prioridad pasan todas las comprobaciones de rampa ordinal.
7. **Seguridad:** todo texto del informe entra con `textContent`; la **forma** del informe se comprueba antes de dibujarlo (`parseReport`), porque la red es entrada no fiable.
8. **Un solo ciclo de carga:** un contador descarta las respuestas atrasadas (una respuesta antigua nunca pisa a la reciente) y, mientras se recarga, el contenido se queda donde está, atenuado, sin saltos de maquetación.

## Alternativas descartadas

- **Chart.js, D3 o ECharts:** ya se explicó (CSP y peso). Además, el aspecto «a medida» de un panel de este tamaño no justifica la dependencia.
- **Calcular las estadísticas en el cliente:** duplicaría las definiciones y habría que traer todas las tareas.
- **Tarta o donut para el estado:** comparan mal los valores cercanos; se usa una barra segmentada (un todo en ≤ 6 partes) con leyenda y tabla.
- **Un segundo eje para el tiempo trabajado:** engaña (dos escalas arbitrarias en un mismo gráfico); son dos gráficos.

## Consecuencias asumidas

- **UTC en el servidor, calendario local en la interfaz:** «a tiempo» compara el día UTC de `completedAt` con la fecha límite; una tarea completada justo después de medianoche local puede contar para el día UTC siguiente. Está documentado como límite conocido.
- **Modo oscuro no implementado** (la aplicación completa solo tiene tema claro).
- **Móvil sin verificar visualmente:** el diseño usa clases adaptables, pero solo se comprobó en Chrome de escritorio con datos de ejemplo.
- Con muchas tareas, `GET /stats` recorre todas en cada petición; es suficiente para una lista personal y se resolvería con una agregación en SQL si hiciera falta.
