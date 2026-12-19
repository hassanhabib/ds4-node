import { describe, expect, it } from "vitest";

import { METAL_SHADER_SOURCES } from "../../../models/foundations/addons/MetalShaderSources.js";
import type { ContextMemoryEstimate } from "../../../models/foundations/engines/ContextMemoryEstimate.js";
import type { EngineDescription } from "../../../models/foundations/engines/EngineDescription.js";
import type { GenerationOutcome } from "../../../models/foundations/engines/GenerationOutcome.js";
import type { GenerationProgress } from "../../../models/foundations/engines/GenerationProgress.js";
import {
  createEngineHandle,
  createEngineServiceTests,
  createRandomChatRender,
  createRandomEngineDescription,
  createRandomEngineOpen,
  createRandomGenerationRequest,
  createRandomNativeOutcome,
  createRandomNumber,
  createRandomString,
  createRandomTokenIds,
  createSessionHandle,
  verifyNoOtherCalls,
} from "./EngineServiceTests.js";

describe("EngineService logic", () => {
  it("ShouldOpenEngine", async () => {
    // given
    const tests = createEngineServiceTests();
    const randomEngineOpen = createRandomEngineOpen();
    const inputEngineOpen = structuredClone(randomEngineOpen);
    const temporaryDirectory = `/${createRandomString()}`;
    const processId = createRandomNumber();
    const expectedEngine = createEngineHandle();

    const expectedNativeOptions = {
      modelPath: inputEngineOpen.modelPath,
      backend: "auto",
      contextSize: inputEngineOpen.contextSize,
      threads: inputEngineOpen.threads,
      powerPercent: inputEngineOpen.powerPercent,
      ssdStreaming: true,
    };

    tests.environmentBrokerMock.selectTemporaryDirectory.mockResolvedValue(temporaryDirectory);
    tests.environmentBrokerMock.selectProcessId.mockResolvedValue(processId);
    tests.environmentBrokerMock.updateVariable.mockResolvedValue();
    tests.engineBrokerMock.openEngine.mockResolvedValue(expectedEngine);

    // when
    const actualEngine = await tests.engineService.openEngine(inputEngineOpen);

    // then
    expect(actualEngine).toBe(expectedEngine);
    expect(tests.environmentBrokerMock.updateVariable).toHaveBeenCalledTimes(1);
    expect(tests.environmentBrokerMock.updateVariable).toHaveBeenCalledWith("DS4_LOCK_FILE", `${temporaryDirectory}/ds4-node-${processId}.lock`);
    expect(tests.engineBrokerMock.openEngine).toHaveBeenCalledTimes(1);
    expect(tests.engineBrokerMock.openEngine).toHaveBeenCalledWith(expect.objectContaining(expectedNativeOptions));
    verifyNoOtherCalls(tests, [
      tests.environmentBrokerMock.selectTemporaryDirectory,
      tests.environmentBrokerMock.selectProcessId,
      tests.environmentBrokerMock.updateVariable,
      tests.engineBrokerMock.openEngine,
    ]);
  });

  it("ShouldOpenEngineWithMetalShaderSources", async () => {
    // given
    const shadersPath = `/${createRandomString()}/metal`;
    const tests = createEngineServiceTests(shadersPath);
    const inputEngineOpen = createRandomEngineOpen();
    const expectedEngine = createEngineHandle();

    tests.environmentBrokerMock.selectTemporaryDirectory.mockResolvedValue("/tmp");
    tests.environmentBrokerMock.selectProcessId.mockResolvedValue(createRandomNumber());
    tests.environmentBrokerMock.updateVariable.mockResolvedValue();
    tests.engineBrokerMock.openEngine.mockResolvedValue(expectedEngine);

    // when
    const actualEngine = await tests.engineService.openEngine(inputEngineOpen);

    // then
    expect(actualEngine).toBe(expectedEngine);
    expect(tests.environmentBrokerMock.updateVariable).toHaveBeenCalledTimes(1 + METAL_SHADER_SOURCES.length);

    for (const [variable, fileName] of METAL_SHADER_SOURCES) {
      expect(tests.environmentBrokerMock.updateVariable).toHaveBeenCalledWith(variable, `${shadersPath}/${fileName}`);
    }

    expect(tests.engineBrokerMock.openEngine).toHaveBeenCalledTimes(1);
  });

  it("ShouldCloseEngine", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    tests.engineBrokerMock.closeEngine.mockResolvedValue();

    // when
    await tests.engineService.closeEngine(inputEngine);

    // then
    expect(tests.engineBrokerMock.closeEngine).toHaveBeenCalledTimes(1);
    expect(tests.engineBrokerMock.closeEngine).toHaveBeenCalledWith(inputEngine);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.closeEngine]);
  });

  it("ShouldRetrieveEngineDescription", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const nativeDescription = createRandomEngineDescription();
    const expectedDescription: EngineDescription = { ...nativeDescription, family: "qwen4-35b-a3b", backend: "cuda" };
    tests.engineBrokerMock.selectEngineDescription.mockResolvedValue(nativeDescription);

    // when
    const actualDescription = await tests.engineService.retrieveEngineDescription(inputEngine);

    // then
    expect(actualDescription).toEqual(expectedDescription);
    expect(tests.engineBrokerMock.selectEngineDescription).toHaveBeenCalledTimes(1);
    expect(tests.engineBrokerMock.selectEngineDescription).toHaveBeenCalledWith(inputEngine);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectEngineDescription]);
  });

  it("ShouldRetrieveContextMemoryEstimate", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputContextSize = createRandomNumber(1024, 262_144);

    const nativeMemory = {
      totalBytes: createRandomNumber(),
      rawBytes: createRandomNumber(),
      compressedBytes: createRandomNumber(),
      scratchBytes: createRandomNumber(),
      prefillCap: createRandomNumber(),
    };

    const expectedEstimate: ContextMemoryEstimate = { contextSize: inputContextSize, ...nativeMemory };
    tests.engineBrokerMock.selectContextMemory.mockResolvedValue(nativeMemory);

    // when
    const actualEstimate = await tests.engineService.retrieveContextMemoryEstimate(inputEngine, inputContextSize);

    // then
    expect(actualEstimate).toEqual(expectedEstimate);
    expect(tests.engineBrokerMock.selectContextMemory).toHaveBeenCalledWith(inputEngine, inputContextSize);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectContextMemory]);
  });

  it("ShouldRetrieveDefaultSampling", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputContextSize = createRandomNumber(1024, 262_144);
    const nativeSampling = { temperature: 0.7, topP: 0.8, topK: 20, minP: 0, presencePenalty: 1.5 };
    tests.engineBrokerMock.selectDefaultSampling.mockResolvedValue(nativeSampling);

    // when
    const actualSampling = await tests.engineService.retrieveDefaultSampling(inputEngine, "none", inputContextSize);

    // then
    expect(actualSampling).toEqual(nativeSampling);
    expect(tests.engineBrokerMock.selectDefaultSampling).toHaveBeenCalledWith(inputEngine, { thinkMode: "none", contextSize: inputContextSize });
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectDefaultSampling]);
  });

  it("ShouldTokenizeText", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputText = createRandomString();
    const expectedTokenIds = createRandomTokenIds();
    tests.engineBrokerMock.tokenizeText.mockResolvedValue(Int32Array.from(expectedTokenIds));

    // when
    const actualTokenIds = await tests.engineService.tokenizeText(inputEngine, inputText);

    // then
    expect(actualTokenIds).toEqual(expectedTokenIds);
    expect(tests.engineBrokerMock.tokenizeText).toHaveBeenCalledWith(inputEngine, inputText);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.tokenizeText]);
  });

  it("ShouldRenderChat", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const randomChatRender = createRandomChatRender();
    const inputChatRender = structuredClone(randomChatRender);
    const expectedTokenIds = createRandomTokenIds();

    const expectedNativeChat = {
      thinkMode: "high",
      contextSize: inputChatRender.contextSize,
      system: inputChatRender.system,
      messages: inputChatRender.messages.map((message) => ({ role: message.role, content: message.content })),
      assistantPrefix: true,
    };

    tests.engineBrokerMock.renderChat.mockResolvedValue(Int32Array.from(expectedTokenIds));

    // when
    const actualTokenIds = await tests.engineService.renderChat(inputEngine, inputChatRender);

    // then
    expect(actualTokenIds).toEqual(expectedTokenIds);
    expect(tests.engineBrokerMock.renderChat).toHaveBeenCalledWith(inputEngine, expectedNativeChat);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.renderChat]);
  });

  it("ShouldRenderChatWithReasoningLevel", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputChatRender = { ...createRandomChatRender(), thinkMode: 42, assistantPrefix: false };
    tests.engineBrokerMock.renderChat.mockResolvedValue(Int32Array.from([1]));

    // when
    await tests.engineService.renderChat(inputEngine, inputChatRender);

    // then
    expect(tests.engineBrokerMock.renderChat).toHaveBeenCalledWith(
      inputEngine,
      expect.objectContaining({ thinkMode: "42", assistantPrefix: false }),
    );
  });

  it("ShouldRetrieveTokenBytes", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputTokenId = createRandomNumber(0, 150_000);
    const expectedBytes = Uint8Array.from([0x48, 0x69]);
    tests.engineBrokerMock.selectTokenBytes.mockResolvedValue(expectedBytes);

    // when
    const actualBytes = await tests.engineService.retrieveTokenBytes(inputEngine, inputTokenId);

    // then
    expect(actualBytes).toBe(expectedBytes);
    expect(tests.engineBrokerMock.selectTokenBytes).toHaveBeenCalledWith(inputEngine, inputTokenId);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectTokenBytes]);
  });

  it("ShouldRetrieveIsStopToken", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputTokenId = createRandomNumber(0, 150_000);
    const inputContextSize = createRandomNumber(1024, 262_144);
    tests.engineBrokerMock.selectIsStopToken.mockResolvedValue(true);

    // when
    const actualIsStop = await tests.engineService.retrieveIsStopToken(inputEngine, inputTokenId, "max", inputContextSize);

    // then
    expect(actualIsStop).toBe(true);
    expect(tests.engineBrokerMock.selectIsStopToken).toHaveBeenCalledWith(inputEngine, inputTokenId, { thinkMode: "max", contextSize: inputContextSize });
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectIsStopToken]);
  });

  it("ShouldRetrieveIsThinkingControlToken", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputTokenId = createRandomNumber(0, 150_000);
    tests.engineBrokerMock.selectIsThinkingControlToken.mockResolvedValue(true);

    // when
    const actualIsControl = await tests.engineService.retrieveIsThinkingControlToken(inputEngine, inputTokenId);

    // then
    expect(actualIsControl).toBe(true);
    expect(tests.engineBrokerMock.selectIsThinkingControlToken).toHaveBeenCalledWith(inputEngine, inputTokenId);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectIsThinkingControlToken]);
  });

  it("ShouldCreateSession", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputEngine = createEngineHandle();
    const inputContextSize = createRandomNumber(1024, 262_144);
    const expectedSession = createSessionHandle();
    tests.engineBrokerMock.createSession.mockResolvedValue(expectedSession);

    // when
    const actualSession = await tests.engineService.createSession(inputEngine, inputContextSize);

    // then
    expect(actualSession).toBe(expectedSession);
    expect(tests.engineBrokerMock.createSession).toHaveBeenCalledWith(inputEngine, inputContextSize);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.createSession]);
  });

  it("ShouldFreeSession", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputSession = createSessionHandle();
    tests.engineBrokerMock.freeSession.mockResolvedValue();

    // when
    await tests.engineService.freeSession(inputSession);

    // then
    expect(tests.engineBrokerMock.freeSession).toHaveBeenCalledWith(inputSession);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.freeSession]);
  });

  it("ShouldRetrieveSessionPosition", async () => {
    // given
    const tests = createEngineServiceTests();
    const inputSession = createSessionHandle();
    const expectedPosition = createRandomNumber();
    tests.engineBrokerMock.selectSessionPosition.mockResolvedValue(expectedPosition);

    // when
    const actualPosition = await tests.engineService.retrieveSessionPosition(inputSession);

    // then
    expect(actualPosition).toBe(expectedPosition);
    expect(tests.engineBrokerMock.selectSessionPosition).toHaveBeenCalledWith(inputSession);
    verifyNoOtherCalls(tests, [tests.engineBrokerMock.selectSessionPosition]);
  });
});
