import { randomUUID } from "node:crypto";

import { expect, vi, type Mock } from "vitest";

import type { EnvironmentBroker } from "../../../brokers/environments/EnvironmentBroker.js";
import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import type { PlatformBroker } from "../../../brokers/platforms/PlatformBroker.js";
import { AddonService } from "./AddonService.js";

export interface AddonServiceTests {
  readonly platformBrokerMock: { readonly [K in keyof PlatformBroker]: Mock<PlatformBroker[K]> };
  readonly environmentBrokerMock: { readonly [K in keyof EnvironmentBroker]: Mock<EnvironmentBroker[K]> };
  readonly loggingBrokerMock: { readonly [K in keyof LoggingBroker]: Mock<LoggingBroker[K]> };
  readonly addonService: AddonService;
}

export function createAddonServiceTests(): AddonServiceTests {
  const platformBrokerMock = {
    selectPlatform: vi.fn<PlatformBroker["selectPlatform"]>(),
    selectArchitecture: vi.fn<PlatformBroker["selectArchitecture"]>(),
    selectPackageDirectory: vi.fn<PlatformBroker["selectPackageDirectory"]>(),
    selectFileExists: vi.fn<PlatformBroker["selectFileExists"]>(),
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

  const addonService = new AddonService(platformBrokerMock, environmentBrokerMock, loggingBrokerMock);

  return { platformBrokerMock, environmentBrokerMock, loggingBrokerMock, addonService };
}

// A machine: its platform and architecture, where the package is, and which addon files exist.
export function setMachine(
  tests: AddonServiceTests,
  platform: string,
  architecture: string,
  packageDirectory: string,
  presentFiles: readonly string[],
  backendOverride?: string,
): void {
  tests.platformBrokerMock.selectPlatform.mockResolvedValue(platform);
  tests.platformBrokerMock.selectArchitecture.mockResolvedValue(architecture);
  tests.platformBrokerMock.selectPackageDirectory.mockResolvedValue(packageDirectory);
  tests.platformBrokerMock.selectFileExists.mockImplementation(async (path: string) => presentFiles.includes(path));
  tests.environmentBrokerMock.selectVariable.mockResolvedValue(backendOverride);
}

// Every mock function not in `verified` was never called.
export function verifyNoOtherCalls(tests: AddonServiceTests, verified: readonly Mock[]): void {
  const mocks = [tests.platformBrokerMock, tests.environmentBrokerMock, tests.loggingBrokerMock];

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

export function createErrorWithCode(code: string): Error {
  return Object.assign(new Error(createRandomString()), { code });
}
