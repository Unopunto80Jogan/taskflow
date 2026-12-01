# TaskFlow

Aplicación web de tareas: **crear, completar, eliminar y filtrar**, con estadísticas en tiempo real, prioridades y persistencia en el navegador (LocalStorage). Funciona en móvil y escritorio.

Proyecto de prácticas: *Fundamentos del desarrollo web* (HTML5, CSS3, JavaScript ES6+, Tailwind CSS, Git y Vercel).

**Demo:** _añade aquí la URL de Vercel tras desplegar_ (`https://taskflow-xxxx.vercel.app`)

## Funcionalidades

- Añadir tareas con descripción y prioridad (Baja / Media / Alta)
- Marcar como completada, eliminar y "Borrar completadas"
- Filtros: Todas, Pendientes, Completadas
- Panel de estadísticas: total, pendientes, completadas y % de progreso
- Datos guardados en LocalStorage (sobreviven a recargas)
- Diseño responsive (móvil primero) con Tailwind CSS
- Accesible por teclado, con etiquetas ARIA y enlace "saltar al contenido"
- Animación de entrada de tareas (respeta `prefers-reduced-motion`)

## Tecnologías

HTML5 · CSS3 · JavaScript ES6+ (módulos) · Tailwind CSS 3.4 · Git/GitHub · Vercel · Node.js (solo para compilar el CSS y los tests)

## Requisitos

- [Node.js](https://nodejs.org/) 18 o superior (probado con 20.11) y npm
- [Git](https://git-scm.com/)

## Instalación y uso

```bash
git clone https://github.com/Unopunto80Jogan/taskflow.git
cd taskflow
npm install          # instala Tailwind y serve
npm run build        # genera public/css/output.css
npm run serve        # abre http://localhost:3000
```

Otros comandos:

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Recompila el CSS automáticamente al guardar |
| `npm run build` | Compila y minifica el CSS |
| `npm test` | Ejecuta los tests de la lógica (Node test runner) |
| `npm run serve` | Sirve la carpeta `public/` en el puerto 3000 |

## Estructura

```
taskflow/
├── public/                 # Lo que se publica (Vercel)
│   ├── index.html          # Estructura semántica
│   ├── css/output.css      # Generado por Tailwind (no se sube a Git)
│   └── js/
│       ├── app.js          # Estado, DOM y eventos
│       ├── tasks.js        # Lógica pura de tareas
│       └── storage.js      # LocalStorage
├── src/input.css           # Entrada de Tailwind
├── test/tasks.test.js      # Tests de la lógica
├── tailwind.config.cjs
├── vercel.json             # Configuración de despliegue
└── package.json
```

## Despliegue

Conectado a Vercel desde GitHub: cada `git push` a `main` despliega automáticamente. Configuración en `vercel.json` (build `npm run build`, salida `public`).

## Decisiones de diseño

- **Lógica separada del DOM** (`tasks.js`) para poder probarla sin navegador.
- **`textContent` en vez de `innerHTML`** para evitar XSS con texto de usuario.
- **Delegación de eventos** en la lista: un único listener para todas las tareas.
- **CSS primero en puro y luego migrado a Tailwind**, como pide el ejercicio (el CSS puro está en la etiqueta Git `v0.3-css-vanilla`).

## Licencia

[MIT](LICENSE)
