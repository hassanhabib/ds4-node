import { describe, expect, it } from "vitest";

import type { EngineHandle, SessionHandle } from "../../../models/brokers/addons/Ds4Addon.js";
import type { ChatRender } from "../../../models/foundations/engines/ChatRender.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import { EngineValidationException } from "../../../models/foundations/engines/exceptions/EngineValidationException.js";
import { InvalidChatRenderException } from "../../../models/foundations/engines/exceptions/InvalidChatRenderException.js";
import { InvalidContextSizeException } from "../../../models/foundations/engines/exceptions/InvalidContextSizeException.js";
import { InvalidEngineHandleException } from "../../../models/foundations/engines/exceptions/InvalidEngineHandleException.js";
import { InvalidEngineOpenException } from "../../../models/foundations/engines/exceptions/InvalidEngineOpenException.js";
import { InvalidGenerationRequestException } from "../../../models/foundations/engines/exceptions/InvalidGenerationRequestException.js";
import { InvalidSessionHandleException } from "../../../models/foundations/engines/exceptions/InvalidSessionHandleException.js";
import { InvalidTokenIdException } from "../../../models/foundations/engines/exceptions/InvalidTokenIdException.js";
import { NullChatRenderException } from "../../../models/foundations/engines/exceptions/NullChatRenderException.js";
import { NullEngineOpenException } from "../../../models/foundations/engines/exceptions/NullEngineOpenException.js";
import { NullGenerationRequestException } from "../../../models/foundations/engines/exceptions/NullGenerationRequestException.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import {
  createEngineHandle,
  createEngineServiceTests,
  createRandomChatRender,
  createRandomGenerationRequest,
  createRandomNumber,
  createSessionHandle,
  expectSameExceptionAs,
  verifyNoOtherCalls,
  type EngineServiceTests,
} from "./EngineServiceTests.js";

function expectValidationException(tests: EngineServiceTests, actualError: unknown, innerError: Error): void {
  const expectedEngineValidationException = new EngineValidationException(
    "Engine validation error occurred, fix the errors and try again.",
    innerError,
  );

  expectSameExceptionAs(actualError, expectedEngineValidationException);
  expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
  expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedEngineValidationException);
  verifyNoOtherCalls(tests, [tests.loggingBrokerMock.logError]);
}

