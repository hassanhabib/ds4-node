import { randomInt, randomUUID } from "node:crypto";

import { expect, vi, type Mock } from "vitest";

import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import type { EngineHandle, SessionHandle } from "../../../models/brokers/addons/Ds4Addon.js";
import type { EngineDescription, ModelFamily } from "../../../models/foundations/engines/EngineDescription.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import type { GenerationOutcome } from "../../../models/foundations/engines/GenerationOutcome.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import type { EngineSession } from "../../../models/processings/engines/EngineSession.js";
import type { EngineService } from "../../foundations/engines/EngineService.js";
import { EngineProcessingService } from "./EngineProcessingService.js";

type EngineServiceShape = Pick<
  EngineService,
  | "retrieveBackend"
  | "openEngine"
  | "closeEngine"
  | "retrieveEngineDescription"
  | "retrieveContextMemoryEstimate"
  | "retrieveDefaultSampling"
  | "tokenizeText"
  | "renderChat"
  | "retrieveTokenBytes"
  | "retrieveIsStopToken"
  | "retrieveIsThinkingControlToken"
  | "createSession"
  | "freeSession"
  | "retrieveSessionPosition"
  | "generate"
  | "cancelGeneration"
>;

export interface EngineProcessingServiceTests {
  readonly engineServiceMock: { readonly [K in keyof EngineServiceShape]: Mock<EngineServiceShape[K]> };
  readonly loggingBrokerMock: { readonly [K in keyof LoggingBroker]: Mock<LoggingBroker[K]> };
  readonly engineProcessingService: EngineProcessingService;
}

export function createEngineProcessingServiceTests(): EngineProcessingServiceTests {
  const engineServiceMock = {
    retrieveBackend: vi.fn<EngineServiceShape["retrieveBackend"]>(),
    openEngine: vi.fn<EngineServiceShape["openEngine"]>(),
    closeEngine: vi.fn<EngineServiceShape["closeEngine"]>(),
    retrieveEngineDescription: vi.fn<EngineServiceShape["retrieveEngineDescription"]>(),
    retrieveContextMemoryEstimate: vi.fn<EngineServiceShape["retrieveContextMemoryEstimate"]>(),
    retrieveDefaultSampling: vi.fn<EngineServiceShape["retrieveDefaultSampling"]>(),
    tokenizeText: vi.fn<EngineServiceShape["tokenizeText"]>(),
    renderChat: vi.fn<EngineServiceShape["renderChat"]>(),
    retrieveTokenBytes: vi.fn<EngineServiceShape["retrieveTokenBytes"]>(),
    retrieveIsStopToken: vi.fn<EngineServiceShape["retrieveIsStopToken"]>(),
    retrieveIsThinkingControlToken: vi.fn<EngineServiceShape["retrieveIsThinkingControlToken"]>(),
    createSession: vi.fn<EngineServiceShape["createSession"]>(),
    freeSession: vi.fn<EngineServiceShape["freeSession"]>(),
    retrieveSessionPosition: vi.fn<EngineServiceShape["retrieveSessionPosition"]>(),
    generate: vi.fn<EngineServiceShape["generate"]>(),
    cancelGeneration: vi.fn<EngineServiceShape["cancelGeneration"]>(),
  };

  const loggingBrokerMock = {
    logInformation: vi.fn<LoggingBroker["logInformation"]>(),
    logWarning: vi.fn<LoggingBroker["logWarning"]>(),
    logError: vi.fn<LoggingBroker["logError"]>(),
    logCritical: vi.fn<LoggingBroker["logCritical"]>(),
  };

  const engineProcessingService = new EngineProcessingService(engineServiceMock as unknown as EngineService, loggingBrokerMock);

  return { engineServiceMock, loggingBrokerMock, engineProcessingService };
}

// Opens a model of the given family through the processing, then forgets the calls that took.
export async function openModel(
  tests: EngineProcessingServiceTests,
  family: ModelFamily = "deepseek-v4",
  contextSize = createRandomNumber(4096, 262_144),
): Promise<{ engine: EngineHandle; description: EngineDescription; contextSize: number }> {
  const engine = createEngineHandle();
  const description = { ...createRandomEngineDescription(), family };
  tests.engineServiceMock.openEngine.mockResolvedValue(engine);
  tests.engineServiceMock.retrieveEngineDescription.mockResolvedValue(description);
  await tests.engineProcessingService.openEngineModel({ ...createRandomEngineOpen(), contextSize });
  vi.clearAllMocks();

  return { engine, description, contextSize };
}

// Creates a session on the open model, then forgets the calls that took.
export async function createSession(
  tests: EngineProcessingServiceTests,
  contextSize?: number,
): Promise<{ session: EngineSession; handle: SessionHandle }> {
  const handle = createSessionHandle();
  tests.engineServiceMock.createSession.mockResolvedValue(handle);
  const session = await tests.engineProcessingService.createEngineSession(contextSize);
  vi.clearAllMocks();

  return { session, handle };
}

// The engine streams these token ids (each decoding to the given bytes, control tokens to none)
// and then ends with the outcome.
export function setGeneration(
  tests: EngineProcessingServiceTests,
  tokens: ReadonlyArray<{ id: number; bytes?: Uint8Array; control?: boolean }>,
  outcome: GenerationOutcome,
): void {
  tests.engineServiceMock.generate.mockImplementation(async (_session, _request, _contextSize, onToken) => {
    for (const token of tokens) onToken(token.id);
    return outcome;
  });
  tests.engineServiceMock.retrieveIsThinkingControlToken.mockImplementation(
    async (_engine, tokenId) => tokens.find((token) => token.id === tokenId)?.control === true,
  );
  tests.engineServiceMock.retrieveTokenBytes.mockImplementation(
    async (_engine, tokenId) => tokens.find((token) => token.id === tokenId)?.bytes ?? new Uint8Array(),
  );
}

// Every mock function not in `verified` was never called.
export function verifyNoOtherCalls(tests: EngineProcessingServiceTests, verified: readonly Mock[]): void {
  const mocks = [tests.engineServiceMock, tests.loggingBrokerMock];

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

export function createEngineHandle(): EngineHandle {
  return { id: createRandomString() } as unknown as EngineHandle;
}

export function createSessionHandle(): SessionHandle {
  return { id: createRandomString() } as unknown as SessionHandle;
}

export function createRandomEngineOpen(): EngineOpen {
  return { modelPath: `/${createRandomString()}/model.gguf`, contextSize: createRandomNumber(4096, 262_144) };
}

export function createRandomEngineDescription(): EngineDescription {
  return {
    modelName: createRandomString(),
    family: "deepseek-v4",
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
    hasMtp: false,
    hasOutputHead: true,
  };
}

export function createRandomGenerationRequest(promptLength = createRandomNumber(1, 20)): GenerationRequest {
  return {
    promptTokenIds: Array.from({ length: promptLength }, () => createRandomNumber(0, 150_000)),
    maxNewTokens: createRandomNumber(),
    thinkMode: "none",
  };
}

export function createRandomOutcome(): GenerationOutcome {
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

export function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}
