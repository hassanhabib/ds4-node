import { describe, expect, it } from "vitest";

import { EngineClientDependencyException } from "../../models/clients/engines/exceptions/EngineClientDependencyException.js";
import { EngineClientServiceException } from "../../models/clients/engines/exceptions/EngineClientServiceException.js";
import { EngineClientUnavailableException } from "../../models/clients/engines/exceptions/EngineClientUnavailableException.js";
import { EngineClientValidationException } from "../../models/clients/engines/exceptions/EngineClientValidationException.js";
import type { EngineOpen } from "../../models/foundations/engines/EngineOpen.js";
import { UnsupportedPlatformAddonException } from "../../models/foundations/addons/exceptions/UnsupportedPlatformAddonException.js";
import type { EngineSession } from "../../models/processings/engines/EngineSession.js";
import { EngineProcessingDependencyException } from "../../models/processings/engines/exceptions/EngineProcessingDependencyException.js";
import { EngineProcessingDependencyValidationException } from "../../models/processings/engines/exceptions/EngineProcessingDependencyValidationException.js";
import { EngineProcessingServiceException } from "../../models/processings/engines/exceptions/EngineProcessingServiceException.js";
import { EngineProcessingValidationException } from "../../models/processings/engines/exceptions/EngineProcessingValidationException.js";
import type { GenerationPiece } from "../../models/processings/engines/GenerationPiece.js";
import type { ModelReady } from "../../models/processings/engines/ModelReady.js";
import { EnginesClient } from "./EnginesClient.js";
import { createEnginesClientTests, createRandomString, expectSameExceptionAs } from "./EnginesClientTests.js";

const engineOpen: EngineOpen = { modelPath: "/models/ds4flash.gguf", contextSize: 32_768 };
const session: EngineSession = { id: "session-1", contextSize: 32_768 };

describe("EnginesClient", () => {
  it("ShouldOpenModel", async () => {
    // given
    const tests = createEnginesClientTests();
    const expectedModelReady = { contextSize: 32_768 } as ModelReady;
    tests.processingMock.openEngineModel.mockResolvedValue(expectedModelReady);

    // when
    const actualModelReady = await tests.enginesClient.openModel(engineOpen);

    // then
    expect(actualModelReady).toBe(expectedModelReady);
    expect(tests.enginesClient.isSupported).toBe(true);
    expect(tests.processingMock.openEngineModel).toHaveBeenCalledWith(engineOpen);
  });
});
