// CONTROL NEGATIVO: implementación incorrecta a propósito. Debe suscitar fallos en los tests.
export function debounce(fn,ms){ return (...a)=>setTimeout(()=>fn(...a),ms); }
