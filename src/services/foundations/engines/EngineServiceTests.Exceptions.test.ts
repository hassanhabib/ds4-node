import { describe, expect, it } from "vitest";

import { ClosedEngineException } from "../../../models/foundations/engines/exceptions/ClosedEngineException.js";
import { EngineDependencyException } from "../../../models/foundations/engines/exceptions/EngineDependencyException.js";
import { EngineDependencyValidationException } from "../../../models/foundations/engines/exceptions/EngineDependencyValidationException.js";
import { EngineServiceException } from "../../../models/foundations/engines/exceptions/EngineServiceException.js";
import { FailedEngineDependencyException } from "../../../models/foundations/engines/exceptions/FailedEngineDependencyException.js";
import { FailedEngineGenerationException } from "../../../models/foundations/engines/exceptions/FailedEngineGenerationException.js";
import { FailedEngineOpenException } from "../../../models/foundations/engines/exceptions/FailedEngineOpenException.js";
import { FailedEngineServiceException } from "../../../models/foundations/engines/exceptions/FailedEngineServiceException.js";
import { FailedEngineSessionException } from "../../../models/foundations/engines/exceptions/FailedEngineSessionException.js";
import { InvalidArgumentEngineException } from "../../../models/foundations/engines/exceptions/InvalidArgumentEngineException.js";
import {
  createEngineHandle,
  createEngineServiceTests,
  createErrorWithCode,
  createRandomEngineOpen,
  createRandomGenerationRequest,
  createRandomNumber,
  createRandomString,
  createSessionHandle,
  expectSameExceptionAs,
  verifyNoOtherCalls,
  type EngineServiceTests,
} from "./EngineServiceTests.js";

function prepareOpen(tests: EngineServiceTests): void {
  tests.environmentBrokerMock.selectTemporaryDirectory.mockResolvedValue("/tmp");
  tests.environmentBrokerMock.selectProcessId.mockResolvedValue(createRandomNumber());
  tests.environmentBrokerMock.updateVariable.mockResolvedValue();
}

const openCalls = (tests: EngineServiceTests) => [
  tests.environmentBrokerMock.selectTemporaryDirectory,
  tests.environmentBrokerMock.selectProcessId,
  tests.environmentBrokerMock.updateVariable,
  tests.engineBrokerMock.openEngine,
];

