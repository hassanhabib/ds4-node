#!/usr/bin/env node
// Builds the ds4-node native addon from the vendored ds4 sources (deps/ds4) for this machine, or
// for the backend named with --backend. It drives ds4's own Makefile for the engine objects, so
// the engine is compiled exactly as upstream compiles it (with -fPIC added, because the result is
// a shared library), then compiles native/ds4_addon.c against the N-API headers and links both
// into bins/<target>/ds4-addon.node. On macOS it also copies the Metal shader sources beside the
// addon, because ds4 compiles them at run time.
//
//   node scripts/build-native.mjs [--backend cuda|rocm|metal|cpu] [--cuda-arch sm_121]
//                                 [--cpu-flags "-march=x86-64-v3"] [--jobs N]
//
// Targets: linux-x64-cuda, linux-arm64-cuda, linux-x64-rocm, darwin-arm64-metal, and the cpu
// backend on any Linux or macOS machine (for tests; the big models are not usable on it).
// Windows is not a target: ds4 upstream builds on POSIX only.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ds4 = join(root, "deps", "ds4");
const buildDirectory = join(root, "build");

const arguments_ = parseArguments(process.argv.slice(2));
const platform = process.platform;
const arch = process.arch;

if (platform === "win32") {
  fail("ds4 upstream builds on POSIX systems only; there is no Windows target (see README.md).");
}
if (!existsSync(join(ds4, "ds4.c"))) {
  fail("deps/ds4 is empty: run `git submodule update --init` first.");
}

const backend = arguments_.backend ?? defaultBackend(platform);
const target = `${platform}-${arch}-${backend}`;
const jobs = arguments_.jobs ?? String(Math.max(1, os.cpus().length));
const cpuFlags = arguments_["cpu-flags"] ?? (platform === "darwin" ? "-mcpu=native" : "-march=native");
const cudaArch = arguments_["cuda-arch"] ?? (arch === "arm64" ? "sm_121" : "native");
const nodeApiInclude = join(root, "node_modules", "node-api-headers", "include");

if (!existsSync(join(nodeApiInclude, "node_api.h"))) {
  fail("node-api-headers is not installed: run `npm install` first.");
}

console.log(`ds4-node: building ${target} (jobs=${jobs}, cpu flags: ${cpuFlags})`);
mkdirSync(buildDirectory, { recursive: true });

// --- 1. The engine objects, through ds4's Makefile with -fPIC -------------------------------------

const commonCflags = `-O3 -ffast-math -g ${cpuFlags} -Wall -Wextra -std=c99 -fPIC`;
const linuxCflags = `${commonCflags} -D_GNU_SOURCE -fno-finite-math-only`;

let engineObjects;
let makeVariables;
let linker;
let linkerFlags;
let linkerLibraries;
let addonDefines = "";

switch (backend) {
  case "metal": {
    if (platform !== "darwin") fail("the metal backend builds on macOS only");
    engineObjects = ["ds4.o", "ds4_image.o", "ds4_distributed.o", "ds4_tp.o", "ds4_ssd.o", "ds4_metal.o", "ds4_layer_pack.o", "ds4_engram.o"];
    makeVariables = [`CFLAGS=${commonCflags}`, `OBJCFLAGS=-O3 -ffast-math -g ${cpuFlags} -Wall -Wextra -fobjc-arc -fPIC`];
    linker = "cc";
    linkerFlags = ["-dynamiclib", "-undefined", "dynamic_lookup"];
    linkerLibraries = ["-lm", "-pthread", "-framework", "Foundation", "-framework", "Metal"];
    break;
  }
  case "cuda": {
    if (platform !== "linux") fail("the cuda backend builds on Linux only");
    const cudaHome = findCudaHome();
    const nvccflags = `-O3 -g -lineinfo --use_fast_math ${cudaArchFlags(cudaArch)} -Xcompiler ${cpuFlags} -Xcompiler -pthread -Xcompiler -fPIC`;
    engineObjects = [
      "ds4.o", "ds4_image.o", "ds4_distributed.o", "ds4_tp.o", "ds4_ssd.o", "ds4_cuda.o", "ds4_layer_pack.o", "ds4_engram.o",
      "cuda/mmq/ds4_ggml_stubs.o", "cuda/mmq/ds4_mmq.o", "cuda/mmq/ds4_mmq_d2r.o", "cuda/mmq/quantize.o", "cuda/mmq/mmid.o", "cuda/mmq/mmvq.o", "cuda/mmq/ds4_repack.o",
    ];
    makeVariables = [`CFLAGS=${linuxCflags}`, `NVCCFLAGS=${nvccflags}`, `CUDA_HOME=${cudaHome}`, `CUDA_ARCH=${cudaArch}`];
    linker = join(cudaHome, "bin", "nvcc");
    linkerFlags = ["-shared", ...nvccflags.split(" ")];
    linkerLibraries = ["-lm", "-Xcompiler", "-pthread", `-L${cudaHome}/targets/sbsa-linux/lib`, `-L${cudaHome}/lib64`, "-lcudart", "-lcublas"];
    break;
  }
  case "rocm": {
    if (platform !== "linux") fail("the rocm backend builds on Linux only");
    const rocmArch = arguments_["rocm-arch"] ?? "gfx1151";
    const rocmCflags = `-O3 -ffast-math -g -fno-finite-math-only -pthread -D__HIP_PLATFORM_AMD__ -Wno-unused-command-line-argument --offload-arch=${rocmArch} -fPIC`;
    engineObjects = [
      "ds4.o", "ds4_image.o", "ds4_distributed.o", "ds4_tp.o", "ds4_ssd.o", "ds4_rocm.o", "ds4_rocm_compat.o", "ds4_rocm_unavailable.o", "ds4_layer_pack.o", "ds4_engram.o",
      "cuda/mmq/ds4_ggml_stubs.rocm.o", "cuda/mmq/ds4_mmq.rocm.o", "cuda/mmq/quantize.rocm.o", "cuda/mmq/mmid.rocm.o", "cuda/mmq/mmvq.rocm.o", "cuda/mmq/d2r_stubs.rocm.o",
    ];
    makeVariables = [`CFLAGS=${linuxCflags} -DDS4_ROCM_BUILD`, `ROCM_CFLAGS=${rocmCflags}`, `ROCM_ARCH=${rocmArch}`];
    linker = findExecutable("hipcc", "/opt/rocm/bin/hipcc");
    linkerFlags = ["-shared", ...rocmCflags.split(" ")];
    linkerLibraries = ["-lm", "-pthread", "-lhipblas", "-lhipblaslt", "-lrocblas", "-lamdhip64"];
    addonDefines = "-DDS4_ROCM_BUILD";
    break;
  }
  case "cpu": {
    engineObjects = ["ds4_cpu.o", "ds4_image.o", "ds4_distributed.o", "ds4_tp.o", "ds4_ssd.o", "ds4_layer_pack.o"];
    makeVariables = [`CFLAGS=${platform === "darwin" ? commonCflags : linuxCflags}`];
    linker = "cc";
    linkerFlags = platform === "darwin" ? ["-dynamiclib", "-undefined", "dynamic_lookup"] : ["-shared", "-fPIC"];
    linkerLibraries = platform === "darwin" ? ["-lm", "-pthread", "-framework", "Foundation"] : ["-lm", "-pthread"];
    addonDefines = "-DDS4_NO_GPU";
    break;
  }
  default:
    fail(`unknown backend '${backend}': use cuda, rocm, metal or cpu`);
}

