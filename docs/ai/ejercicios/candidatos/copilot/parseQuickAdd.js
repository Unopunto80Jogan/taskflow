export function parseQuickAdd(text) {
  if (typeof text !== "string") {
    throw new TypeError("text debe ser una cadena");
  }

  const priorities = {
    "!alta": "high",
    "!media": "medium",
    "!baja": "low",
  };
  const tokenPattern = /(^|[^\p{L}\p{N}_])(!alta|!media|!baja)(?![\p{L}\p{N}_])/giu;
  let priority = "medium";

  const title = text
    .replace(tokenPattern, (_match, prefix, token) => {
      priority = priorities[token.toLowerCase()];
      return prefix;
    })
    .trim()
    .replace(/\s+/g, " ");

  if (!title) {
    throw new Error("El título de la tarea no puede estar vacío");
  }

  return { title, priority };
}
