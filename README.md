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

## Platforms

| Target | Hardware | Addon |
|---|---|---|
| `darwin-arm64-metal` | Apple Silicon Macs | prebuilt |
| `linux-x64-cuda` | NVIDIA CUDA cards on Linux x64 | prebuilt |
| `linux-arm64-cuda` | NVIDIA DGX Spark (GB10) | prebuilt |
| `linux-x64-rocm` | AMD Strix Halo on Linux (ROCm) | prebuilt, best effort |
| Windows, Intel Macs | | none: ds4 upstream builds on POSIX systems only, and Intel Macs have only its CPU path |

Where there is no addon the package still installs and loads, and reports that the engine is
unavailable here, so a host can keep its other engines and hide this one.

Only the GGUF files the ds4 project produces run on ds4; see its
[model guide](https://github.com/antirez/ds4/blob/main/docs/MODELS.md).

## Install

```
npm i ds4-node
```

Node 20 or later. `npm install` fetches the prebuilt addon for the machine from this package's
GitHub release; set `DS4_NODE_SKIP_DOWNLOAD=1` to skip that and build it yourself:

```
git submodule update --init
npm run build:native            # picks the backend this machine has
npm run build:native -- --backend cpu
```

Building needs the platform's toolchain: Xcode's command-line tools on macOS; `cc`, `make` and
the CUDA toolkit (`nvcc`) or ROCm (`hipcc`) on Linux.

## Status

Project setup. The usage guide follows with the first release.

## Design

ds4-node is built to [The Standard](https://github.com/hassanhabib/The-Standard), test first:

- **Brokers** wrap the native addon, the platform, the process environment and logging, with
  no logic.
- **Foundation services** validate every input and localise every failure of the addon and of
  the platform.
- **A processing service** runs the life of one model: open, render, generate, close.
- **A client** (`Ds4Client`) is the only public door.

## License

MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