run("make", ["-C", ds4, `-j${jobs}`, ...makeVariables, ...engineObjects]);

// --- 2. The addon ------------------------------------------------------------------------------------

const addonObject = join(buildDirectory, `ds4_addon-${target}.o`);
run("cc", [
  "-std=c11", "-O2", "-g", "-fPIC", "-Wall", "-Wextra",
  ...(platform === "linux" ? ["-D_GNU_SOURCE"] : []),
  ...(addonDefines ? [addonDefines] : []),
  `-I${nodeApiInclude}`, `-I${ds4}`,
  "-c", join(root, "native", "ds4_addon.c"), "-o", addonObject,
]);

// --- 3. The shared library ---------------------------------------------------------------------------

const outputDirectory = join(root, "bins", target);
rmSync(outputDirectory, { recursive: true, force: true });
mkdirSync(outputDirectory, { recursive: true });
const output = join(outputDirectory, "ds4-addon.node");
run(linker, [...linkerFlags, "-o", output, addonObject, ...engineObjects.map((object) => join(ds4, object)), ...linkerLibraries]);

if (backend === "metal") {
  const shaders = join(outputDirectory, "metal");
  mkdirSync(shaders, { recursive: true });
  for (const file of readdirSync(join(ds4, "metal")).filter((name) => name.endsWith(".metal"))) {
    cpSync(join(ds4, "metal", file), join(shaders, file));
  }
}

console.log(`ds4-node: built ${output}`);

// --- helpers -----------------------------------------------------------------------------------------

function parseArguments(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i++) {
    const argument = argv[i];
    if (!argument.startsWith("--")) continue;
    const name = argument.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      parsed[name] = "true";
    } else {
      parsed[name] = value;
      i++;
    }
  }
  return parsed;
}

function defaultBackend(currentPlatform) {
  if (currentPlatform === "darwin") return process.arch === "arm64" ? "metal" : "cpu";
  if (findExecutable("nvcc", "/usr/local/cuda/bin/nvcc", { optional: true })) return "cuda";
  if (findExecutable("hipcc", "/opt/rocm/bin/hipcc", { optional: true })) return "rocm";
  return "cpu";
}

function findCudaHome() {
  if (process.env.CUDA_HOME && existsSync(join(process.env.CUDA_HOME, "bin", "nvcc"))) return process.env.CUDA_HOME;
  if (process.env.CUDA_PATH && existsSync(join(process.env.CUDA_PATH, "bin", "nvcc"))) return process.env.CUDA_PATH;
  if (existsSync("/usr/local/cuda/bin/nvcc")) return "/usr/local/cuda";
  const nvcc = findExecutable("nvcc", "", { optional: true });
  if (nvcc) return resolve(dirname(nvcc), "..");
  return fail("nvcc was not found: set CUDA_HOME to the CUDA toolkit");
}

function cudaArchFlags(requested) {
  if (requested === "sm_120" || requested === "sm_120a") return "-gencode arch=compute_120a,code=sm_120a -DDS4_CUDA_HAVE_MXF4=1";
  if (requested === "sm_121" || requested === "sm_121a") return "-gencode arch=compute_121a,code=sm_121a -DDS4_CUDA_HAVE_MXF4=1";
  return `-arch=${requested}`;
}

function findExecutable(name, fallback, options = {}) {
  const which = spawnSync(platform === "win32" ? "where" : "which", [name], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim().split(/\r?\n/)[0];
  if (fallback && existsSync(fallback)) return fallback;
  if (options.optional) return null;
  return fail(`${name} was not found`);
}

function run(command, commandArguments) {
  console.log(`> ${command} ${commandArguments.join(" ")}`);
  const result = spawnSync(command, commandArguments, { stdio: "inherit" });
  if (result.error) fail(`${command} could not run: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} exited with ${result.status}`);
}

function fail(message) {
  console.error(`ds4-node: ${message}`);
  process.exit(1);
}
