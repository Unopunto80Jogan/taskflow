export function parseQuickAdd(text) {
  if (typeof text !== "string") {
    throw new TypeError("text debe ser una cadena");
  }

  let priority = "medium";

  const title = text
    .replace(/!alta|!media|!baja/gi, (token, offset, original) => {
      const before = original[offset - 1];
      const after = original[offset + token.length];

      const isWordChar = (char) => char !== undefined && /[\p{L}\p{N}_]/u.test(char);

      if (isWordChar(before) || isWordChar(after)) {
        return token;
      }

      priority = {
        "!alta": "high",
        "!media": "medium",
        "!baja": "low",
      }[token.toLowerCase()];

      return "";
    })
    .replace(/\s+/g, " ")
    .trim();

  if (!title) {
    throw new Error("El título no puede estar vacío");
  }

  return { title, priority };
}
