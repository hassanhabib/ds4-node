// The package's own version, kept in step with package.json.
export const DS4_NODE_VERSION = "0.1.1";

// The upstream engine compiled into this release: the antirez/ds4 commit the deps/ds4 submodule
// is pinned to. ds4 has no releases and moves daily; the engine's C API (ds4.h) is what this
// package binds, so the pin moves deliberately, with the native build and a model-backed check.
export const DS4_UPSTREAM_COMMIT = "dd23541a2df726dae82fbba1cbb4fb233a6e5f02";
export const DS4_UPSTREAM_DATE = "2026-12-19";
