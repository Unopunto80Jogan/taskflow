export function parseQuickAdd(text) {
  if (typeof text !== "string") {
    throw new TypeError("La entrada debe ser una cadena de texto");
  }

  let priority = "medium";

  const priorities = {
    "!alta": "high",
    "!media": "medium",
    "!baja": "low"
  };

  const title = text
    .replace(/(^|\s)!(alta|media|baja)(?=\s|$)/gi, (match, prefix, level) => {
      priority = priorities[`!${level.toLowerCase()}`];
      return prefix;
    })
    .replace(/\s+/g, " ")
    .trim();

  if (!title) {
    throw new Error("El título de la tarea no puede estar vacío");
  }

  return { title, priority };
}
