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

  it.each([
    (inner: Error) => new EngineDependencyException(createRandomString(), inner),
    (inner: Error) => new EngineServiceException(createRandomString(), inner),
  ])("ShouldThrowDependencyExceptionOnOpenIfDependencyErrorOccursAndLogIt", async (createException) => {
    // given
    const tests = createEngineProcessingServiceTests();
    const innerException = new Error(createRandomString());
    const dependencyException = createException(innerException);

    const expectedException = new EngineProcessingDependencyException(
      "Engine processing dependency error occurred, contact support.",
      innerException,
    );

    tests.engineServiceMock.openEngine.mockRejectedValue(dependencyException);

    // when
    const openTask = tests.engineProcessingService.openEngineModel(createRandomEngineOpen());

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.openEngine, tests.loggingBrokerMock.logError]);
  });

  it("ShouldThrowDependencyExceptionOnGenerateIfEngineFailsAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const innerException = new Error(createRandomString());
    tests.engineServiceMock.generate.mockRejectedValue(new EngineDependencyException(createRandomString(), innerException));

    const expectedException = new EngineProcessingDependencyException(
      "Engine processing dependency error occurred, contact support.",
      innerException,
    );

    // when
    const generateTask = tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest());

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.generate, tests.loggingBrokerMock.logError]);
  });

  it("ShouldThrowServiceExceptionOnOpenIfServiceErrorOccursAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const serviceError = new Error(createRandomString());

    const failedEngineProcessingServiceException = new FailedEngineProcessingServiceException(
      "Failed engine processing service error occurred, contact support.",
      serviceError,
    );

    const expectedException = new EngineProcessingServiceException(
      "Engine processing service error occurred, contact support.",
      failedEngineProcessingServiceException,
    );

    tests.engineServiceMock.openEngine.mockRejectedValue(serviceError);

    // when
    const openTask = tests.engineProcessingService.openEngineModel(createRandomEngineOpen());

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedException);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.openEngine, tests.loggingBrokerMock.logError]);
  });

  it("ShouldThrowServiceExceptionOnGenerateIfServiceErrorOccursAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const serviceError = new Error(createRandomString());

    const failedEngineProcessingServiceException = new FailedEngineProcessingServiceException(
      "Failed engine processing service error occurred, contact support.",
      serviceError,
    );

    const expectedException = new EngineProcessingServiceException(
      "Engine processing service error occurred, contact support.",
      failedEngineProcessingServiceException,
    );

    tests.engineServiceMock.generate.mockRejectedValue(serviceError);

    // when
    const generateTask = tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest());

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.generate, tests.loggingBrokerMock.logError]);
  });

  it("ShouldCloseEngineModelEvenIfASessionWillNotFreeAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    await createSession(tests);
    tests.engineServiceMock.freeSession.mockRejectedValue(new EngineDependencyException(createRandomString(), new Error(createRandomString())));
    tests.engineServiceMock.closeEngine.mockResolvedValue();

    // when
    await tests.engineProcessingService.closeEngineModel();

    // then
    expect(tests.engineServiceMock.closeEngine).toHaveBeenCalledWith(opened.engine);
    expect(tests.loggingBrokerMock.logWarning).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.freeSession, tests.engineServiceMock.closeEngine, tests.loggingBrokerMock.logWarning]);
  });
});
