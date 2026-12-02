import { test } from "node:test";
import assert from "node:assert/strict";
import { STORAGE_KEY, createStorage } from "../../public/js/infra/storage.js";

/** Backend en memoria con la misma interfaz que localStorage. */
function memoryBackend(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => void data.set(key, String(value)),
    raw: () => data.get(STORAGE_KEY),
  };
}

test("load devuelve [] si no hay nada guardado (regresión del fallo B3.1)", () => {
  assert.deepEqual(createStorage(memoryBackend()).load(), []);
});

test("save serializa a JSON (regresión del fallo B3.2) y load lo recupera", () => {
  const backend = memoryBackend();
  const storage = createStorage(backend);
  const tasks = [{ id: "a", title: "x" }];
  assert.equal(storage.save(tasks), true);
  assert.equal(backend.raw(), JSON.stringify(tasks));
  assert.notEqual(backend.raw(), "[object Object]");
  assert.deepEqual(storage.load(), tasks);
});

test("load devuelve [] con JSON corrupto en lugar de lanzar", () => {
  assert.deepEqual(createStorage(memoryBackend({ [STORAGE_KEY]: "{no es json" })).load(), []);
});

test("load devuelve [] si lo guardado no es un array", () => {
  for (const raw of ['{"a":1}', '"texto"', "42", "null"]) {
    assert.deepEqual(createStorage(memoryBackend({ [STORAGE_KEY]: raw })).load(), [], raw);
  }
});

test("save devuelve false y no lanza si el almacenamiento falla (cuota llena)", (t) => {
  t.mock.method(console, "error", () => {});
  const backend = {
    getItem: () => null,
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  assert.equal(createStorage(backend).save([{ id: "a" }]), false);
});

test("load devuelve [] si leer lanza (acceso denegado)", () => {
  const backend = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {},
  };
  assert.deepEqual(createStorage(backend).load(), []);
});

test("sin backend (null) la app funciona en memoria: load [] y save false", () => {
  const storage = createStorage(null);
  assert.deepEqual(storage.load(), []);
  assert.equal(storage.save([]), false);
});

test("la clave está versionada", () => {
  assert.equal(STORAGE_KEY, "taskflow.tasks.v1");
});

// ---------------------------------------------------------------- backend por defecto (localStorage del entorno)
/** Ejecuta `body` con globalThis.localStorage definido por `descriptor` y lo restaura siempre. */
function withGlobalLocalStorage(descriptor, body) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, ...descriptor });
  try {
    body();
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
}

test("createStorage() sin argumentos usa globalThis.localStorage cuando existe", () => {
  const backend = memoryBackend();
  withGlobalLocalStorage({ value: backend }, () => {
    const storage = createStorage();
    assert.equal(storage.save([{ id: "a" }]), true);
    assert.equal(backend.raw(), '[{"id":"a"}]');
    assert.deepEqual(storage.load(), [{ id: "a" }]);
  });
});

test("createStorage() sin argumentos y sin localStorage (Node) cae a modo memoria", () => {
  assert.equal(typeof globalThis.localStorage, "undefined");
  const storage = createStorage();
  assert.deepEqual(storage.load(), []);
  assert.equal(storage.save([]), false);
});

test("si ACCEDER a localStorage lanza (SecurityError, modo privado estricto) cae a modo memoria", () => {
  withGlobalLocalStorage(
    {
      get() {
        throw new Error("SecurityError");
      },
    },
    () => {
      const storage = createStorage();
      assert.deepEqual(storage.load(), []);
      assert.equal(storage.save([]), false);
    }
  );
});
