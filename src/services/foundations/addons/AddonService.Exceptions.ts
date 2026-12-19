import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import { AddonDependencyException } from "../../../models/foundations/addons/exceptions/AddonDependencyException.js";
import { AddonDependencyValidationException } from "../../../models/foundations/addons/exceptions/AddonDependencyValidationException.js";
import { AddonServiceException } from "../../../models/foundations/addons/exceptions/AddonServiceException.js";
import { FailedAddonDependencyException } from "../../../models/foundations/addons/exceptions/FailedAddonDependencyException.js";
import { FailedAddonServiceException } from "../../../models/foundations/addons/exceptions/FailedAddonServiceException.js";
import { NotFoundAddonException } from "../../../models/foundations/addons/exceptions/NotFoundAddonException.js";
import { UnsupportedPlatformAddonException } from "../../../models/foundations/addons/exceptions/UnsupportedPlatformAddonException.js";

export type TryCatch = <T>(logic: () => Promise<T>) => Promise<T>;

export function createTryCatch(loggingBroker: LoggingBroker): TryCatch {
  return async <T>(logic: () => Promise<T>): Promise<T> => {
    try {
      return await logic();
    } catch (error: unknown) {
      // The machine itself is what ds4 cannot use: nothing to fix but the machine.
      if (error instanceof UnsupportedPlatformAddonException) {
        throw await createAndLogDependencyValidationException(loggingBroker, error);
      }

      // The machine could run ds4 but the addon is not installed: an install the owner can repair.
      if (error instanceof NotFoundAddonException) {
        throw await createAndLogCriticalDependencyException(loggingBroker, error);
      }

      if (hasErrorCode(error)) {
        const failedAddonDependencyException = new FailedAddonDependencyException(
          "Failed addon dependency error occurred, contact support.",
          error,
        );

        throw await createAndLogDependencyException(loggingBroker, failedAddonDependencyException);
      }

      const failedAddonServiceException = new FailedAddonServiceException(
        "Failed addon service error occurred, contact support.",
        error instanceof Error ? error : new Error(String(error)),
      );

      throw await createAndLogServiceException(loggingBroker, failedAddonServiceException);
    }
  };
}

async function createAndLogDependencyValidationException(
  loggingBroker: LoggingBroker,
  innerError: Error,
): Promise<AddonDependencyValidationException> {
  const addonDependencyValidationException = new AddonDependencyValidationException(
    "Addon dependency validation error occurred, fix the errors and try again.",
    innerError,
  );

  await loggingBroker.logError(addonDependencyValidationException);

  return addonDependencyValidationException;
}

async function createAndLogCriticalDependencyException(loggingBroker: LoggingBroker, innerError: Error): Promise<AddonDependencyException> {
  const addonDependencyException = new AddonDependencyException("Addon dependency error occurred, contact support.", innerError);
  await loggingBroker.logCritical(addonDependencyException);

  return addonDependencyException;
}

async function createAndLogDependencyException(loggingBroker: LoggingBroker, innerError: Error): Promise<AddonDependencyException> {
  const addonDependencyException = new AddonDependencyException("Addon dependency error occurred, contact support.", innerError);
  await loggingBroker.logError(addonDependencyException);

  return addonDependencyException;
}

async function createAndLogServiceException(loggingBroker: LoggingBroker, innerError: Error): Promise<AddonServiceException> {
  const addonServiceException = new AddonServiceException("Addon service error occurred, contact support.", innerError);
  await loggingBroker.logError(addonServiceException);

  return addonServiceException;
}

function hasErrorCode(error: unknown): error is Error {
  return error instanceof Error && "code" in error && typeof error.code === "string";
}
