#!/usr/bin/env node
/**
 * Lanzador de tests portable entre versiones de Node.
 * Uso: node tools/quality/run-tests.mjs [--coverage] <carpeta> [<carpeta> ...]
 */
import { spawnSync } from "node:child_process";
import { listTestFiles } from "./test-files.mjs";

const args = process.argv.slice(2);
const coverage = args.includes("--coverage");
const dirs = args.filter((a) => !a.startsWith("--"));
if (dirs.length === 0) {
  console.error("Indica al menos una carpeta de tests.");
  process.exit(2);
}

const files = listTestFiles(dirs);
if (files.length === 0) {
  console.error(`No se encontraron tests en: ${dirs.join(", ")}`);
  process.exit(2);
}

const nodeArgs = ["--test", ...(coverage ? ["--experimental-test-coverage"] : []), ...files];
const result = spawnSync(process.execPath, nodeArgs, { stdio: "inherit" });
process.exit(result.status ?? 1);
