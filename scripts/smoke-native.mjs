#!/usr/bin/env node
// Loads the addon built for this machine and checks its surface without a model: every function
// is exported, the compiled backend is reported, and a call with a wrong handle is refused with
// the addon's own error code instead of a crash. A model-backed check needs a ds4 GGUF; see
// README.md.

import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backend = process.argv[2] ?? (process.platform === "darwin" ? "metal" : "cuda");
const target = `${process.platform}-${process.arch}-${backend}`;
const addonPath = join(root, "bins", target, "ds4-addon.node");

const addon = createRequire(import.meta.url)(addonPath);

const expected = [
  "openEngine", "closeEngine", "describeEngine", "estimateContextMemory", "defaultSampling", "tokenizeText", "renderChat", "tokenText",
  "isStopToken", "isThinkingControlToken", "createSession", "freeSession", "sessionPosition", "generate", "cancelGeneration",
];
const missing = expected.filter((name) => typeof addon[name] !== "function");
if (missing.length > 0) throw new Error(`addon is missing ${missing.join(", ")}`);
if (addon.backend !== backend) throw new Error(`addon reports backend '${addon.backend}', expected '${backend}'`);

let refused = null;
try {
  addon.describeEngine({});
} catch (error) {
  refused = error;
}
if (refused?.code !== "DS4_ADDON_ARGUMENT") throw new Error(`a wrong handle was not refused with DS4_ADDON_ARGUMENT: ${refused}`);

let refusedOpen = null;
try {
  addon.openEngine({});
} catch (error) {
  refusedOpen = error;
}
if (refusedOpen?.code !== "DS4_ADDON_ARGUMENT") throw new Error(`openEngine without modelPath was not refused: ${refusedOpen}`);

console.log(`ds4-node: ${target} addon loads and answers (${expected.length} functions)`);
