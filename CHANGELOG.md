# Changelog

## 0.1.1

- Published as `@hassanhabib/ds4-node` (npm refused the bare name as too close to an existing
  package). package.json names the repository, as npm's provenance check requires. The ROCm
  prebuilt's toolkit install reads the installer name from AMD's listing. No engine or API change.

## 0.1.0

First release.

- A native N-API addon over ds4's `ds4.h`, built from the vendored ds4 source (commit
  `dd23541`, 2026-12-19): open and close an engine, describe it, estimate context memory,
  tokenize, render a conversation through the model's own template, generate with ds4's
  sampling and stop rules on a worker thread, cancel.
- `Ds4Client.create` finds the prebuilt addon for the machine (`darwin-arm64-metal`,
  `linux-x64-cuda`, `linux-arm64-cuda`, `linux-x64-rocm`) and reports the engine unavailable
  elsewhere instead of failing.
- `Ds4Client.engines`: `openModel`, `createSession`, `renderChat`, `generate` (pieces filed as
  thought or answer, UTF-8 decoded across tokens), `generateAll`, `retrieveDefaultSampling`,
  `retrieveContextMemoryEstimate`, `tokenizeText`, `retrieveTokenText`, `freeSession`,
  `closeModel`. One model per process; generations one at a time; abort stops the engine.
- Prebuilt addons are attached to each GitHub release and fetched at `npm install`;
  `npm run build:native` builds one locally.
