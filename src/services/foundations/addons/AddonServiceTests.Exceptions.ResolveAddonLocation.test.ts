import { describe, expect, it } from "vitest";

import { AddonDependencyException } from "../../../models/foundations/addons/exceptions/AddonDependencyException.js";
import { AddonDependencyValidationException } from "../../../models/foundations/addons/exceptions/AddonDependencyValidationException.js";
import { AddonServiceException } from "../../../models/foundations/addons/exceptions/AddonServiceException.js";
import { FailedAddonDependencyException } from "../../../models/foundations/addons/exceptions/FailedAddonDependencyException.js";
import { FailedAddonServiceException } from "../../../models/foundations/addons/exceptions/FailedAddonServiceException.js";
import { NotFoundAddonException } from "../../../models/foundations/addons/exceptions/NotFoundAddonException.js";
import { UnsupportedPlatformAddonException } from "../../../models/foundations/addons/exceptions/UnsupportedPlatformAddonException.js";
import {
  createAddonServiceTests,
  createErrorWithCode,
  createRandomString,
  expectSameExceptionAs,
  setMachine,
  verifyNoOtherCalls,
} from "./AddonServiceTests.js";

describe("AddonService.resolveAddonLocation exceptions", () => {
  it.each([
    ["win32", "x64"],
    ["darwin", "x64"],
    ["freebsd", "x64"],
    ["linux", "ia32"],
  ])("ShouldThrowDependencyValidationExceptionOnResolveIfPlatformIsUnsupportedAndLogIt", async (platform, architecture) => {
    // given
    const tests = createAddonServiceTests();
    setMachine(tests, platform, architecture, `/${createRandomString()}`, []);

    const unsupportedPlatformAddonException = new UnsupportedPlatformAddonException(
      `ds4 does not run on ${platform}-${architecture}: it builds for Apple Silicon Macs and Linux (CUDA, ROCm) only.`,
    );

    const expectedAddonDependencyValidationException = new AddonDependencyValidationException(
      "Addon dependency validation error occurred, fix the errors and try again.",
      unsupportedPlatformAddonException,
    );

    // when
    const resolveTask = tests.addonService.resolveAddonLocation();

    // then
    const actualError = await resolveTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedAddonDependencyValidationException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedAddonDependencyValidationException);
    verifyNoOtherCalls(tests, [
      tests.platformBrokerMock.selectPlatform,
      tests.platformBrokerMock.selectArchitecture,
      tests.loggingBrokerMock.logError,
    ]);
  });

  it("ShouldThrowCriticalDependencyExceptionOnResolveIfNoAddonIsPresentAndLogIt", async () => {
    // given
    const tests = createAddonServiceTests();
    const packageDirectory = `/${createRandomString()}/ds4-node`;
    setMachine(tests, "linux", "x64", packageDirectory, []);

    const notFoundAddonException = new NotFoundAddonException(
      `No ds4 addon is installed for linux-x64 (looked for linux-x64-cuda, linux-x64-rocm, linux-x64-cpu under ${packageDirectory}/bins): ` +
        "reinstall the package with network access, or build it with `npm run build:native`.",
    );

    const expectedAddonDependencyException = new AddonDependencyException(
      "Addon dependency error occurred, contact support.",
      notFoundAddonException,
    );

    // when
    const resolveTask = tests.addonService.resolveAddonLocation();

    // then
    const actualError = await resolveTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedAddonDependencyException);
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenCalledTimes(3);
    expect(tests.loggingBrokerMock.logCritical).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logCritical.mock.calls[0]?.[0], expectedAddonDependencyException);
  });

  it.each(["EACCES", "EPERM", "EIO"])("ShouldThrowDependencyExceptionOnResolveIfPlatformErrorOccursAndLogIt", async (errorCode) => {
    // given
    const tests = createAddonServiceTests();
    const platformError = createErrorWithCode(errorCode);

    const failedAddonDependencyException = new FailedAddonDependencyException(
      "Failed addon dependency error occurred, contact support.",
      platformError,
    );

    const expectedAddonDependencyException = new AddonDependencyException(
      "Addon dependency error occurred, contact support.",
      failedAddonDependencyException,
    );

    tests.platformBrokerMock.selectPlatform.mockRejectedValue(platformError);

    // when
    const resolveTask = tests.addonService.resolveAddonLocation();

    // then
    const actualError = await resolveTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedAddonDependencyException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedAddonDependencyException);
    verifyNoOtherCalls(tests, [tests.platformBrokerMock.selectPlatform, tests.loggingBrokerMock.logError]);
  });

  it("ShouldThrowServiceExceptionOnResolveIfServiceErrorOccursAndLogIt", async () => {
    // given
    const tests = createAddonServiceTests();
    const serviceError = new Error(createRandomString());

    const failedAddonServiceException = new FailedAddonServiceException(
      "Failed addon service error occurred, contact support.",
      serviceError,
    );

    const expectedAddonServiceException = new AddonServiceException(
      "Addon service error occurred, contact support.",
      failedAddonServiceException,
    );

    tests.platformBrokerMock.selectPlatform.mockRejectedValue(serviceError);

    // when
    const resolveTask = tests.addonService.resolveAddonLocation();

    // then
    const actualError = await resolveTask.catch((error: unknown) => error);
    expectSameExceptionAs(actualError, expectedAddonServiceException);
    expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
    expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedAddonServiceException);
    verifyNoOtherCalls(tests, [tests.platformBrokerMock.selectPlatform, tests.loggingBrokerMock.logError]);
  });
});
