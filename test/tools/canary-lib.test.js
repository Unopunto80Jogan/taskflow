import { test } from "node:test";
import assert from "node:assert/strict";
import { extractRelativeImports, fetchWithRetry, firstMatch } from "../../tools/canary/lib.mjs";

test("extractRelativeImports reconoce import, export from, import de efecto y import dinámico", () => {
  const source = `
    import { a } from "./a.js";
    import b, { c } from '../b.js';
    export * from "./c.js";
    export { d } from "./d.js";
    import "./side-effect.js";
    const lazy = () => import("./lazy.js");
  `;
  assert.deepEqual(extractRelativeImports(source), ["./a.js", "../b.js", "./c.js", "./d.js", "./side-effect.js", "./lazy.js"]);
});

test("extractRelativeImports ignora paquetes, node: y URLs y elimina duplicados", () => {
  const source = `import fs from "node:fs"; import x from "lodash"; import y from "https://cdn/x.js"; import a from "./a.js"; import a2 from "./a.js";`;
  assert.deepEqual(extractRelativeImports(source), ["./a.js"]);
});

test("extractRelativeImports ignora imports que solo aparecen en comentarios (evita falsas alarmas)", () => {
  const source = `
    // import x from "./linea.js";
    /* import y from "./bloque.js"; */
    /**
     * @see import z from "./jsdoc.js"
     */
    import real from "./real.js"; // import w from "./cola.js"
  `;
  assert.deepEqual(extractRelativeImports(source), ["./real.js"]);
});

test("extractRelativeImports no destroza URLs con // dentro de cadenas", () => {
  assert.deepEqual(extractRelativeImports('const u = "https://ejemplo.com/x"; import a from "./a.js";'), ["./a.js"]);
});

test("firstMatch devuelve el grupo o null", () => {
  assert.equal(firstMatch('<script type="module" src="js/main.js">', /<script[^>]*src="([^"]+)"/), "js/main.js");
  assert.equal(firstMatch("<p></p>", /<script[^>]*src="([^"]+)"/), null);
});

const response = (status, body = "") => ({ status, headers: new Headers(), text: async () => body });

test("fetchWithRetry devuelve la respuesta a la primera si todo va bien", async () => {
  let calls = 0;
  const result = await fetchWithRetry("http://x", { fetchImpl: async () => (calls++, response(200, "hola")) });
  assert.equal(result.status, 200);
  assert.equal(result.text, "hola");
  assert.equal(calls, 1);
});

test("fetchWithRetry reintenta tras un error de red y tras un 5xx", async () => {
  let calls = 0;
  const result = await fetchWithRetry("http://x", {
    retries: 2,
    fetchImpl: async () => {
      calls++;
      if (calls === 1) throw new Error("ECONNRESET");
      if (calls === 2) return response(503);
      return response(200, "ok");
    },
  });
  assert.equal(result.status, 200);
  assert.equal(calls, 3);
});

test("fetchWithRetry NO reintenta un 404 (es una respuesta real)", async () => {
  let calls = 0;
  const result = await fetchWithRetry("http://x", { fetchImpl: async () => (calls++, response(404)) });
  assert.equal(result.status, 404);
  assert.equal(calls, 1);
});

test("fetchWithRetry falla con un mensaje claro cuando se agotan los intentos", async () => {
  await assert.rejects(
    fetchWithRetry("http://caido", { retries: 1, fetchImpl: async () => { throw new Error("ECONNREFUSED"); } }),
    /http:\/\/caido.*2 intentos.*ECONNREFUSED/
  );
});

test("fetchWithRetry devuelve el último 5xx si persiste tras los reintentos", async () => {
  const result = await fetchWithRetry("http://x", { retries: 1, fetchImpl: async () => response(502) });
  assert.equal(result.status, 502);
});
