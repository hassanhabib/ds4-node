import { NativeEngineBroker } from "../brokers/engines/NativeEngineBroker.js";
import { NodeEnvironmentBroker } from "../brokers/environments/NodeEnvironmentBroker.js";
import { NodeLoggingBroker } from "../brokers/loggings/NodeLoggingBroker.js";
import { NodePlatformBroker } from "../brokers/platforms/NodePlatformBroker.js";
import type { Logger } from "../models/brokers/loggings/Logger.js";
import type { AddonLocation } from "../models/foundations/addons/AddonLocation.js";
import { AddonService } from "../services/foundations/addons/AddonService.js";
import { EngineService } from "../services/foundations/engines/EngineService.js";
import { EngineProcessingService } from "../services/processings/engines/EngineProcessingService.js";
import { EnginesClient } from "./engines/EnginesClient.js";

export interface Ds4ClientOptions {
  // Where log lines go; left out, nothing is logged.
  readonly logger?: Logger;
}

const SILENT_LOGGER: Logger = {
  information: () => undefined,
  warning: () => undefined,
  error: () => undefined,
  critical: () => undefined,
};

// The package's entry point. `Ds4Client.create` finds the addon built for this machine and wires
// the engine behind `engines`; on a machine ds4 does not run on, or where no addon is installed,
// `engines.isSupported` is false and `engines.unavailableReason` says why, so a host can hide
// the engine instead of failing. One client runs one model: ds4 holds one model per process.
export class Ds4Client {
  public readonly engines: EnginesClient;
  public readonly addon: AddonLocation | undefined;

  private constructor(engines: EnginesClient, addon: AddonLocation | undefined) {
    this.engines = engines;
    this.addon = addon;
  }

  public static async create(ds4ClientOptions: Ds4ClientOptions = {}): Promise<Ds4Client> {
    const loggingBroker = new NodeLoggingBroker(ds4ClientOptions.logger ?? SILENT_LOGGER);
    const environmentBroker = new NodeEnvironmentBroker();
    const addonService = new AddonService(new NodePlatformBroker(), environmentBroker, loggingBroker);

    let addonLocation: AddonLocation;

    try {
      addonLocation = await addonService.resolveAddonLocation();
    } catch (error: unknown) {
      return new Ds4Client(new EnginesClient(undefined, error instanceof Error ? error : new Error(String(error))), undefined);
    }

    const engineBroker = new NativeEngineBroker(addonLocation.addonPath);
    const engineService = new EngineService(engineBroker, environmentBroker, loggingBroker, addonLocation.shadersPath);
    const engineProcessingService = new EngineProcessingService(engineService, loggingBroker);

    return new Ds4Client(new EnginesClient(engineProcessingService), addonLocation);
  }
}
