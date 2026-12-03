# Registro de decisiones de arquitectura (ADR)

Un **ADR** (*Architecture Decision Record*) deja por escrito **por qué** se tomó una decisión técnica: el contexto, las alternativas que se descartaron y las consecuencias asumidas. El código dice *qué* se hizo; esto dice *por qué*, y evita discutir lo mismo dentro de seis meses.

Formato de cada ADR: **Contexto → Decisión → Alternativas descartadas → Consecuencias**. Estado: *Aceptada* (vigente) o *Sustituida* (por otra).

| Nº | Decisión | Estado |
|----|----------|--------|
| [0001](0001-arquitectura-por-capas-y-workspace.md) | Arquitectura por capas y backend como *workspace* de npm | Aceptada |
| [0002](0002-express-5-y-modulos-es.md) | Express 5 y módulos ES | Aceptada |
| [0003](0003-persistencia-en-memoria.md) | Persistencia en memoria detrás de una interfaz de servicio | Aceptada |
| [0004](0004-validacion-manual-estricta.md) | Validación manual y estricta en la frontera de red | Aceptada |
| [0005](0005-fetch-en-lugar-de-axios.md) | `fetch` en lugar de Axios en el cliente | Aceptada |
| [0006](0006-un-solo-origen.md) | Una sola imagen sirve la API y el frontend (un solo origen) | Aceptada |
| [0007](0007-contrato-de-errores.md) | Contrato uniforme de errores y 500 genérico | Aceptada |
| [0008](0008-contenedor-y-despliegue.md) | El contenedor como artefacto de despliegue; Vercel como opción | Aceptada |

Para añadir uno nuevo: copia el último, numera el siguiente y añádelo a esta tabla. Un ADR **no se edita** cuando la decisión cambia: se escribe uno nuevo que lo sustituye y se marca el antiguo como *Sustituida*.
