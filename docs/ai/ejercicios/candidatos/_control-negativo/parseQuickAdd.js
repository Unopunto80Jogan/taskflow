// CONTROL NEGATIVO: implementación incorrecta a propósito. Debe suscitar fallos en los tests.
export function parseQuickAdd(t){ const m=t.match(/!(alta|media|baja)/i); return {title:t.replace(/!(alta|media|baja)/i,"").trim(), priority: m? ({alta:"high",media:"medium",baja:"low"})[m[1].toLowerCase()]:"medium"}; }
