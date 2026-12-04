// Fechas de calendario ISO (AAAA-MM-DD) en UTC: validación y suma de periodos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addPeriod, isIsoDate, isoDateOf } from "../../server/src/domain/dates.js";

test("isIsoDate acepta fechas reales y rechaza las que no existen o no son texto", () => {
  for (const good of ["2026-12-04", "2028-02-29", "2000-01-01", "2026-12-31"]) assert.equal(isIsoDate(good), true, good);
  for (const bad of ["2026-02-30", "2027-02-29", "2026-13-01", "2026-00-01", "2026-01-00", "2026-1-1", "26-01-01", "2026-01-01 ", " 2026-01-01", null, undefined, 20260101, {}])
    assert.equal(isIsoDate(bad), false, String(bad));
});

test("isoDateOf convierte un instante a su fecha en UTC (sin depender de la zona horaria)", () => {
  assert.equal(isoDateOf(Date.UTC(2026, 11, 4, 23, 59, 59)), "2026-12-04");
  assert.equal(isoDateOf(Date.UTC(2026, 11, 5, 0, 0, 0)), "2026-12-05");
  assert.equal(isoDateOf(0), "1970-01-01");
});

test("addPeriod: diario y semanal cruzan meses y años", () => {
  assert.equal(addPeriod("2026-12-31", "daily"), "2027-01-01");
  assert.equal(addPeriod("2026-12-28", "weekly"), "2027-01-04");
  assert.equal(addPeriod("2028-02-28", "daily"), "2028-02-29");
  assert.equal(addPeriod("2027-02-28", "daily"), "2027-03-01");
});

test("addPeriod: mensual conserva el día y, si el mes es más corto, usa su último día", () => {
  assert.equal(addPeriod("2026-03-15", "monthly"), "2026-04-15");
  assert.equal(addPeriod("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(addPeriod("2028-01-31", "monthly"), "2028-02-29");
  assert.equal(addPeriod("2026-03-31", "monthly"), "2026-04-30");
  assert.equal(addPeriod("2026-12-15", "monthly"), "2027-01-15");
  assert.equal(addPeriod("2026-12-31", "monthly"), "2027-01-31");
});
