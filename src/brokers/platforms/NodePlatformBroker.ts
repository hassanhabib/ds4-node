import { access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { PlatformBroker } from "./PlatformBroker.js";

// The machine over node:process, node:fs and this module's own location (dist/brokers/platforms,
// three folders below the package root).
export class NodePlatformBroker implements PlatformBroker {
  public async selectPlatform(): Promise<string> {
    return process.platform;
  }

  public async selectArchitecture(): Promise<string> {
    return process.arch;
  }

  public async selectPackageDirectory(): Promise<string> {
    return resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
  }

  public selectFileExists(path: string): Promise<boolean> {
    return access(path).then(
      () => true,
      () => false,
    );
  }
}
