import { describe, expect, it } from "vitest";

import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import type { ChatPrompt } from "../../../models/processings/engines/ChatPrompt.js";
import type { EngineSession } from "../../../models/processings/engines/EngineSession.js";
import { AlreadyOpenModelProcessingException } from "../../../models/processings/engines/exceptions/AlreadyOpenModelProcessingException.js";
import { EngineProcessingValidationException } from "../../../models/processings/engines/exceptions/EngineProcessingValidationException.js";
import { InvalidChatPromptProcessingException } from "../../../models/processings/engines/exceptions/InvalidChatPromptProcessingException.js";
import { InvalidContextSizeProcessingException } from "../../../models/processings/engines/exceptions/InvalidContextSizeProcessingException.js";
import { InvalidGenerationOptionsProcessingException } from "../../../models/processings/engines/exceptions/InvalidGenerationOptionsProcessingException.js";
import { InvalidGenerationRequestProcessingException } from "../../../models/processings/engines/exceptions/InvalidGenerationRequestProcessingException.js";
import { NotOpenModelProcessingException } from "../../../models/processings/engines/exceptions/NotOpenModelProcessingException.js";
import { NullChatPromptProcessingException } from "../../../models/processings/engines/exceptions/NullChatPromptProcessingException.js";
import { NullEngineOpenProcessingException } from "../../../models/processings/engines/exceptions/NullEngineOpenProcessingException.js";
import { NullGenerationRequestProcessingException } from "../../../models/processings/engines/exceptions/NullGenerationRequestProcessingException.js";
import { UnknownSessionProcessingException } from "../../../models/processings/engines/exceptions/UnknownSessionProcessingException.js";
import type { GenerationOptions } from "../../../models/processings/engines/GenerationOptions.js";
import {
  createEngineProcessingServiceTests,
  createRandomEngineOpen,
  createRandomGenerationRequest,
  createRandomNumber,
  createRandomString,
  createSession,
  expectSameExceptionAs,
  openModel,
  verifyNoOtherCalls,
  type EngineProcessingServiceTests,
} from "./EngineProcessingServiceTests.js";

function expectValidationException(tests: EngineProcessingServiceTests, actualError: unknown, innerError: Error): void {
  const expectedException = new EngineProcessingValidationException(
    "Engine processing validation error occurred, fix the errors and try again.",
    innerError,
  );

  expectSameExceptionAs(actualError, expectedException);
  expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
  expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedException);
  verifyNoOtherCalls(tests, [tests.loggingBrokerMock.logError]);
}