describe("EngineService validations", () => {
  it("ShouldThrowValidationExceptionOnOpenIfEngineOpenIsNullAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const nullEngineOpen = null as unknown as EngineOpen;
    const nullEngineOpenException = new NullEngineOpenException("Engine open is null.");

    // when
    const openTask = tests.engineService.openEngine(nullEngineOpen);

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullEngineOpenException);
  });

  it.each(["", " ", "   "])("ShouldThrowValidationExceptionOnOpenIfEngineOpenIsInvalidAndLogIt", async (invalidText) => {
    // given
    const tests = createEngineServiceTests();

    const invalidEngineOpen = {
      modelPath: invalidText,
      contextSize: 0,
      backend: "vulkan",
      threads: 0,
      mtpPath: invalidText,
      visionPath: invalidText,
      expertProfilePath: invalidText,
      prefillChunk: -1,
      mtpDraftTokens: 17,
      mtpMargin: -1,
      powerPercent: 101,
      sessionCountHint: 0,
      ssdStreamingCacheBytes: 0,
      ssdStreamingCacheExperts: 0,
    } as unknown as EngineOpen;

    const invalidEngineOpenException = new InvalidEngineOpenException("Invalid engine open. Please correct the errors and try again.");
    invalidEngineOpenException.upsertDataList("ModelPath", "Text is required");
    invalidEngineOpenException.upsertDataList("ContextSize", "Value must be a whole number from 1 to 2147483647");
    invalidEngineOpenException.upsertDataList("Backend", "Value must be auto, metal, cuda, rocm or cpu");
    invalidEngineOpenException.upsertDataList("Threads", "Value must be a whole number from 1 to 4096");
    invalidEngineOpenException.upsertDataList("MtpPath", "Text is required when given");
    invalidEngineOpenException.upsertDataList("VisionPath", "Text is required when given");
    invalidEngineOpenException.upsertDataList("ExpertProfilePath", "Text is required when given");
    invalidEngineOpenException.upsertDataList("PrefillChunk", "Value must be a whole number from 1 to 2147483647");
    invalidEngineOpenException.upsertDataList("MtpDraftTokens", "Value must be a whole number from 1 to 16");
    invalidEngineOpenException.upsertDataList("MtpMargin", "Value is out of range");
    invalidEngineOpenException.upsertDataList("PowerPercent", "Value must be a whole number from 1 to 100");
    invalidEngineOpenException.upsertDataList("SessionCountHint", "Value must be a whole number from 1 to 2147483647");
    invalidEngineOpenException.upsertDataList("SsdStreamingCacheBytes", "Value is out of range");
    invalidEngineOpenException.upsertDataList("SsdStreamingCacheExperts", "Value must be a whole number from 1 to 2147483647");

    // when
    const openTask = tests.engineService.openEngine(invalidEngineOpen);

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidEngineOpenException);
  });

  it("ShouldThrowValidationExceptionIfEngineHandleIsNullAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const nullEngine = null as unknown as EngineHandle;
    const invalidEngineHandleException = new InvalidEngineHandleException("Engine handle is null. Open an engine and try again.");

    // when
    const closeTask = tests.engineService.closeEngine(nullEngine);

    // then
    const actualError = await closeTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidEngineHandleException);
  });

  it("ShouldThrowValidationExceptionIfSessionHandleIsNullAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const nullSession = null as unknown as SessionHandle;
    const invalidSessionHandleException = new InvalidSessionHandleException("Session handle is null. Create a session and try again.");

    // when
    const freeTask = tests.engineService.freeSession(nullSession);

    // then
    const actualError = await freeTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidSessionHandleException);
  });

  it.each([0, -1, 1.5, Number.NaN])("ShouldThrowValidationExceptionOnCreateSessionIfContextSizeIsInvalidAndLogIt", async (invalidContextSize) => {
    // given
    const tests = createEngineServiceTests();
    const invalidContextSizeException = new InvalidContextSizeException("Invalid context size. Please correct the errors and try again.");
    invalidContextSizeException.upsertDataList("ContextSize", "Value must be a whole number from 1 to 2147483647");

    // when
    const createTask = tests.engineService.createSession(createEngineHandle(), invalidContextSize);

    // then
    const actualError = await createTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidContextSizeException);
  });

  it.each([-1, 1.5, Number.NaN])("ShouldThrowValidationExceptionOnRetrieveTokenBytesIfTokenIdIsInvalidAndLogIt", async (invalidTokenId) => {
    // given
    const tests = createEngineServiceTests();
    const invalidTokenIdException = new InvalidTokenIdException("Invalid token id. Please correct the errors and try again.");
    invalidTokenIdException.upsertDataList("TokenId", "Value must be a whole number from 0 to 2147483647");

    // when
    const retrieveTask = tests.engineService.retrieveTokenBytes(createEngineHandle(), invalidTokenId);

    // then
    const actualError = await retrieveTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidTokenIdException);
  });

  it("ShouldThrowValidationExceptionOnRenderChatIfChatRenderIsNullAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const nullChatRender = null as unknown as ChatRender;
    const nullChatRenderException = new NullChatRenderException("Chat render is null.");

    // when
    const renderTask = tests.engineService.renderChat(createEngineHandle(), nullChatRender);

    // then
    const actualError = await renderTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullChatRenderException);
  });

  it("ShouldThrowValidationExceptionOnRenderChatIfChatRenderIsInvalidAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();

    const invalidChatRender = {
      messages: [{ role: "narrator", content: 42 }],
      contextSize: 0,
      system: " ",
      thinkMode: "deep",
      assistantPrefix: "yes",
    } as unknown as ChatRender;

    const invalidChatRenderException = new InvalidChatRenderException("Invalid chat render. Please correct the errors and try again.");
    invalidChatRenderException.upsertDataList("Messages", "At least one message is required, each with a role of system, user, assistant or tool and text content");
    invalidChatRenderException.upsertDataList("ContextSize", "Value must be a whole number from 1 to 2147483647");
    invalidChatRenderException.upsertDataList("System", "Text is required when given");
    invalidChatRenderException.upsertDataList("ThinkMode", "Value must be none, low, medium, high, max or a whole number from 0 to 100");
    invalidChatRenderException.upsertDataList("AssistantPrefix", "Value must be true or false");

    // when
    const renderTask = tests.engineService.renderChat(createEngineHandle(), invalidChatRender);

    // then
    const actualError = await renderTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidChatRenderException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfGenerationRequestIsNullAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const nullGenerationRequest = null as unknown as GenerationRequest;
    const nullGenerationRequestException = new NullGenerationRequestException("Generation request is null.");

    // when
    const generateTask = tests.engineService.generate(createSessionHandle(), nullGenerationRequest, createRandomNumber(), () => {}, () => {});

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullGenerationRequestException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfGenerationRequestIsInvalidAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();

    const invalidGenerationRequest = {
      promptTokenIds: [],
      maxNewTokens: 0,
      thinkMode: 101,
      sampling: { temperature: -1, topP: 0, topK: -1, minP: 2, presencePenalty: -1, seed: 0 },
    } as unknown as GenerationRequest;

    const invalidGenerationRequestException = new InvalidGenerationRequestException(
      "Invalid generation request. Please correct the errors and try again.",
    );

    invalidGenerationRequestException.upsertDataList("PromptTokenIds", "At least one token id is required, each a whole number of 0 or more");
    invalidGenerationRequestException.upsertDataList("MaxNewTokens", "Value must be a whole number from 1 to 2147483647");
    invalidGenerationRequestException.upsertDataList("ThinkMode", "Value must be none, low, medium, high, max or a whole number from 0 to 100");
    invalidGenerationRequestException.upsertDataList("Temperature", "Value is out of range");
    invalidGenerationRequestException.upsertDataList("TopP", "Value is out of range");
    invalidGenerationRequestException.upsertDataList("TopK", "Value must be a whole number from 0 to 2147483647");
    invalidGenerationRequestException.upsertDataList("MinP", "Value is out of range");
    invalidGenerationRequestException.upsertDataList("PresencePenalty", "Value is out of range");
    invalidGenerationRequestException.upsertDataList("Seed", "Value must be a whole number from 1 to 9007199254740991");

    // when
    const generateTask = tests.engineService.generate(createSessionHandle(), invalidGenerationRequest, createRandomNumber(), () => {}, () => {});

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidGenerationRequestException);
  });

  it("ShouldThrowValidationExceptionOnGenerateIfContextSizeIsInvalidAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const invalidContextSizeException = new InvalidContextSizeException("Invalid context size. Please correct the errors and try again.");
    invalidContextSizeException.upsertDataList("ContextSize", "Value must be a whole number from 1 to 2147483647");

    // when
    const generateTask = tests.engineService.generate(createSessionHandle(), createRandomGenerationRequest(), 0, () => {}, () => {});

    // then
    const actualError = await generateTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, invalidContextSizeException);
  });

  it("ShouldRenderChatWithoutSystemOrThinkMode", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputChatRender = { messages: createRandomChatRender().messages, contextSize: createRandomNumber(1024, 262_144) };
    tests.engineBrokerMock.renderChat.mockResolvedValue(Int32Array.from([7]));

    // when
    const actualTokenIds = await tests.engineService.renderChat(createEngineHandle(), inputChatRender);

    // then
    expect(actualTokenIds).toEqual([7]);
    expect(tests.engineBrokerMock.renderChat).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ thinkMode: "none", system: undefined, assistantPrefix: true }),
    );
  });
});
