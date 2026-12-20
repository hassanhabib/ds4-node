import type { EnvironmentBroker } from "../../../brokers/environments/EnvironmentBroker.js";
import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import type { PlatformBroker } from "../../../brokers/platforms/PlatformBroker.js";
import {
  ADDON_FILE_NAME,
  SHADERS_DIRECTORY_NAME,
  type AddonBackend,
  type AddonLocation,
} from "../../../models/foundations/addons/AddonLocation.js";
import { NotFoundAddonException } from "../../../models/foundations/addons/exceptions/NotFoundAddonException.js";
import { UnsupportedPlatformAddonException } from "../../../models/foundations/addons/exceptions/UnsupportedPlatformAddonException.js";
import { createTryCatch, type TryCatch } from "./AddonService.Exceptions.js";

// The environment variable that names the backend to use when a machine has more than one addon.
export const BACKEND_VARIABLE = "DS4_NODE_BACKEND";

// The backends each machine can run, in the order they are preferred. A machine not listed here
// is one ds4 does not run on. Mirrors scripts/fetch-native.mjs; keep the two the same.
const BACKENDS_BY_MACHINE: ReadonlyMap<string, readonly AddonBackend[]> = new Map([
  ["darwin-arm64", ["metal"]],
  ["linux-x64", ["cuda", "rocm", "cpu"]],
  ["linux-arm64", ["cuda", "cpu"]],
]);

// The addon foundation: which prebuilt addon this machine runs, found among the ones installed
// under the package's bins folder. It decides nothing about the engine itself.
export class AddonService {
  private readonly platformBroker: PlatformBroker;
  private readonly environmentBroker: EnvironmentBroker;
  private readonly loggingBroker: LoggingBroker;
  private readonly tryCatch: TryCatch;

  public constructor(platformBroker: PlatformBroker, environmentBroker: EnvironmentBroker, loggingBroker: LoggingBroker) {
    this.platformBroker = platformBroker;
    this.environmentBroker = environmentBroker;
    this.loggingBroker = loggingBroker;
    this.tryCatch = createTryCatch(this.loggingBroker);
  }

  public resolveAddonLocation(): Promise<AddonLocation> {
    return this.tryCatch(async () => {
      const platform = await this.platformBroker.selectPlatform();
      const architecture = await this.platformBroker.selectArchitecture();
      const machine = `${platform}-${architecture}`;
      const backends = BACKENDS_BY_MACHINE.get(machine);

      if (backends === undefined) {
        throw new UnsupportedPlatformAddonException(
          `ds4 does not run on ${machine}: it builds for Apple Silicon Macs and Linux (CUDA, ROCm) only.`,
        );
      }

      const packageDirectory = await this.platformBroker.selectPackageDirectory();
      const override = await this.environmentBroker.selectVariable(BACKEND_VARIABLE);
      const candidates = backends.filter((backend) => override === undefined || override === "" || backend === override);

      for (const backend of candidates) {
        const target = `${machine}-${backend}`;
        const targetDirectory = `${packageDirectory}/bins/${target}`;
        const addonPath = `${targetDirectory}/${ADDON_FILE_NAME}`;

        if (await this.platformBroker.selectFileExists(addonPath)) {
          const addonLocation: AddonLocation = { target, platform, architecture, backend, addonPath };

          return backend === "metal" ? { ...addonLocation, shadersPath: `${targetDirectory}/${SHADERS_DIRECTORY_NAME}` } : addonLocation;
        }
      }

      const looked = candidates.map((backend) => `${machine}-${backend}`).join(", ");

      throw new NotFoundAddonException(
        `No ds4 addon is installed for ${machine} (looked for ${looked} under ${packageDirectory}/bins): ` +
          "reinstall the package with network access, or build it with `npm run build:native`.",
      );
    });
  }
}
