import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCandidate } from "./load.mjs";
import { installFakeTimers } from "./fake-timers.mjs";

const mod = await loadCandidate("debounce");
const fn = mod?.debounce;
const need = () => assert.equal(typeof fn, "function", "no existe export debounce (o el módulo no carga)");

/** Ejecuta `body` con un reloj falso y lo restaura siempre. */
const withClock = (body) => {
  const clock = installFakeTimers();
  try {
    body(clock);
  } finally {
    clock.restore();
  }
};

test("ejecuta una sola vez tras ms de inactividad con los últimos argumentos", () => {
  need();
  withClock((clock) => {
    const calls = [];
    const d = fn((...a) => calls.push(a), 100);
    d(1);
    clock.tick(50);
    d(2);
    clock.tick(99);
    assert.equal(calls.length, 0);
    clock.tick(1);
    assert.deepEqual(calls, [[2]]);
  });
});

test("cancel() anula la ejecución pendiente", () => {
  need();
  withClock((clock) => {
    let n = 0;
    const d = fn(() => n++, 100);
    d();
    assert.equal(typeof d.cancel, "function");
    d.cancel();
    clock.tick(500);
    assert.equal(n, 0);
  });
});

test("se puede volver a usar tras ejecutarse", () => {
  need();
  withClock((clock) => {
    let n = 0;
    const d = fn(() => n++, 10);
    d();
    clock.tick(10);
    d();
    clock.tick(10);
    assert.equal(n, 2);
  });
});

test("valida los parámetros", () => {
  need();
  assert.throws(() => fn("no", 10), TypeError);
  assert.throws(() => fn(() => {}, -1), RangeError);
  assert.throws(() => fn(() => {}, NaN), RangeError);
  assert.throws(() => fn(() => {}, Infinity), RangeError);
  assert.throws(() => fn(() => {}, "10"), RangeError);
});
