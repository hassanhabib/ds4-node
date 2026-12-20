# ds4-node

Run the [ds4 (DwarfStar)](https://github.com/antirez/ds4) inference engine from Node.js, in
process, the way node-llama-cpp runs llama.cpp.

> **Independent project.** ds4-node is not made by, endorsed by or affiliated with the ds4
> project. "ds4" and "DwarfStar" name the engine this package binds.

## Purpose

### Observation

ds4 runs a few excellent large models (DeepSeek V4 and V4.1, GLM 5.2 and 5.3, Mistral 5,
Qwen3.8 Flash Next, Qwen4-35B-A3B) on hardware people own: Apple Silicon Macs, DGX Sparks,
CUDA cards and Strix Halo. It ships as C programs (`ds4`, `ds4-server`, `ds4-agent`) built from
one engine (`ds4.c`, `ds4.h`) and has no library packaging: no shared library, no bindings. A
Node.js program, such as a desktop or command-line LLM host, cannot run a ds4 model today
without standing up `ds4-server` beside itself and talking to it over HTTP.

### Articulation

A Node.js program needs to open one of ds4's models in its own process, render a conversation
through the model's own chat template, generate an answer token by token with the model's own
stop rules and thinking modes, stop early, and close the model, with the engine's GPU work on
a worker thread so the event loop stays free. On a machine ds4 does not run on, it needs to
know that before it tries, not from a failed load.

### Solutioning

ds4-node compiles ds4's engine into an N-API addon (`native/ds4_addon.c` over `ds4.h`) and
drives it through typed, test-first layers: brokers over the addon, the environment and the
platform; foundation services that validate every input and localise every failure; a
processing service that runs the life of one model; and one client. Prebuilt addons ship per
platform and backend; the package itself has no runtime dependencies.

## Models

- **Engine open**: the model's GGUF, the context size and ds4's own knobs.
- **Model ready**: what ds4 reports about the opened model and the context it was opened for.
- **Engine session**: one inference timeline with its own KV cache; a conversation lives in one.
- **Chat prompt**: messages, a system message and how much the model may think.
- **Generation request**: the prompt as token ids, the token budget and sampling.
- **Generation piece**: one generated token as text, filed as thought or answer.
- **Generation outcome**: how a generation ended, with its counts and times.

## Simulation

The caller opens a model and creates a session. For each turn it renders the whole conversation
to tokens and generates; the session reuses the prefix it already holds, so only the new turn is
read. It reads pieces as they come, stopping early if it aborts, and frees the session when the
conversation ends. It closes the model when it is done.

## Platforms

| Target | Hardware | Addon |
|---|---|---|
| `darwin-arm64-metal` | Apple Silicon Macs | prebuilt |
| `linux-x64-cuda` | NVIDIA CUDA cards on Linux x64 | prebuilt |
| `linux-arm64-cuda` | NVIDIA DGX Spark (GB10) | prebuilt |
| `linux-x64-rocm` | AMD Strix Halo on Linux (ROCm) | prebuilt, best effort |
| Windows, Intel Macs | | none: ds4 upstream builds on POSIX systems only, and Intel Macs have only its CPU path |

Where there is no addon the package still installs and loads: `engines.isSupported` is false
and `engines.unavailableReason` says why, so a host can keep its other engines and hide this one.

Only the GGUF files the ds4 project produces run on ds4; see its
[model guide](https://github.com/antirez/ds4/blob/main/docs/MODELS.md) for downloads and the
memory each needs (64 to 128 GB for most of them).

## Install

```
npm i @hassanhabib/ds4-node
```

Node 20 or later. `npm install` fetches the prebuilt addon for the machine from this package's
GitHub release. Set `DS4_NODE_SKIP_DOWNLOAD=1` to skip that and build it yourself:

```
git submodule update --init
npm run build:native            # picks the backend this machine has
npm run build:native -- --backend cpu
```

Building needs the platform's toolchain: Xcode's command-line tools on macOS; `cc`, `make` and
the CUDA toolkit (`nvcc`) or ROCm (`hipcc`) on Linux. `DS4_NODE_BACKEND=cuda|rocm|cpu` picks
the addon on a Linux machine that has more than one.

## Use

```ts
import { Ds4Client } from "@hassanhabib/ds4-node";

const ds4 = await Ds4Client.create({ logger: console });

if (!ds4.engines.isSupported) {
  console.log(ds4.engines.unavailableReason?.message);
  process.exit(0);
}

const model = await ds4.engines.openModel({ modelPath: "/models/ds4flash.gguf", contextSize: 32768 });
console.log(model.description.modelName, model.description.family, model.description.backend);

const session = await ds4.engines.createSession();
const messages = [{ role: "user" as const, content: "Explain Redis streams in one paragraph." }];
const promptTokenIds = await ds4.engines.renderChat(session, { messages, thinkMode: "none" });
const sampling = await ds4.engines.retrieveDefaultSampling(session, "none");

const generation = ds4.engines.generate(session, { promptTokenIds, maxNewTokens: 512, sampling, thinkMode: "none" });

for (;;) {
  const next = await generation.next();

  if (next.done) {
    console.log("\n", next.value.finishReason, next.value.generatedTokens, "tokens");
    break;
  }

  if (next.value.segment === "answer") process.stdout.write(next.value.text);
}

await ds4.engines.freeSession(session);
await ds4.engines.closeModel();
```

`generateAll` returns every piece, the thought and the answer as text, and the outcome at once.

### Conversations

A session holds the KV cache. Render the whole conversation each turn (the earlier turns, the
model's answers as `assistant` messages, the new `user` message) and generate on the same
session: ds4 keeps the prefix it already evaluated and reads only what is new. A new
conversation is a new session, or the same session with an unrelated prompt (the cache is then
rebuilt).

### Thinking

`thinkMode` is ds4's: `"none"` closes the thinking tag in the prompt so the model answers
directly; `"high"` and `"max"` let it reason first; `"low"` and `"medium"` are Qwen3.8's levels; a
number from 0 to 100 is DeepSeek V4.1's reasoning effort. Pass the same mode to `renderChat` and
to `generate`, because it decides both the prompt and which tokens end the answer. Pieces come
filed as `"thought"` or `"answer"`; Mistral keeps its reasoning in the answer text.

### Sampling

`retrieveDefaultSampling(session, thinkMode)` returns what ds4's own CLI would use for the model
family and mode (Qwen4-35B and GLM have their own defaults); pass it, or your own
`temperature`, `topP`, `topK`, `minP`, `presencePenalty` and `seed`.

### Stopping

Abort the `signal` in the generation options, or leave the generation early, and ds4-node stops
the engine at its next token and waits for it. Generations on one model run one at a time.

### Memory

`retrieveContextMemoryEstimate(contextSize)` prices a context before a session is created, in
bytes, as ds4 does.

## Running it in a host

- **One model per process.** ds4 keeps the loaded model in process-wide state, as its own
  programs do; the client refuses a second `openModel`. A host that serves several models runs
  one process per model, which is also where to put the engine so that its own exits never take
  the host down.
- **The engine can end the process.** ds4 exits on conditions it treats as fatal (out of
  memory, a file it cannot read). Run it in a child process you supervise, as the PeerLLM hosts
  do with their engine workers.
- **One lock per process.** ds4 refuses to start while another ds4 holds its lock file;
  ds4-node gives each process a lock of its own (`DS4_LOCK_FILE`), so hosts and ds4's own CLI
  can share a machine. Two engines in one process are still refused.
- **Metal shaders.** On Apple Silicon ds4 compiles its shaders from source at run time; the
  sources ship beside the addon and ds4-node points the engine at them before it opens.
- **Standard error.** ds4 writes its own reports (load progress, warnings, the reason an open
  failed) to standard error. Capture the process's standard error to see them.

## Errors

Every failure leaves the client as one of four exceptions, each wrapping its cause in
`innerError`:

- `EngineClientValidationException`: the input broke a rule, the model file or context cannot
  be opened here (`FailedEngineOpenException`, `FailedEngineSessionException`), a session or
  model was already closed, or no model is open. Fix the input and try again.
- `EngineClientDependencyException`: the engine failed while it ran
  (`FailedEngineGenerationException`) or the addon faulted.
- `EngineClientUnavailableException`: ds4 does not run on this machine
  (`UnsupportedPlatformAddonException`) or no addon is installed (`NotFoundAddonException`).
- `EngineClientServiceException`: a fault in ds4-node.

## Version pinning

ds4 has no releases and changes daily. Each release of ds4-node names the ds4 commit compiled
into it (`DS4_UPSTREAM_COMMIT`, `DS4_UPSTREAM_DATE`) and pins it as the `deps/ds4` submodule;
the pin moves deliberately, with the native build and a model-backed check on real hardware.

## Not covered yet

- Images (ds4's vision encoders), tool-call parsing, logprobs.
- Speculative decoding (MTP, DSpark): the options are passed to the engine, but generation uses
  ds4's plain sample-and-eval loop.
- Several sessions decoding in one batch, session save and restore, tensor and pipeline
  parallelism across machines.
- Windows: ds4 upstream builds on POSIX systems only.

## Design

ds4-node is built to [The Standard](https://github.com/hassanhabib/The-Standard), test first:

- **Brokers** wrap the native addon (`NativeEngineBroker`), the platform, the process
  environment and logging, with no logic.
- **Foundation services** find the addon for this machine (`AddonService`) and drive the engine
  (`EngineService`), validating every input and localising every failure.
- **A processing service** (`EngineProcessingService`) runs the life of one model: open and
  describe, sessions, chat rendering, one generation at a time turned into text pieces, close.
- **A client** (`Ds4Client.engines`) is the only public door.

Each layer turns its failures into its own validation, dependency and service exceptions. The
native addon is one C file over `ds4.h`; `scripts/smoke-native.mjs` loads it without a model
and `scripts/smoke-model.mjs` runs a model end to end on a machine that has one.

## License

MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
