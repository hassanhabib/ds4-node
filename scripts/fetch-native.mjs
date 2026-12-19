#!/usr/bin/env node
// Runs at `npm install`: puts the prebuilt addon for this machine in bins/<target>/, from the
// GitHub release of this package version. It never fails an install: a platform ds4 does not
// run on, an offline machine or a missing asset each leave one line in the log, and the package
// then reports at run time that no engine is available here (Ds4Client.engines.isSupported).
//
// Set DS4_NODE_SKIP_DOWNLOAD=1 to skip it (a local `npm run build:native` fills bins/ instead),
// DS4_NODE_BACKEND to pick the backend (cuda, rocm, metal, cpu) when the machine has more than
// one, and DS4_NODE_RELEASE_URL to fetch from a mirror.

import { spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { get as httpsGet } from "node:https";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const releaseUrl = process.env.DS4_NODE_RELEASE_URL ?? `https://github.com/hassanhabib/ds4-node/releases/download/v${version}`;

main().catch((error) => {
  console.log(`ds4-node: no prebuilt addon was fetched (${error.message}); the engine will report itself unavailable here`);
});

async function main() {
  if (process.env.DS4_NODE_SKIP_DOWNLOAD === "1") {
    console.log("ds4-node: DS4_NODE_SKIP_DOWNLOAD is set; not fetching a prebuilt addon");
    return;
  }

  const target = chooseTarget(process.platform, process.arch, process.env.DS4_NODE_BACKEND);
  if (target === null) {
    console.log(`ds4-node: ds4 does not run on ${process.platform}-${process.arch}; the engine will report itself unavailable here`);
    return;
  }

  const targetDirectory = join(root, "bins", target);
  if (existsSync(join(targetDirectory, "ds4-addon.node"))) {
    console.log(`ds4-node: ${target} addon already present`);
    return;
  }

  const assetName = `ds4-addon-${target}.tar.gz`;
  const assetUrl = `${releaseUrl}/${assetName}`;
  mkdirSync(join(root, "bins"), { recursive: true });
  const archive = join(root, "bins", assetName);
  console.log(`ds4-node: fetching ${assetUrl}`);
  await download(assetUrl, archive, 5);

  mkdirSync(targetDirectory, { recursive: true });
  const extracted = spawnSync("tar", ["-xzf", archive, "-C", targetDirectory], { stdio: "inherit" });
  rmSync(archive, { force: true });
  if (extracted.status !== 0) throw new Error("tar could not extract the addon archive");
  console.log(`ds4-node: ${target} addon ready`);
}

// The prebuilt that fits this machine, or null where ds4 does not run. Mirrors
// src/services/foundations/addons/AddonService.ts; keep the two the same.
function chooseTarget(platform, arch, backendOverride) {
  if (platform === "darwin" && arch === "arm64") return "darwin-arm64-metal";
  if (platform === "linux" && arch === "arm64") return "linux-arm64-cuda";
  if (platform === "linux" && arch === "x64") {
    if (backendOverride === "rocm") return "linux-x64-rocm";
    if (backendOverride === "cpu") return "linux-x64-cpu";
    if (!backendOverride && existsSync("/opt/rocm") && !existsSync("/usr/local/cuda") && !existsSync("/dev/nvidiactl")) return "linux-x64-rocm";
    return "linux-x64-cuda";
  }
  return null;
}

function download(url, destination, redirectsLeft) {
  return new Promise((resolvePromise, reject) => {
    httpsGet(url, { headers: { "user-agent": "ds4-node-install" } }, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirectsLeft > 0) {
        response.resume();
        resolvePromise(download(new URL(response.headers.location, url).toString(), destination, redirectsLeft - 1));
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`HTTP ${response.statusCode} for ${url}`));
        return;
      }
      const file = createWriteStream(destination);
      response.pipe(file);
      file.on("finish", () => file.close(() => resolvePromise()));
      file.on("error", reject);
    }).on("error", reject);
  });
}
