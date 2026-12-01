/** @type {import('tailwindcss').Config} */
module.exports = {
  // Tailwind genera solo las clases que encuentra en estos archivos
  content: ["./public/**/*.{html,js}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#4f46e5", dark: "#4338ca" },
      },
    },
  },
  plugins: [],
};
