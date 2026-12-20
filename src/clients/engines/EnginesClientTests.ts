import { randomUUID } from "node:crypto";

import { expect, vi, type Mock } from "vitest";

import type { EngineProcessingService } from "../../services/processings/engines/EngineProcessingService.js";
import { EnginesClient } from "./EnginesClient.js";

type ProcessingShape = Pick<
  EngineProcessingService,
  | "retrieveBackend"
  | "openEngineModel"
  | "retrieveModelReady"
  | "closeEngineModel"
  | "createEngineSession"
  | "freeEngineSession"
  | "renderChatPrompt"
  | "generate"
  | "generateAll"
  | "tokenizeText"
  | "retrieveTokenText"
  | "retrieveDefaultSampling"
  | "retrieveContextMemoryEstimate"
>;

export interface EnginesClientTests {
  readonly processingMock: { readonly [K in keyof ProcessingShape]: Mock<ProcessingShape[K]> };
  readonly enginesClient: EnginesClient;
}

export function createEnginesClientTests(): EnginesClientTests {
  const processingMock = {
    retrieveBackend: vi.fn<ProcessingShape["retrieveBackend"]>(),
    openEngineModel: vi.fn<ProcessingShape["openEngineModel"]>(),
    retrieveModelReady: vi.fn<ProcessingShape["retrieveModelReady"]>(),
    closeEngineModel: vi.fn<ProcessingShape["closeEngineModel"]>(),
    createEngineSession: vi.fn<ProcessingShape["createEngineSession"]>(),
    freeEngineSession: vi.fn<ProcessingShape["freeEngineSession"]>(),
    renderChatPrompt: vi.fn<ProcessingShape["renderChatPrompt"]>(),
    generate: vi.fn<ProcessingShape["generate"]>(),
    generateAll: vi.fn<ProcessingShape["generateAll"]>(),
    tokenizeText: vi.fn<ProcessingShape["tokenizeText"]>(),
    retrieveTokenText: vi.fn<ProcessingShape["retrieveTokenText"]>(),
    retrieveDefaultSampling: vi.fn<ProcessingShape["retrieveDefaultSampling"]>(),
    retrieveContextMemoryEstimate: vi.fn<ProcessingShape["retrieveContextMemoryEstimate"]>(),
  };

  const enginesClient = new EnginesClient(processingMock as unknown as EngineProcessingService);

  return { processingMock, enginesClient };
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
