# Third-party notices

ds4-node compiles the ds4 engine into its native addon. The engine's source is vendored as the
git submodule `deps/ds4`, pinned to the commit named in `src/Version.ts`, and is not modified.

- **ds4 (DwarfStar)**, MIT License.
  Copyright (c) 2026 The ds4.c authors. Copyright (c) 2023-2026 The ggml authors.
  Copyright (c) 2023 DeepSeek. https://github.com/antirez/ds4/blob/main/LICENSE
  ds4 retains source-level pieces adapted from llama.cpp and GGML (GGUF quant layouts and tables,
  CPU quant/dot logic, certain kernels, the vendored `cuda/mmq` prefill tier), under MIT.
- **iris** image decoders (`deps/ds4/third_party/iris`), under the license in that folder, built
  into the engine for its vision models.

The Metal build ships ds4's shader sources (`metal/*.metal`) beside the addon, unmodified, because
the engine compiles them at run time.

Model files are not part of ds4 or of this package. Each model's own license applies to it.
