import { describe, expect, it } from "vitest";

import { EngineDependencyException } from "../../../models/foundations/engines/exceptions/EngineDependencyException.js";
import { EngineDependencyValidationException } from "../../../models/foundations/engines/exceptions/EngineDependencyValidationException.js";
import { EngineServiceException } from "../../../models/foundations/engines/exceptions/EngineServiceException.js";
import { EngineValidationException } from "../../../models/foundations/engines/exceptions/EngineValidationException.js";
import { EngineProcessingDependencyException } from "../../../models/processings/engines/exceptions/EngineProcessingDependencyException.js";
import { EngineProcessingDependencyValidationException } from "../../../models/processings/engines/exceptions/EngineProcessingDependencyValidationException.js";
import { EngineProcessingServiceException } from "../../../models/processings/engines/exceptions/EngineProcessingServiceException.js";
import { FailedEngineProcessingServiceException } from "../../../models/processings/engines/exceptions/FailedEngineProcessingServiceException.js";
import {
  createEngineProcessingServiceTests,
  createRandomEngineOpen,
  createRandomGenerationRequest,
  createRandomString,
  createSession,
  expectSameExceptionAs,
  openModel,
  verifyNoOtherCalls,
} from "./EngineProcessingServiceTests.js";

describe("EngineProcessingService exceptions", () => {
  it.each([
    (inner: Error) => new EngineValidationException(createRandomString(), inner),
    (inner: Error) => new EngineDependencyValidationException(createRandomString(), inner),
  ])("ShouldThrowDependencyValidationExceptionOnOpenIfDependencyValidationErrorOccursAndLogIt", async (createException) => {
    // given
    const tests = createEngineProcessingServiceTests();
    const innerException = new Error(createRandomString());
    const dependencyValidationException = createException(innerException);

    const expectedException = new EngineProcessingDependencyValidationException(
      "Engine processing dependency validation error occurred, fix the errors and try again.",
      innerException,
    );

    tests.engineServiceMock.openEngine.mockRejectedValue(dependencyValidationException);

    // when
    const openTask = tests.engineProcessingService.openEngineModel(createRandomEngineOpen());

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedException);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.openEngine, tests.loggingBrokerMock.logError]);
  });
});
