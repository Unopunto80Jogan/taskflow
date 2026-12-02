// Construcción de los mensajes de cada variante de prompt (pura: no usa red ni disco, para poder probarla).

/**
 * @typedef {object} Variant
 * @property {string} id
 * @property {boolean} useSystem Si se envía el mensaje de sistema (rol).
 * @property {boolean} fewShot Si se añaden ejemplos de entrada y salida.
 */

/**
 * @typedef {object} VariantConfig
 * @property {string} system Mensaje de sistema.
 * @property {Variant[]} variants
 * @property {Record<string, Array<{ entrada: string, salida: string }>>} ejemplos Ejemplos por id de tarea.
 */

/**
 * Construye el mensaje de usuario (y el de sistema, si procede) de una tarea para una variante.
 * @param {{ id: string, prompt: string }} item Tarea de prompts.json.
 * @param {Variant} variant
 * @param {VariantConfig} config
 * @returns {{ system: string | null, user: string }}
 */
export function buildVariantMessages(item, variant, config) {
  let user = item.prompt;
  if (variant.fewShot) {
    const examples = config.ejemplos[item.id] ?? [];
    if (examples.length > 0) {
      const lines = examples.map((e, i) => `${i + 1}. Entrada: ${e.entrada}\n   Salida esperada: ${e.salida}`);
      user += `\n\nEjemplos de comportamiento esperado (no son los únicos casos):\n${lines.join("\n")}`;
    }
  }
  return { system: variant.useSystem ? config.system : null, user };
}

/** Nombre del participante que puntúa score.mjs para un asistente y una variante. */
export const participantName = (assistant, variantId) => `${assistant}-${variantId}`;
