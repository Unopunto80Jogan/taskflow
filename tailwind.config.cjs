/** @type {import('tailwindcss').Config} */
module.exports = {
  // Tailwind genera solo las clases que encuentra en estos archivos
  content: ["./public/**/*.{html,js}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#4f46e5", dark: "#4338ca" },
        // Paleta del panel de estadísticas. El color sigue a la entidad (el mismo estado siempre tiene el mismo color).
        viz: {
          todo: "#8c8c8c", // gris de contexto (por hacer, creadas)
          progress: "#257de0", // azul (en curso; barras de una sola serie)
          done: "#008a17", // verde (hecha, a tiempo)
          late: "#dc3c3d", // rojo (con retraso, vencida): siempre con icono y texto
          high: "#1757ac", // prioridad: rampa ordinal de un solo matiz
          medium: "#338ced",
          low: "#84b9f3",
          grid: "#e7e7e7",
          axis: "#c2c2c2",
          ink: "#191919",
          muted: "#666666",
        },
      },
    },
  },
  plugins: [],
};
