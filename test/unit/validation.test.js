import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PRIORITY,
  MAX_TITLE_LENGTH,
  ValidationError,
  isPriority,
  normalizePriority,
  normalizeTitle,
  validateTitle,
} from "../../public/js/domain/validation.js";

test("normalizeTitle recorta y colapsa espacios, tabuladores y saltos de línea", () => {
  assert.equal(normalizeTitle("  hola   \t mundo \n "), "hola mundo");
});

test("normalizeTitle tolera null, undefined y no-cadenas", () => {
  assert.equal(normalizeTitle(null), "");
  assert.equal(normalizeTitle(undefined), "");
  assert.equal(normalizeTitle(42), "42");
});

test("validateTitle acepta un título válido y lo devuelve normalizado", () => {
  assert.deepEqual(validateTitle("  Comprar   pan "), { ok: true, value: "Comprar pan" });
});

test("validateTitle rechaza vacío y solo espacios", () => {
  for (const input of ["", "   ", "\n\t", null, undefined]) {
    const result = validateTitle(input);
    assert.equal(result.ok, false, `debería rechazar ${JSON.stringify(input)}`);
  }
});

test("validateTitle: el límite es inclusivo (120 sí, 121 no)", () => {
  assert.equal(validateTitle("a".repeat(MAX_TITLE_LENGTH)).ok, true);
  const result = validateTitle("a".repeat(MAX_TITLE_LENGTH + 1));
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /120/);
});

test("el límite se aplica DESPUÉS de normalizar (los espacios sobrantes no cuentan)", () => {
  assert.equal(validateTitle(" ".repeat(50) + "a".repeat(MAX_TITLE_LENGTH) + " ".repeat(50)).ok, true);
});

test("isPriority solo acepta las tres prioridades exactas", () => {
  for (const ok of ["low", "medium", "high"]) assert.equal(isPriority(ok), true);
  for (const bad of ["HIGH", "alta", "", null, undefined, 1, {}]) assert.equal(isPriority(bad), false);
});

test("normalizePriority usa la prioridad por defecto si no es válida", () => {
  assert.equal(normalizePriority("high"), "high");
  assert.equal(normalizePriority("urgente"), DEFAULT_PRIORITY);
  assert.equal(normalizePriority(undefined), DEFAULT_PRIORITY);
});

test("ValidationError es un Error con nombre propio", () => {
  const error = new ValidationError("x");
  assert.ok(error instanceof Error);
  assert.equal(error.name, "ValidationError");
  assert.equal(error.message, "x");
});
