// CONTROL NEGATIVO: implementación incorrecta a propósito (no limita el historial, no descarta el futuro).
export function createHistory(initial) {
  const states = [initial];
  let i = 0;
  return {
    current: () => states[i],
    canUndo: () => i > 0,
    canRedo: () => i < states.length - 1,
    push(s) { states.push(s); i = states.length - 1; },
    undo() { if (i > 0) i--; return states[i]; },
    redo() { if (i < states.length - 1) i++; return states[i]; },
  };
}
