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

  it("ShouldGenerate", async () => {
    // given
    const tests = createEnginesClientTests();
    const pieces: GenerationPiece[] = [{ tokenId: 1, text: "Hi", segment: "answer" }];
    const outcome = { finishReason: "stop" as const, promptTokens: 1, generatedTokens: 1, stopToken: 2, promptMilliseconds: 1, generationMilliseconds: 1, contextPosition: 2 };
    tests.processingMock.generate.mockImplementation(async function* () {
      yield* pieces;
      return outcome;
    });
    const request = { promptTokenIds: [1], maxNewTokens: 5 };

    // when
    const generation = tests.enginesClient.generate(session, request);
    const first = await generation.next();
    const last = await generation.next();

    // then
    expect(first).toEqual({ done: false, value: pieces[0] });
    expect(last).toEqual({ done: true, value: outcome });
    expect(tests.processingMock.generate).toHaveBeenCalledWith(session, request, undefined);
  });

  it.each([
    (inner: Error) => new EngineProcessingValidationException(createRandomString(), inner),
    (inner: Error) => new EngineProcessingDependencyValidationException(createRandomString(), inner),
  ])("ShouldThrowClientValidationExceptionIfValidationErrorOccurs", async (createException) => {
    // given
    const tests = createEnginesClientTests();
    const innerError = new Error(createRandomString());
    tests.processingMock.openEngineModel.mockRejectedValue(createException(innerError));

    const expectedException = new EngineClientValidationException(
      "Engine client validation error occurred, fix the errors and try again.",
      innerError,
    );

    // when
    const actualError = await tests.enginesClient.openModel(engineOpen).catch((error: unknown) => error);

    // then
    expectSameExceptionAs(actualError, expectedException);
  });

  it.each([
    (inner: Error) => new EngineProcessingDependencyException(createRandomString(), inner),
    (inner: Error) => new EngineProcessingServiceException(createRandomString(), inner),
  ])("ShouldThrowClientDependencyExceptionIfDependencyErrorOccurs", async (createException) => {
    // given
    const tests = createEnginesClientTests();
    const innerError = new Error(createRandomString());
    tests.processingMock.generateAll.mockRejectedValue(createException(innerError));

    const expectedException = new EngineClientDependencyException("Engine client dependency error occurred, contact support.", innerError);

    // when
    const actualError = await tests.enginesClient.generateAll(session, { promptTokenIds: [1], maxNewTokens: 1 }).catch((error: unknown) => error);

    // then
    expectSameExceptionAs(actualError, expectedException);
  });

  it("ShouldThrowClientServiceExceptionIfServiceErrorOccurs", async () => {
    // given
    const tests = createEnginesClientTests();
    const serviceError = new Error(createRandomString());
    tests.processingMock.closeEngineModel.mockRejectedValue(serviceError);
    const expectedException = new EngineClientServiceException("Engine client service error occurred, contact support.", serviceError);

    // when
    const actualError = await tests.enginesClient.closeModel().catch((error: unknown) => error);

    // then
    expectSameExceptionAs(actualError, expectedException);
  });

  it("ShouldThrowClientUnavailableExceptionIfEngineIsUnsupportedHere", async () => {
    // given
    const reason = new UnsupportedPlatformAddonException(createRandomString());
    const enginesClient = new EnginesClient(undefined, reason);

    const expectedException = new EngineClientUnavailableException(
      "ds4 is not available on this machine; check isSupported before using the engine.",
      reason,
    );

    // when
    const actualError = await enginesClient.openModel(engineOpen).catch((error: unknown) => error);

    // then
    expect(enginesClient.isSupported).toBe(false);
    expect(enginesClient.unavailableReason).toBe(reason);
    expectSameExceptionAs(actualError, expectedException);
  });
});