describe("EngineProcessingService validations", () => {
  it("ShouldThrowValidationExceptionOnOpenIfEngineOpenIsNullAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const nullEngineOpen = null as unknown as EngineOpen;
    const nullEngineOpenProcessingException = new NullEngineOpenProcessingException("Engine open is null.");

    // when
    const openTask = tests.engineProcessingService.openEngineModel(nullEngineOpen);

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullEngineOpenProcessingException);
  });

  it("ShouldThrowValidationExceptionOnOpenIfModelIsAlreadyOpenAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);

    const alreadyOpenModelProcessingException = new AlreadyOpenModelProcessingException(
      "A model is already open in this process. Close it before opening another.",
    );

    // when
    const openTask = tests.engineProcessingService.openEngineModel(createRandomEngineOpen());

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, alreadyOpenModelProcessingException);
  });

  it("ShouldThrowValidationExceptionOnCreateSessionIfNoModelIsOpenAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const notOpenModelProcessingException = new NotOpenModelProcessingException("No model is open. Open one and try again.");

    // when
    const createTask = tests.engineProcessingService.createEngineSession();

    // then
    const actualError = await createTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, notOpenModelProcessingException);
  });

  it("ShouldThrowValidationExceptionOnCreateSessionIfContextSizeExceedsTheModelsAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);

    const invalidContextSizeProcessingException = new InvalidContextSizeProcessingException(
      "Invalid context size. Please correct the errors and try again.",
    );

    invalidContextSizeProcessingException.upsertDataList("ContextSize", `Value must be a whole number from 1 to ${opened.contextSize}`);

    // when
    const createTask = tests.engineProcessingService.createEngineSession(opened.contextSize + 1);

    // then
    const actualError = await createTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidContextSizeProcessingException);
  });

  it("ShouldThrowValidationExceptionOnFreeSessionIfSessionIsUnknownAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const unknownSession: EngineSession = { id: createRandomString(), contextSize: createRandomNumber() };

    const unknownSessionProcessingException = new UnknownSessionProcessingException(
      "The session is not one of this model's, or it was freed. Create a session and try again.",
    );

    // when
    const freeTask = tests.engineProcessingService.freeEngineSession(unknownSession);

    // then
    const actualError = await freeTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, unknownSessionProcessingException);
  });

  it("ShouldThrowValidationExceptionOnRenderIfChatPromptIsNullAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const nullChatPrompt = null as unknown as ChatPrompt;
    const nullChatPromptProcessingException = new NullChatPromptProcessingException("Chat prompt is null.");

    // when
    const renderTask = tests.engineProcessingService.renderChatPrompt(created.session, nullChatPrompt);

    // then
    const actualError = await renderTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullChatPromptProcessingException);
  });

  it("ShouldThrowValidationExceptionOnRenderIfChatPromptIsInvalidAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const invalidChatPrompt = { messages: [], system: " ", thinkMode: "lots" } as unknown as ChatPrompt;

    const invalidChatPromptProcessingException = new InvalidChatPromptProcessingException(
      "Invalid chat prompt. Please correct the errors and try again.",
    );

    invalidChatPromptProcessingException.upsertDataList("Messages", "At least one message is required, each with a role of system, user, assistant or tool and text content");
    invalidChatPromptProcessingException.upsertDataList("System", "Text is required when given");
    invalidChatPromptProcessingException.upsertDataList("ThinkMode", "Value must be none, low, medium, high, max or a whole number from 0 to 100");

    // when
    const renderTask = tests.engineProcessingService.renderChatPrompt(created.session, invalidChatPrompt);

    // then
    const actualError = await renderTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidChatPromptProcessingException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfGenerationRequestIsNullAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const nullGenerationRequest = null as unknown as GenerationRequest;
    const nullGenerationRequestProcessingException = new NullGenerationRequestProcessingException("Generation request is null.");

    // when
    const generateTask = tests.engineProcessingService.generateAll(created.session, nullGenerationRequest);

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullGenerationRequestProcessingException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfPromptFillsTheSessionAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests, 8);
    const fullGenerationRequest = createRandomGenerationRequest(8);

    const invalidGenerationRequestProcessingException = new InvalidGenerationRequestProcessingException(
      "Invalid generation request. Please correct the errors and try again.",
    );

    invalidGenerationRequestProcessingException.upsertDataList("PromptTokenIds", "The prompt must hold from 1 to 7 tokens for this session");

    // when
    const generateTask = tests.engineProcessingService.generateAll(created.session, fullGenerationRequest);

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidGenerationRequestProcessingException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfOptionsAreInvalidAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const invalidOptions = { signal: "soon", onProgress: 42 } as unknown as GenerationOptions;

    const invalidGenerationOptionsProcessingException = new InvalidGenerationOptionsProcessingException(
      "Invalid generation options. Please correct the errors and try again.",
    );

    invalidGenerationOptionsProcessingException.upsertDataList("Signal", "Value must be an AbortSignal");
    invalidGenerationOptionsProcessingException.upsertDataList("OnProgress", "Value must be a function");

    // when
    const generateTask = tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest(), invalidOptions);

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidGenerationOptionsProcessingException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfSessionIsUnknownAndLogIt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const unknownSession: EngineSession = { id: createRandomString(), contextSize: createRandomNumber() };

    const unknownSessionProcessingException = new UnknownSessionProcessingException(
      "The session is not one of this model's, or it was freed. Create a session and try again.",
    );

    // when
    const generateTask = tests.engineProcessingService.generateAll(unknownSession, createRandomGenerationRequest());

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, unknownSessionProcessingException);
  });
});
