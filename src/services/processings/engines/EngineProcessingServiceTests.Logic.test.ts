import { describe, expect, it } from "vitest";

import type { GenerationPiece } from "../../../models/processings/engines/GenerationPiece.js";
import type { ModelReady } from "../../../models/processings/engines/ModelReady.js";
import {
  bytesOf,
  createEngineHandle,
  createEngineProcessingServiceTests,
  createRandomEngineDescription,
  createRandomEngineOpen,
  createRandomGenerationRequest,
  createRandomNumber,
  createRandomOutcome,
  createRandomString,
  createSession,
  createSessionHandle,
  openModel,
  setGeneration,
  verifyNoOtherCalls,
} from "./EngineProcessingServiceTests.js";

describe("EngineProcessingService logic", () => {
  it("ShouldOpenEngineModel", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const randomEngineOpen = createRandomEngineOpen();
    const inputEngineOpen = structuredClone(randomEngineOpen);
    const engine = createEngineHandle();
    const description = createRandomEngineDescription();
    const expectedModelReady: ModelReady = { description, contextSize: inputEngineOpen.contextSize };

    tests.engineServiceMock.openEngine.mockResolvedValue(engine);
    tests.engineServiceMock.retrieveEngineDescription.mockResolvedValue(description);

    // when
    const actualModelReady = await tests.engineProcessingService.openEngineModel(inputEngineOpen);

    // then
    expect(actualModelReady).toEqual(expectedModelReady);
    expect(tests.engineServiceMock.openEngine).toHaveBeenCalledWith(inputEngineOpen);
    expect(tests.engineServiceMock.retrieveEngineDescription).toHaveBeenCalledWith(engine);
    expect(tests.loggingBrokerMock.logInformation).toHaveBeenCalledTimes(1);
    verifyNoOtherCalls(tests, [
      tests.engineServiceMock.openEngine,
      tests.engineServiceMock.retrieveEngineDescription,
      tests.loggingBrokerMock.logInformation,
    ]);
  });

  it("ShouldRetrieveModelReady", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const expectedModelReady: ModelReady = { description: opened.description, contextSize: opened.contextSize };

    // when
    const actualModelReady = await tests.engineProcessingService.retrieveModelReady();

    // then
    expect(actualModelReady).toEqual(expectedModelReady);
    verifyNoOtherCalls(tests, []);
  });

  it("ShouldCloseEngineModelWithItsSessions", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const first = await createSession(tests);
    const second = await createSession(tests);
    tests.engineServiceMock.freeSession.mockResolvedValue();
    tests.engineServiceMock.closeEngine.mockResolvedValue();

    // when
    await tests.engineProcessingService.closeEngineModel();

    // then
    expect(tests.engineServiceMock.freeSession).toHaveBeenCalledTimes(2);
    expect(tests.engineServiceMock.freeSession).toHaveBeenCalledWith(first.handle);
    expect(tests.engineServiceMock.freeSession).toHaveBeenCalledWith(second.handle);
    expect(tests.engineServiceMock.closeEngine).toHaveBeenCalledWith(opened.engine);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.freeSession, tests.engineServiceMock.closeEngine]);
  });

  it("ShouldCloseEngineModelWhenNoneIsOpen", async () => {
    // given
    const tests = createEngineProcessingServiceTests();

    // when
    await tests.engineProcessingService.closeEngineModel();

    // then
    verifyNoOtherCalls(tests, []);
  });

  it("ShouldCreateEngineSession", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const inputContextSize = createRandomNumber(1, opened.contextSize);
    const handle = createSessionHandle();
    tests.engineServiceMock.createSession.mockResolvedValue(handle);

    // when
    const actualSession = await tests.engineProcessingService.createEngineSession(inputContextSize);

    // then
    expect(actualSession).toEqual({ id: "session-1", contextSize: inputContextSize });
    expect(tests.engineServiceMock.createSession).toHaveBeenCalledWith(opened.engine, inputContextSize);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.createSession]);
  });

  it("ShouldCreateEngineSessionWithTheModelsContext", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    tests.engineServiceMock.createSession.mockResolvedValue(createSessionHandle());

    // when
    const actualSession = await tests.engineProcessingService.createEngineSession();

    // then
    expect(actualSession.contextSize).toBe(opened.contextSize);
    expect(tests.engineServiceMock.createSession).toHaveBeenCalledWith(opened.engine, opened.contextSize);
  });

  it("ShouldFreeEngineSession", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    tests.engineServiceMock.freeSession.mockResolvedValue();

    // when
    await tests.engineProcessingService.freeEngineSession(created.session);

    // then
    expect(tests.engineServiceMock.freeSession).toHaveBeenCalledWith(created.handle);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.freeSession]);
  });

  it("ShouldRenderChatPrompt", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const created = await createSession(tests);
    const inputChatPrompt = { messages: [{ role: "user" as const, content: createRandomString() }], system: createRandomString(), thinkMode: "high" as const };
    const expectedTokenIds = [createRandomNumber(), createRandomNumber()];
    tests.engineServiceMock.renderChat.mockResolvedValue(expectedTokenIds);

    // when
    const actualTokenIds = await tests.engineProcessingService.renderChatPrompt(created.session, inputChatPrompt);

    // then
    expect(actualTokenIds).toEqual(expectedTokenIds);
    expect(tests.engineServiceMock.renderChat).toHaveBeenCalledWith(opened.engine, {
      messages: inputChatPrompt.messages,
      system: inputChatPrompt.system,
      thinkMode: "high",
      contextSize: created.session.contextSize,
    });
    verifyNoOtherCalls(tests, [tests.engineServiceMock.renderChat]);
  });

  it("ShouldGenerateAnswerPieces", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const inputGenerationRequest = createRandomGenerationRequest();
    const expectedOutcome = createRandomOutcome();
    setGeneration(tests, [{ id: 11, bytes: bytesOf("Hel") }, { id: 12, bytes: bytesOf("lo") }], expectedOutcome);

    const expectedPieces: GenerationPiece[] = [
      { tokenId: 11, text: "Hel", segment: "answer" },
      { tokenId: 12, text: "lo", segment: "answer" },
    ];

    // when
    const actualResult = await tests.engineProcessingService.generateAll(created.session, inputGenerationRequest);

    // then
    expect(actualResult).toEqual({ pieces: expectedPieces, thought: "", answer: "Hello", outcome: expectedOutcome });
    expect(tests.engineServiceMock.generate).toHaveBeenCalledTimes(1);
    expect(tests.engineServiceMock.generate.mock.calls[0]?.[0]).toBe(created.handle);
    expect(tests.engineServiceMock.generate.mock.calls[0]?.[1]).toEqual(inputGenerationRequest);
    expect(tests.engineServiceMock.generate.mock.calls[0]?.[2]).toBe(created.session.contextSize);
    verifyNoOtherCalls(tests, [
      tests.engineServiceMock.generate,
      tests.engineServiceMock.retrieveIsThinkingControlToken,
      tests.engineServiceMock.retrieveTokenBytes,
    ]);
  });

  it("ShouldGenerateThoughtThenAnswerWhenThinking", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests, "deepseek-v4");
    const created = await createSession(tests);
    const inputGenerationRequest = { ...createRandomGenerationRequest(), thinkMode: "high" as const };
    const expectedOutcome = createRandomOutcome();

    setGeneration(
      tests,
      [{ id: 1, bytes: bytesOf("hmm") }, { id: 2, control: true }, { id: 3, bytes: bytesOf("Yes") }],
      expectedOutcome,
    );

    // when
    const actualResult = await tests.engineProcessingService.generateAll(created.session, inputGenerationRequest);

    // then
    expect(actualResult.thought).toBe("hmm");
    expect(actualResult.answer).toBe("Yes");
    expect(actualResult.pieces).toEqual([
      { tokenId: 1, text: "hmm", segment: "thought" },
      { tokenId: 2, text: "", segment: "answer" },
      { tokenId: 3, text: "Yes", segment: "answer" },
    ]);
  });

  it("ShouldGenerateAnswerOnlyWhenMistralThinks", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests, "mistral-5");
    const created = await createSession(tests);
    const inputGenerationRequest = { ...createRandomGenerationRequest(), thinkMode: "high" as const };
    setGeneration(tests, [{ id: 1, bytes: bytesOf("Oui") }], createRandomOutcome());

    // when
    const actualResult = await tests.engineProcessingService.generateAll(created.session, inputGenerationRequest);

    // then
    expect(actualResult.pieces).toEqual([{ tokenId: 1, text: "Oui", segment: "answer" }]);
  });

  it("ShouldDecodeMultiByteCharactersAcrossTokens", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const euro = bytesOf("€");
    setGeneration(tests, [{ id: 1, bytes: euro.slice(0, 1) }, { id: 2, bytes: euro.slice(1) }], createRandomOutcome());

    // when
    const actualResult = await tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest());

    // then
    expect(actualResult.answer).toBe("€");
    expect(actualResult.pieces.map((piece) => piece.text)).toEqual(["", "€"]);
  });

  it("ShouldReportProgressWhileGenerating", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const expectedProgress = { event: "prefill", current: 3, total: 9 };
    tests.engineServiceMock.generate.mockImplementation(async (_session, _request, _contextSize, _onToken, onProgress) => {
      onProgress(expectedProgress);
      return createRandomOutcome();
    });
    const received: unknown[] = [];

    // when
    await tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest(), { onProgress: (progress) => received.push(progress) });

    // then
    expect(received).toEqual([expectedProgress]);
  });

  it("ShouldCancelGenerationIfSignalIsAborted", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const abortController = new AbortController();
    let endGeneration: (() => void) | undefined;
    tests.engineServiceMock.cancelGeneration.mockImplementation(async () => endGeneration?.());
    tests.engineServiceMock.generate.mockImplementation(
      (_session, _request, _contextSize, onToken) =>
        new Promise((resolve) => {
          onToken(5);
          endGeneration = () => resolve({ ...createRandomOutcome(), finishReason: "cancelled" });
        }),
    );
    tests.engineServiceMock.retrieveIsThinkingControlToken.mockResolvedValue(false);
    tests.engineServiceMock.retrieveTokenBytes.mockResolvedValue(bytesOf("a"));
    const generation = tests.engineProcessingService.generate(created.session, createRandomGenerationRequest(), { signal: abortController.signal });

    // when
    const first = await generation.next();
    abortController.abort();
    const last = await generation.next();

    // then
    expect(first).toEqual({ done: false, value: { tokenId: 5, text: "a", segment: "answer" } });
    expect(last.done).toBe(true);
    expect((last.value as { finishReason: string }).finishReason).toBe("cancelled");
    expect(tests.engineServiceMock.cancelGeneration).toHaveBeenCalledWith(created.handle);
  });

  it("ShouldCancelGenerationIfCallerLeavesEarly", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    let endGeneration: (() => void) | undefined;
    tests.engineServiceMock.cancelGeneration.mockImplementation(async () => endGeneration?.());
    tests.engineServiceMock.generate.mockImplementation(
      (_session, _request, _contextSize, onToken) =>
        new Promise((resolve) => {
          onToken(5);
          endGeneration = () => resolve({ ...createRandomOutcome(), finishReason: "cancelled" });
        }),
    );
    tests.engineServiceMock.retrieveIsThinkingControlToken.mockResolvedValue(false);
    tests.engineServiceMock.retrieveTokenBytes.mockResolvedValue(bytesOf("a"));
    const generation = tests.engineProcessingService.generate(created.session, createRandomGenerationRequest());

    // when
    await generation.next();
    await generation.return(undefined as never);

    // then
    expect(tests.engineServiceMock.cancelGeneration).toHaveBeenCalledWith(created.handle);
  });

  it("ShouldRunGenerationsOneAtATime", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    await openModel(tests);
    const created = await createSession(tests);
    const order: string[] = [];
    let endFirst: (() => void) | undefined;
    tests.engineServiceMock.generate
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            order.push("first started");
            endFirst = () => resolve(createRandomOutcome());
          }),
      )
      .mockImplementationOnce(async () => {
        order.push("second started");
        return createRandomOutcome();
      });
    const first = tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest());
    const second = tests.engineProcessingService.generateAll(created.session, createRandomGenerationRequest());

    // when
    await new Promise((resolve) => setTimeout(resolve, 10));
    order.push("first ending");
    endFirst?.();
    await Promise.all([first, second]);

    // then
    expect(order).toEqual(["first started", "first ending", "second started"]);
  });

  it("ShouldTokenizeText", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const inputText = createRandomString();
    const expectedTokenIds = [createRandomNumber()];
    tests.engineServiceMock.tokenizeText.mockResolvedValue(expectedTokenIds);

    // when
    const actualTokenIds = await tests.engineProcessingService.tokenizeText(inputText);

    // then
    expect(actualTokenIds).toEqual(expectedTokenIds);
    expect(tests.engineServiceMock.tokenizeText).toHaveBeenCalledWith(opened.engine, inputText);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.tokenizeText]);
  });

  it("ShouldRetrieveTokenText", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const inputTokenId = createRandomNumber();
    tests.engineServiceMock.retrieveTokenBytes.mockResolvedValue(bytesOf("héllo"));

    // when
    const actualText = await tests.engineProcessingService.retrieveTokenText(inputTokenId);

    // then
    expect(actualText).toBe("héllo");
    expect(tests.engineServiceMock.retrieveTokenBytes).toHaveBeenCalledWith(opened.engine, inputTokenId);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.retrieveTokenBytes]);
  });

  it("ShouldRetrieveDefaultSampling", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const created = await createSession(tests);
    const expectedSampling = { temperature: 0.7, topP: 0.8, topK: 20, minP: 0, presencePenalty: 1.5 };
    tests.engineServiceMock.retrieveDefaultSampling.mockResolvedValue(expectedSampling);

    // when
    const actualSampling = await tests.engineProcessingService.retrieveDefaultSampling(created.session, "none");

    // then
    expect(actualSampling).toEqual(expectedSampling);
    expect(tests.engineServiceMock.retrieveDefaultSampling).toHaveBeenCalledWith(opened.engine, "none", created.session.contextSize);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.retrieveDefaultSampling]);
  });

  it("ShouldRetrieveContextMemoryEstimate", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    const opened = await openModel(tests);
    const inputContextSize = createRandomNumber();
    const expectedEstimate = { contextSize: inputContextSize, totalBytes: 1, rawBytes: 1, compressedBytes: 1, scratchBytes: 1, prefillCap: 1 };
    tests.engineServiceMock.retrieveContextMemoryEstimate.mockResolvedValue(expectedEstimate);

    // when
    const actualEstimate = await tests.engineProcessingService.retrieveContextMemoryEstimate(inputContextSize);

    // then
    expect(actualEstimate).toEqual(expectedEstimate);
    expect(tests.engineServiceMock.retrieveContextMemoryEstimate).toHaveBeenCalledWith(opened.engine, inputContextSize);
    verifyNoOtherCalls(tests, [tests.engineServiceMock.retrieveContextMemoryEstimate]);
  });

  it("ShouldRetrieveBackend", async () => {
    // given
    const tests = createEngineProcessingServiceTests();
    tests.engineServiceMock.retrieveBackend.mockResolvedValue("cuda");

    // when
    const actualBackend = await tests.engineProcessingService.retrieveBackend();

    // then
    expect(actualBackend).toBe("cuda");
    verifyNoOtherCalls(tests, [tests.engineServiceMock.retrieveBackend]);
  });
});
