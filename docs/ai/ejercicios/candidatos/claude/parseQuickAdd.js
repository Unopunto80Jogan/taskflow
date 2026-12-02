const PRIORITY_BY_TOKEN = { "!alta": "high", "!media": "medium", "!baja": "low" };

/**
 * Interpreta una entrada rápida de tarea con marcador de prioridad opcional.
 * @param {string} text
 * @returns {{ title: string, priority: "low" | "medium" | "high" }}
 */
export function parseQuickAdd(text) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  let priority = "medium";
  const titleWords = [];

  for (const word of words) {
    const mapped = PRIORITY_BY_TOKEN[word.toLowerCase()];
    if (mapped) priority = mapped;
    else titleWords.push(word);
  }

  const title = titleWords.join(" ");
  if (!title) throw new Error("El título no puede estar vacío.");
  return { title, priority };
}
