import { randomInt, randomUUID } from "node:crypto";

import { expect, vi, type Mock } from "vitest";

import type { EngineBroker } from "../../../brokers/engines/EngineBroker.js";
import type { EnvironmentBroker } from "../../../brokers/environments/EnvironmentBroker.js";
import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import type {
  EngineHandle,
  NativeEngineDescription,
  NativeGenerationOutcome,
  SessionHandle,
} from "../../../models/brokers/addons/Ds4Addon.js";
import type { ChatRender } from "../../../models/foundations/engines/ChatRender.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import { EngineService } from "./EngineService.js";

export interface EngineServiceTests {
  readonly engineBrokerMock: { readonly [K in keyof EngineBroker]: Mock<EngineBroker[K]> };
  readonly environmentBrokerMock: { readonly [K in keyof EnvironmentBroker]: Mock<EnvironmentBroker[K]> };
  readonly loggingBrokerMock: { readonly [K in keyof LoggingBroker]: Mock<LoggingBroker[K]> };
  readonly engineService: EngineService;
}

export function createEngineServiceTests(shadersPath?: string): EngineServiceTests {
  const engineBrokerMock = {
    selectBackend: vi.fn<EngineBroker["selectBackend"]>(),
    openEngine: vi.fn<EngineBroker["openEngine"]>(),
    closeEngine: vi.fn<EngineBroker["closeEngine"]>(),
    selectEngineDescription: vi.fn<EngineBroker["selectEngineDescription"]>(),
    selectContextMemory: vi.fn<EngineBroker["selectContextMemory"]>(),
    selectDefaultSampling: vi.fn<EngineBroker["selectDefaultSampling"]>(),
    tokenizeText: vi.fn<EngineBroker["tokenizeText"]>(),
    renderChat: vi.fn<EngineBroker["renderChat"]>(),
    selectTokenBytes: vi.fn<EngineBroker["selectTokenBytes"]>(),
    selectIsStopToken: vi.fn<EngineBroker["selectIsStopToken"]>(),
    selectIsThinkingControlToken: vi.fn<EngineBroker["selectIsThinkingControlToken"]>(),
    createSession: vi.fn<EngineBroker["createSession"]>(),
    freeSession: vi.fn<EngineBroker["freeSession"]>(),
    selectSessionPosition: vi.fn<EngineBroker["selectSessionPosition"]>(),
    generate: vi.fn<EngineBroker["generate"]>(),
    cancelGeneration: vi.fn<EngineBroker["cancelGeneration"]>(),
  };

  const environmentBrokerMock = {
    updateVariable: vi.fn<EnvironmentBroker["updateVariable"]>(),
    selectVariable: vi.fn<EnvironmentBroker["selectVariable"]>(),
    selectTemporaryDirectory: vi.fn<EnvironmentBroker["selectTemporaryDirectory"]>(),
    selectProcessId: vi.fn<EnvironmentBroker["selectProcessId"]>(),
  };

  const loggingBrokerMock = {
    logInformation: vi.fn<LoggingBroker["logInformation"]>(),
    logWarning: vi.fn<LoggingBroker["logWarning"]>(),
    logError: vi.fn<LoggingBroker["logError"]>(),
    logCritical: vi.fn<LoggingBroker["logCritical"]>(),
  };

  const engineService = new EngineService(engineBrokerMock, environmentBrokerMock, loggingBrokerMock, shadersPath);

  return { engineBrokerMock, environmentBrokerMock, loggingBrokerMock, engineService };
}

// Every mock function not in `verified` was never called.
export function verifyNoOtherCalls(tests: EngineServiceTests, verified: readonly Mock[]): void {
  const mocks = [tests.engineBrokerMock, tests.environmentBrokerMock, tests.loggingBrokerMock];

  for (const mock of mocks) {
    for (const [name, mockFunction] of Object.entries(mock) as Array<[string, Mock]>) {
      if (!verified.includes(mockFunction)) {
        expect(mockFunction.mock.calls, `${name} was called`).toEqual([]);
      }
    }
  }
}

// Same type, message and data, all the way down the inner errors.
export function expectSameExceptionAs(actual: unknown, expected: Error): void {
  expect(actual).toBeInstanceOf(expected.constructor);
  const actualError = actual as Error & { data?: unknown; innerError?: unknown };
  const expectedError = expected as Error & { data?: unknown; innerError?: unknown };
  expect(actualError.message).toBe(expectedError.message);
  expect(actualError.data).toEqual(expectedError.data);

  if (expectedError.innerError instanceof Error) {
    expectSameExceptionAs(actualError.innerError, expectedError.innerError);
  }
}

export function createRandomString(): string {
  return randomUUID();
}

export function createRandomNumber(minimum = 1, maximum = 10_000): number {
  return randomInt(minimum, maximum + 1);
}

// Handles are opaque externals from the addon; any distinct object stands in for one.
export function createEngineHandle(): EngineHandle {
  return { id: createRandomString() } as unknown as EngineHandle;
}

export function createSessionHandle(): SessionHandle {
  return { id: createRandomString() } as unknown as SessionHandle;
}

export function createRandomEngineOpen(): EngineOpen {
  return {
    modelPath: `/${createRandomString()}/model.gguf`,
    contextSize: createRandomNumber(1024, 262_144),
    threads: createRandomNumber(1, 64),
    powerPercent: createRandomNumber(1, 100),
    ssdStreaming: true,
  };
}

export function createRandomEngineDescription(): NativeEngineDescription {
  return {
    modelName: createRandomString(),
    family: "qwen4-35b-a3b",
    backend: "cuda",
    modelId: createRandomNumber(0, 20),
    vocabularySize: createRandomNumber(),
    layerCount: createRandomNumber(1, 128),
    embeddingSize: createRandomNumber(),
    modelBytes: createRandomNumber(),
    prefillChunk: createRandomNumber(),
    routedQuantBits: createRandomNumber(2, 8),
    endOfSequenceToken: createRandomNumber(),
    hasVision: false,
    hasMtp: true,
    hasOutputHead: true,
  };
}

export function createRandomChatRender(): ChatRender {
  return {
    messages: [
      { role: "user", content: createRandomString() },
      { role: "assistant", content: createRandomString() },
      { role: "user", content: createRandomString() },
    ],
    contextSize: createRandomNumber(1024, 262_144),
    system: createRandomString(),
    thinkMode: "high",
  };
}

export function createRandomTokenIds(): number[] {
  return Array.from({ length: createRandomNumber(1, 20) }, () => createRandomNumber(0, 150_000));
}

export function createRandomGenerationRequest(): GenerationRequest {
  return {
    promptTokenIds: createRandomTokenIds(),
    maxNewTokens: createRandomNumber(),
    sampling: { temperature: 0.7, topP: 0.9, topK: 40, minP: 0.05, presencePenalty: 1.5, seed: createRandomNumber() },
    thinkMode: "none",
  };
}

export function createRandomNativeOutcome(): NativeGenerationOutcome {
  return {
    finishReason: "stop",
    promptTokens: createRandomNumber(),
    generatedTokens: createRandomNumber(),
    stopToken: createRandomNumber(),
    promptMilliseconds: createRandomNumber(),
    generationMilliseconds: createRandomNumber(),
    contextPosition: createRandomNumber(),
  };
}

export function createErrorWithCode(code: string): Error {
  return Object.assign(new Error(createRandomString()), { code });
}