describe("EngineService exceptions", () => {
  it("ShouldThrowDependencyValidationExceptionOnOpenIfEngineRefusesTheModelAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    prepareOpen(tests);
    const openError = createErrorWithCode("DS4_OPEN_FAILED");

    const failedEngineOpenException = new FailedEngineOpenException(
      "Failed engine open error occurred: the model could not be opened on this machine, see the engine's report.",
      openError,
    );

    const expectedEngineDependencyValidationException = new EngineDependencyValidationException(
      "Engine dependency validation error occurred, fix the errors and try again.",
      failedEngineOpenException,
    );

    tests.engineBrokerMock.openEngine.mockRejectedValue(openError);

    // when
    const openTask = tests.engineService.openEngine(createRandomEngineOpen());

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedEngineDependencyValidationException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedEngineDependencyValidationException);
    verifyNoOtherCalls(tests, [...openCalls(tests), tests.loggingBrokerMock.logError]);
  });

  it("ShouldThrowDependencyValidationExceptionOnCreateSessionIfEngineRefusesTheSessionAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const sessionError = createErrorWithCode("DS4_SESSION_FAILED");

    const failedEngineSessionException = new FailedEngineSessionException(
      "Failed engine session error occurred: the session could not be created, see the engine's report.",
      sessionError,
    );

    const expectedEngineDependencyValidationException = new EngineDependencyValidationException(
      "Engine dependency validation error occurred, fix the errors and try again.",
      failedEngineSessionException,
    );

    tests.engineBrokerMock.createSession.mockRejectedValue(sessionError);

    // when
    const createTask = tests.engineService.createSession(createEngineHandle(), createRandomNumber());

    // then
    const actualError = await createTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedEngineDependencyValidationException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.createSession, tests.loggingBrokerMock.logError]);
  });

  it.each(["DS4_ENGINE_CLOSED", "DS4_SESSION_FREED"])(
    "ShouldThrowDependencyValidationExceptionOnGenerateIfEngineOrSessionIsClosedAndLogIt",
    async (closedCode) => {
      // given
      const tests = createEngineServiceTests();
      const closedError = createErrorWithCode(closedCode);

      const closedEngineException = new ClosedEngineException(
        "Closed engine error occurred: the engine or session was already closed.",
        closedError,
      );

      const expectedEngineDependencyValidationException = new EngineDependencyValidationException(
        "Engine dependency validation error occurred, fix the errors and try again.",
        closedEngineException,
      );

      tests.engineBrokerMock.generate.mockRejectedValue(closedError);

      // when
      const generateTask = tests.engineService.generate(createSessionHandle(), createRandomGenerationRequest(), createRandomNumber(), () => {}, () => {});

      // then
      const actualError = await generateTask.catch((error: unknown) => error);
      expectSameExceptionAs(actualError, expectedEngineDependencyValidationException);
      expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
      verifyNoOtherCalls(tests, [tests.engineBrokerMock.generate, tests.loggingBrokerMock.logError]);
    },
  );

  it("ShouldThrowDependencyValidationExceptionOnTokenizeIfAddonRefusesTheArgumentAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const argumentError = createErrorWithCode("DS4_ADDON_ARGUMENT");

    const invalidArgumentEngineException = new InvalidArgumentEngineException(
      "Invalid engine argument error occurred, fix the errors and try again.",
      argumentError,
    );

    const expectedEngineDependencyValidationException = new EngineDependencyValidationException(
      "Engine dependency validation error occurred, fix the errors and try again.",
      invalidArgumentEngineException,
    );

    tests.engineBrokerMock.tokenizeText.mockRejectedValue(argumentError);

    // when
    const tokenizeTask = tests.engineService.tokenizeText(createEngineHandle(), createRandomString());

    // then
    const actualError = await tokenizeTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedEngineDependencyValidationException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.tokenizeText, tests.loggingBrokerMock.logError]);
  });

  it.each(["DS4_SYNC_FAILED", "DS4_EVAL_FAILED", "DS4_SAMPLE_FAILED"])(
    "ShouldThrowDependencyExceptionOnGenerateIfEngineFailsAndLogIt",
    async (generationCode) => {
      // given
      const tests = createEngineServiceTests();
      const generationError = createErrorWithCode(generationCode);

      const failedEngineGenerationException = new FailedEngineGenerationException(
        "Failed engine generation error occurred, contact support.",
        generationError,
      );

      const expectedEngineDependencyException = new EngineDependencyException(
        "Engine dependency error occurred, contact support.",
        failedEngineGenerationException,
      );

      tests.engineBrokerMock.generate.mockRejectedValue(generationError);

      // when
      const generateTask = tests.engineService.generate(createSessionHandle(), createRandomGenerationRequest(), createRandomNumber(), () => {}, () => {});

      // then
      const actualError = await generateTask.catch((error: unknown) => error);
      expectSameExceptionAs(actualError, expectedEngineDependencyException);
      expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
      expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedEngineDependencyException);
      verifyNoOtherCalls(tests, [tests.engineBrokerMock.generate, tests.loggingBrokerMock.logError]);
    },
  );

  it.each(["DS4_ADDON_INTERNAL", "ERR_DLOPEN_FAILED", "ENOMEM"])(
    "ShouldThrowDependencyExceptionOnOpenIfDependencyErrorOccursAndLogIt",
    async (dependencyCode) => {
      // given
      const tests = createEngineServiceTests();
      prepareOpen(tests);
      const dependencyError = createErrorWithCode(dependencyCode);

      const failedEngineDependencyException = new FailedEngineDependencyException(
        "Failed engine dependency error occurred, contact support.",
        dependencyError,
      );

      const expectedEngineDependencyException = new EngineDependencyException(
        "Engine dependency error occurred, contact support.",
        failedEngineDependencyException,
      );

      tests.engineBrokerMock.openEngine.mockRejectedValue(dependencyError);

      // when
      const openTask = tests.engineService.openEngine(createRandomEngineOpen());

      // then
      const actualError = await openTask.catch((error: unknown) => error);
      expectSameExceptionAs(actualError, expectedEngineDependencyException);
      expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
      verifyNoOtherCalls(tests, [...openCalls(tests), tests.loggingBrokerMock.logError]);
    },
  );

  it("ShouldThrowServiceExceptionOnOpenIfServiceErrorOccursAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    prepareOpen(tests);
    const serviceError = new Error(createRandomString());

    const failedEngineServiceException = new FailedEngineServiceException(
      "Failed engine service error occurred, contact support.",
      serviceError,
    );

    const expectedEngineServiceException = new EngineServiceException(
      "Engine service error occurred, contact support.",
      failedEngineServiceException,
    );

    tests.engineBrokerMock.openEngine.mockRejectedValue(serviceError);

    // when
    const openTask = tests.engineService.openEngine(createRandomEngineOpen());

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedEngineServiceException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedEngineServiceException);
    verifyNoOtherCalls(tests, [...openCalls(tests), tests.loggingBrokerMock.logError]);
  });

  it("ShouldThrowServiceExceptionOnGenerateIfServiceErrorOccursAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const serviceError = new Error(createRandomString());

    const failedEngineServiceException = new FailedEngineServiceException(
      "Failed engine service error occurred, contact support.",
      serviceError,
    );

    const expectedEngineServiceException = new EngineServiceException(
      "Engine service error occurred, contact support.",
      failedEngineServiceException,
    );

    tests.engineBrokerMock.generate.mockRejectedValue(serviceError);

    // when
    const generateTask = tests.engineService.generate(createSessionHandle(), createRandomGenerationRequest(), createRandomNumber(), () => {}, () => {});

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedEngineServiceException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.generate, tests.loggingBrokerMock.logError]);
  });
});
