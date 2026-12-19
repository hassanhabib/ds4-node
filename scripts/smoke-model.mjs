#!/usr/bin/env node
// Runs a ds4 model end to end through the built package: open, describe, render a chat,
// generate, cancel a second generation, close. Needs `npm run build` and an addon in bins/.
//
//   node scripts/smoke-model.mjs <model.gguf> [contextSize] [thinkMode] [maxNewTokens]
//
// The engine's own reports go to standard error.

import { Ds4Client } from "../dist/index.js";

const [modelPath, contextText = "8192", thinkMode = "none", maxText = "128"] = process.argv.slice(2);
if (!modelPath) {
  console.error("usage: node scripts/smoke-model.mjs <model.gguf> [contextSize] [thinkMode] [maxNewTokens]");
  process.exit(2);
}

const logger = {
  information: (message) => console.error(`[info] ${message}`),
  warning: (message) => console.error(`[warn] ${message}`),
  error: (error) => console.error(`[error] ${error.message}`),
  critical: (error) => console.error(`[critical] ${error.message}`),
};

const ds4 = await Ds4Client.create({ logger });
if (!ds4.engines.isSupported) {
  console.error(`ds4 is unavailable here: ${ds4.engines.unavailableReason?.message}`);
  process.exit(1);
}
console.log(`addon: ${ds4.addon.target}`);

const startedAt = Date.now();
const model = await ds4.engines.openModel({ modelPath, contextSize: Number(contextText) });
console.log(`opened ${model.description.modelName} (${model.description.family}) on ${model.description.backend} in ${((Date.now() - startedAt) / 1000).toFixed(1)} s`);
console.log(`vocabulary ${model.description.vocabularySize}, layers ${model.description.layerCount}, eos ${model.description.endOfSequenceToken}, mtp ${model.description.hasMtp}`);

const estimate = await ds4.engines.retrieveContextMemoryEstimate(Number(contextText));
console.log(`context ${estimate.contextSize}: ${(estimate.totalBytes / 1024 / 1024).toFixed(0)} MiB`);

const session = await ds4.engines.createSession();
const sampling = await ds4.engines.retrieveDefaultSampling(session, thinkMode);
console.log(`sampling: ${JSON.stringify(sampling)}`);

const messages = [{ role: "user", content: "In one sentence, what is a mixture-of-experts model?" }];
const promptTokenIds = await ds4.engines.renderChat(session, { messages, thinkMode });
console.log(`prompt: ${promptTokenIds.length} tokens`);

let thought = "";
let answer = "";
const generation = ds4.engines.generate(
  session,
  { promptTokenIds, maxNewTokens: Number(maxText), sampling, thinkMode },
  { onProgress: (progress) => console.error(`[progress] ${progress.event} ${progress.current}/${progress.total}`) },
);
const generationStartedAt = Date.now();
for (;;) {
  const next = await generation.next();
  if (next.done) {
    const outcome = next.value;
    console.log(`\n--- ${outcome.finishReason}: ${outcome.generatedTokens} tokens, prompt ${outcome.promptMilliseconds.toFixed(0)} ms, ` +
      `generation ${outcome.generationMilliseconds.toFixed(0)} ms (${(outcome.generatedTokens / (outcome.generationMilliseconds / 1000)).toFixed(1)} tok/s), ` +
      `position ${outcome.contextPosition}, wall ${Date.now() - generationStartedAt} ms`);
    break;
  }
  if (next.value.segment === "thought") thought += next.value.text;
  else {
    answer += next.value.text;
    process.stdout.write(next.value.text);
  }
}
if (thought) console.log(`--- thought (${thought.length} chars): ${thought.slice(0, 200)}${thought.length > 200 ? "..." : ""}`);

// A second turn on the same session reuses the prefix; it is cancelled after a few tokens.
const followUp = [...messages, { role: "assistant", content: answer.trim() }, { role: "user", content: "Now say it as a haiku." }];
const followUpTokens = await ds4.engines.renderChat(session, { messages: followUp, thinkMode });
const abortController = new AbortController();
let seen = 0;
const second = ds4.engines.generate(session, { promptTokenIds: followUpTokens, maxNewTokens: 64, sampling, thinkMode }, { signal: abortController.signal });
for (;;) {
  const next = await second.next();
  if (next.done) {
    console.log(`--- second turn ${next.value.finishReason} after ${seen} pieces (prompt ${next.value.promptTokens} tokens, ${next.value.promptMilliseconds.toFixed(0)} ms prefill with prefix reuse)`);
    break;
  }
  if (++seen === 5) abortController.abort();
}

await ds4.engines.freeSession(session);
await ds4.engines.closeModel();
console.log("closed");
