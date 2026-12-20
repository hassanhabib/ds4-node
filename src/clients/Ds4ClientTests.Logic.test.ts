import { describe, expect, it } from "vitest";

import { EngineClientUnavailableException } from "../models/clients/engines/exceptions/EngineClientUnavailableException.js";
import { Ds4Client } from "./Ds4Client.js";

// This machine has no prebuilt addon during unit tests (CI skips the download and Windows has
// none), so the client comes up with the engine unavailable and says why, instead of throwing.
describe("Ds4Client.create", () => {
  it("ShouldCreateClientWithoutAnAddonAndSayWhy", async () => {
    // given
    const logged: Error[] = [];
    const logger = { information: () => undefined, warning: () => undefined, error: (error: Error) => logged.push(error), critical: (error: Error) => logged.push(error) };

    // when
    const client = await Ds4Client.create({ logger });

    // then
    if (client.engines.isSupported) {
      expect(client.addon?.addonPath).toMatch(/ds4-addon\.node$/);
      return;
    }

    expect(client.addon).toBeUndefined();
    expect(client.engines.unavailableReason).toBeInstanceOf(Error);
    expect(logged).toHaveLength(1);
    const actualError = await client.engines.retrieveBackend().catch((error: unknown) => error);
    expect(actualError).toBeInstanceOf(EngineClientUnavailableException);
  });
});
